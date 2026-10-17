import os
import asyncio
import uuid
from contextlib import asynccontextmanager
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from .models import Player, CreateRoomRequest, JoinRoomRequest, LeaveRoomRequest, GameType
from .rooms import room_manager

@asynccontextmanager
async def lifespan(app: FastAPI):
    ticker_task = asyncio.create_task(game_ticker_loop())
    yield
    ticker_task.cancel()

async def game_ticker_loop():
    while True:
        try:
            await asyncio.sleep(1.0)
            await room_manager.tick_games()
        except asyncio.CancelledError:
            break
        except Exception as e:
            print(f"Error in game ticker: {e}")

app = FastAPI(title="Campus Party Game Server", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def read_root():
    return {"status": "ok", "app": "Campus Party Games", "version": "2.0.0"}

@app.post("/api/rooms/create")
def create_room(req: CreateRoomRequest):
    player_id = str(uuid.uuid4())
    player = Player(
        id=player_id,
        nickname=req.nickname.strip(),
        avatar_color=req.avatar_color or "#6366f1",
        is_host=True
    )
    room = room_manager.create_room(player)
    return {
        "room_code": room.code,
        "player_id": player_id,
        "is_host": True
    }

@app.post("/api/rooms/join")
def join_room(req: JoinRoomRequest):
    code = req.code.upper().strip()
    room = room_manager.get_room(code)
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    
    if len(room.players) >= 30:
        raise HTTPException(status_code=400, detail="Room is full (max 30 players)")

    player_id = str(uuid.uuid4())
    player = Player(
        id=player_id,
        nickname=req.nickname.strip(),
        avatar_color=req.avatar_color or "#ec4899",
        is_host=False
    )
    room.add_player(player)

    return {
        "room_code": room.code,
        "player_id": player_id,
        "is_host": False
    }

@app.post("/api/rooms/leave")
async def leave_room(req: LeaveRoomRequest):
    code = req.code.upper().strip()
    room = room_manager.get_room(code)
    if room:
        await room_manager.unregister_socket(code, req.player_id)
    return {"status": "ok"}

@app.get("/api/rooms/{code}")
def check_room(code: str):
    room = room_manager.get_room(code)
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")
    return {
        "room_code": room.code,
        "players_count": len(room.players),
        "status": room.status.value,
        "selected_game": room.selected_game.value
    }

@app.websocket("/ws/{room_code}/{player_id}")
async def websocket_endpoint(websocket: WebSocket, room_code: str, player_id: str):
    code = room_code.upper().strip()
    room = room_manager.get_room(code)
    if not room:
        await websocket.close(code=4004, reason="Room does not exist")
        return

    await websocket.accept()
    await room_manager.register_socket(code, player_id, websocket)

    try:
        while True:
            data = await websocket.receive_json()
            msg_type = data.get("type")

            if msg_type == "start_game" and room.host_id == player_id:
                started = room.start_game()
                if started:
                    await room_manager.broadcast_room_state(code)
                else:
                    await websocket.send_json({
                        "type": "error",
                        "message": "Need at least 3 players to start Mafia!"
                    })

            elif msg_type == "leave_room":
                await room_manager.unregister_socket(code, player_id)
                break

            elif msg_type == "game_action" and room.current_game:
                action = data.get("action")
                payload = data.get("payload", {})
                res = room.current_game.handle_action(player_id, action, payload)
                await room_manager.broadcast_room_state(code)

            elif msg_type == "voice_message":
                audio_base64 = data.get("audio_base64")
                duration_ms = data.get("duration_ms", 0)
                channel = data.get("channel", "all")
                if audio_base64:
                    await room_manager.broadcast_voice(
                        room_code=code,
                        sender_id=player_id,
                        audio_base64=audio_base64,
                        duration_ms=duration_ms,
                        channel=channel,
                    )

            elif msg_type == "voice_speaking":
                speaking = bool(data.get("speaking", False))
                channel = data.get("channel", "all")
                await room_manager.broadcast_speaking(
                    room_code=code,
                    player_id=player_id,
                    speaking=speaking,
                    channel=channel,
                )

            elif msg_type == "webrtc_signal":
                target_id = data.get("target_id")
                signal_data = data.get("signal")
                if target_id and signal_data:
                    await room_manager.forward_webrtc_signal(code, player_id, target_id, signal_data)

            elif msg_type == "live_audio_chunk":
                chunk = data.get("chunk")
                channel = data.get("channel", "all")
                seq = data.get("seq", 0)
                is_last = bool(data.get("is_last", False))
                if chunk:
                    await room_manager.broadcast_live_audio_chunk(
                        room_code=code,
                        sender_id=player_id,
                        chunk=chunk,
                        channel=channel,
                        seq=seq,
                        is_last=is_last,
                    )

            elif msg_type == "reset_game" and room.host_id == player_id:
                room.reset_to_lobby()
                await room_manager.broadcast_room_state(code)

    except WebSocketDisconnect:
        await room_manager.unregister_socket(code, player_id)
    except Exception as e:
        print(f"WS error: {e}")
        await room_manager.unregister_socket(code, player_id)

@app.websocket("/ws/voip/{room_code}/{player_id}")
async def voip_websocket_endpoint(websocket: WebSocket, room_code: str, player_id: str, nickname: str = "Player"):
    code = room_code.upper().strip()
    room = room_manager.get_room(code)
    if not room:
        await websocket.close(code=4004, reason="Room does not exist")
        return

    await websocket.accept()
    await room_manager.register_voip_socket(code, player_id, nickname, websocket)

    try:
        while True:
            data = await websocket.receive_json()
            msg_type = data.get("type")

            if msg_type == "signal":
                target_id = data.get("target_id")
                signal_data = data.get("signal_data")
                if target_id and signal_data:
                    await room_manager.forward_voip_signal(code, player_id, target_id, signal_data)

            elif msg_type == "speaking":
                speaking = bool(data.get("speaking", False))
                channel = data.get("channel", "all")
                await room_manager.broadcast_speaking(code, player_id, speaking, channel)

    except WebSocketDisconnect:
        await room_manager.unregister_voip_socket(code, player_id)
    except Exception as e:
        print(f"VoIP WS error: {e}")
        await room_manager.unregister_voip_socket(code, player_id)
