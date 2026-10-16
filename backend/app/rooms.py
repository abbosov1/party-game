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
    # Easy to read uppercase letters & digits, avoiding confusing characters (0, O, 1, I)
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
        self.current_game: Optional[BaseGame] = None
        self.created_at = time.time()
        self.last_activity = time.time()

    def add_player(self, player: Player):
        self.players[player.id] = player
        self.last_activity = time.time()

    def remove_player(self, player_id: str):
        if player_id in self.players:
            # If in lobby, remove
            if self.status == RoomStatus.LOBBY:
                del self.players[player_id]
                if self.host_id == player_id and self.players:
                    # Pass host to next player
                    next_host = next(iter(self.players.values()))
                    self.host_id = next_host.id
                    next_host.is_host = True
            else:
                # Mark disconnected if in game
                self.players[player_id].is_connected = False
        if player_id in self.sockets:
            del self.sockets[player_id]
        self.last_activity = time.time()

    def start_game(self) -> bool:
        if len(self.players) < 3: # Min 3 players for Mafia testing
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

    def unregister_socket(self, room_code: str, player_id: str):
        room = self.get_room(room_code)
        if not room:
            return
        if player_id in room.sockets:
            del room.sockets[player_id]
        if player_id in room.players:
            room.players[player_id].is_connected = False

    async def broadcast_room_state(self, room_code: str):
        room = self.get_room(room_code)
        if not room:
            return

        dead_sockets = []

        if room.status == RoomStatus.LOBBY:
            # Broadcast lobby state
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
            # Broadcast personalized game state to each player!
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
            self.unregister_socket(room_code, pid)

    async def tick_games(self):
        """Loop through all active games and tick their timers."""
        for code, room in list(self.rooms.items()):
            if room.status == RoomStatus.PLAYING and room.current_game:
                changed = room.current_game.tick()
                # Broadcast every second or when phase changes
                await self.broadcast_room_state(code)

room_manager = RoomManager()
