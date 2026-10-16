import random
import string
import time
import asyncio
from typing import Dict, Optional, Set, Any
from fastapi import WebSocket
from .models import Player, RoomInfo, RoomStatus, GameType
from .games.base import BaseGame
from .games.mafia import CampusMafiaGame

def generate_room_code(length: int = 6) -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return "".join(random.choices(alphabet, k=length))

class Room:
    def __init__(self, code: str, host: Player):
        self.code = code
        self.host_id = host.id
        self.selected_game: GameType = GameType.MAFIA
        self.status: RoomStatus = RoomStatus.LOBBY
        self.players: Dict[str, Player] = {host.id: host}
        self.sockets: Dict[str, WebSocket] = {}
        self.call_sockets: Dict[str, WebSocket] = {}
        self.call_participants: Dict[str, Dict[str, Any]] = {}
        self.current_game: Optional[BaseGame] = None
        self.created_at = time.time()
        self.last_activity = time.time()

    def add_player(self, player: Player):
        self.players[player.id] = player
        self.last_activity = time.time()

    def remove_player(self, player_id: str):
        """Immediately remove player card if in lobby."""
        if player_id in self.players:
            if self.status == RoomStatus.LOBBY:
                del self.players[player_id]
                if self.host_id == player_id and self.players:
                    # Pass host to next player
                    next_host = next(iter(self.players.values()))
                    self.host_id = next_host.id
                    next_host.is_host = True
            else:
                self.players[player_id].is_connected = False
        if player_id in self.sockets:
            del self.sockets[player_id]
        self.last_activity = time.time()

    def start_game(self) -> bool:
        if len(self.players) < 3: # Min 3 players for testing
            return False
        
        self.status = RoomStatus.PLAYING
        if self.selected_game == GameType.MAFIA:
            self.current_game = CampusMafiaGame(self.code, self.players)
            self.current_game.start()
        self.last_activity = time.time()
        return True

    def reset_to_lobby(self):
        self.status = RoomStatus.LOBBY
        self.current_game = None
        for p in self.players.values():
            p.is_ready = False
        self.last_activity = time.time()

class RoomManager:
    def __init__(self):
        self.rooms: Dict[str, Room] = {}

    def create_room(self, host_player: Player) -> Room:
        code = generate_room_code()
        while code in self.rooms:
            code = generate_room_code()
        
        host_player.is_host = True
        room = Room(code, host_player)
        self.rooms[code] = room
        return room

    def get_room(self, code: str) -> Optional[Room]:
        return self.rooms.get(code.upper().strip())

    async def register_socket(self, room_code: str, player_id: str, websocket: WebSocket):
        room = self.get_room(room_code)
        if not room:
            return
        room.sockets[player_id] = websocket
        if player_id in room.players:
            room.players[player_id].is_connected = True
        await self.broadcast_room_state(room_code)

    async def unregister_socket(self, room_code: str, player_id: str):
        room = self.get_room(room_code)
        if not room:
            return
        # If in lobby, clean up card immediately!
        if room.status == RoomStatus.LOBBY:
            room.remove_player(player_id)
        else:
            if player_id in room.sockets:
                del room.sockets[player_id]
            if player_id in room.players:
                room.players[player_id].is_connected = False
        
        # If room becomes empty, clean up room
        if not room.players:
            if room_code in self.rooms:
                del self.rooms[room_code]
        else:
            await self.broadcast_room_state(room_code)

    async def broadcast_room_state(self, room_code: str):
        room = self.get_room(room_code)
        if not room:
            return

        dead_sockets = []

        if room.status == RoomStatus.LOBBY:
            state = {
                "type": "lobby_state",
                "room_code": room.code,
                "host_id": room.host_id,
                "selected_game": room.selected_game.value,
                "players": [p.model_dump() for p in room.players.values()],
            }
            for pid, ws in list(room.sockets.items()):
                try:
                    await ws.send_json(state)
                except Exception:
                    dead_sockets.append(pid)

        elif room.status == RoomStatus.PLAYING and room.current_game:
            for pid, ws in list(room.sockets.items()):
                try:
                    player_state = room.current_game.get_state_for_player(pid)
                    await ws.send_json({
                        "type": "game_state",
                        "room_code": room.code,
                        "data": player_state,
                    })
                except Exception:
                    dead_sockets.append(pid)

        for pid in dead_sockets:
            await self.unregister_socket(room_code, pid)

    async def broadcast_voice(self, room_code: str, sender_id: str, audio_base64: str, duration_ms: int):
        room = self.get_room(room_code)
        if not room:
            return

        sender_player = room.players.get(sender_id)
        if not sender_player:
            return

        sender_name = sender_player.nickname
        is_ghost = False

        if room.status == RoomStatus.PLAYING and room.current_game and isinstance(room.current_game, CampusMafiaGame):
            is_ghost = not room.current_game.alive.get(sender_id, False)

        payload = {
            "type": "voice_broadcast",
            "sender_id": sender_id,
            "sender_name": sender_name,
            "audio_base64": audio_base64,
            "duration_ms": duration_ms,
            "is_ghost": is_ghost,
            "timestamp": time.time(),
        }

        dead_sockets = []
        for pid, ws in list(room.sockets.items()):
            if pid == sender_id:
                continue

            if room.status == RoomStatus.PLAYING and room.current_game and isinstance(room.current_game, CampusMafiaGame):
                receiver_alive = room.current_game.alive.get(pid, False)
                # Dead players (ghosts) can only be heard by other dead players
                if is_ghost and receiver_alive:
                    continue

            try:
                await ws.send_json(payload)
            except Exception:
                dead_sockets.append(pid)

        for pid in dead_sockets:
            await self.unregister_socket(room_code, pid)

    async def register_call_socket(self, room_code: str, player_id: str, nickname: str, websocket: WebSocket):
        room = self.get_room(room_code)
        if not room:
            return
        room.call_sockets[player_id] = websocket
        room.call_participants[player_id] = {
            "id": player_id,
            "nickname": nickname,
            "muted": False,
            "speaking": False,
        }

        # Send list of current call participants to the joining student
        await websocket.send_json({
            "type": "init_peers",
            "peers": list(room.call_participants.values()),
            "my_id": player_id,
        })

        # Announce to other call participants
        for pid, ws in list(room.call_sockets.items()):
            if pid != player_id:
                try:
                    await ws.send_json({
                        "type": "peer_joined",
                        "peer_id": player_id,
                        "nickname": nickname,
                    })
                except Exception:
                    pass

        await self.broadcast_call_update(room_code)

    async def forward_call_signal(self, room_code: str, from_id: str, target_id: str, signal_data: Any):
        room = self.get_room(room_code)
        if not room:
            return
        target_ws = room.call_sockets.get(target_id)
        if target_ws:
            try:
                await target_ws.send_json({
                    "type": "signal",
                    "from_id": from_id,
                    "signal_data": signal_data,
                })
            except Exception:
                pass

    async def update_call_status(self, room_code: str, player_id: str, muted: bool, speaking: bool):
        room = self.get_room(room_code)
        if not room:
            return
        if player_id in room.call_participants:
            room.call_participants[player_id]["muted"] = muted
            room.call_participants[player_id]["speaking"] = speaking

        payload = {
            "type": "call_status",
            "peer_id": player_id,
            "muted": muted,
            "speaking": speaking,
        }

        # Broadcast to all call sockets
        for pid, ws in list(room.call_sockets.items()):
            if pid != player_id:
                try:
                    await ws.send_json(payload)
                except Exception:
                    pass

        # Also notify all mobile game sockets so in-game avatars pulse green in real time!
        for pid, ws in list(room.sockets.items()):
            try:
                await ws.send_json({
                    "type": "player_speaking_update",
                    "player_id": player_id,
                    "speaking": speaking,
                })
            except Exception:
                pass

    async def unregister_call_socket(self, room_code: str, player_id: str):
        room = self.get_room(room_code)
        if not room:
            return
        if player_id in room.call_sockets:
            del room.call_sockets[player_id]
        if player_id in room.call_participants:
            del room.call_participants[player_id]

        for pid, ws in list(room.call_sockets.items()):
            try:
                await ws.send_json({
                    "type": "peer_left",
                    "peer_id": player_id,
                })
            except Exception:
                pass

        await self.broadcast_call_update(room_code)

    async def broadcast_call_update(self, room_code: str):
        room = self.get_room(room_code)
        if not room:
            return
        payload = {
            "type": "voice_call_update",
            "call_participants_count": len(room.call_participants),
            "call_participants": list(room.call_participants.values()),
        }
        for pid, ws in list(room.sockets.items()):
            try:
                await ws.send_json(payload)
            except Exception:
                pass

    async def tick_games(self):
        for code, room in list(self.rooms.items()):
            if room.status == RoomStatus.PLAYING and room.current_game:
                room.current_game.tick()
                await self.broadcast_room_state(code)

room_manager = RoomManager()
