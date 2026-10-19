import os
import asyncio
import uuid
import json
import httpx
from typing import Optional, List, Dict, Any, Union
from contextlib import asynccontextmanager
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, Query
from fastapi.responses import HTMLResponse
from fastapi.middleware.cors import CORSMiddleware
from .models import (
    Player, CreateRoomRequest, JoinRoomRequest, LeaveRoomRequest, GameType,
    AuthLoginRequest, RefreshTokenRequest, GoogleLoginRequest, UpdateProfileRequest,
    AddFriendRequest, RemoveFriendRequest, InviteFriendRequest,
    SendFriendRequestModel, RespondFriendRequestModel, MuteInviteModel
)
from .rooms import room_manager
from .db import (
    init_db, authenticate_or_register_user, get_or_create_google_user, get_user_by_id, update_user_profile,
    search_users, get_friends, add_friend_by_username, remove_friend,
    create_room_invitation, get_pending_invitations_for_user, dismiss_room_invitation,
    search_users_for_friend_request, send_friend_request, get_incoming_friend_requests,
    respond_to_friend_request, mute_room_invites_for_minute, is_room_invite_muted,
    get_user_game_history, get_user_game_stats_summary
)
from .auth import verify_google_token, create_access_token, create_tokens, decode_access_token

@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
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

app = FastAPI(title="Party Game Server", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def read_root():
    return {"status": "ok", "app": "Party Games", "version": "2.1.0"}

# --- AUTH & USER PROFILE ENDPOINTS ---

@app.post("/auth/login")
@app.post("/api/auth/login")
async def auth_login(req: AuthLoginRequest):
    try:
        success, message, user, action = authenticate_or_register_user(
            username=req.username,
            password=req.password,
            avatar_color=req.avatar_color or "#6366f1"
        )
        if not success or not user:
            raise HTTPException(status_code=400, detail=message)

        tokens = create_tokens(user_id=user["id"], username=user["username"])
        return {
            "status": "ok",
            "message": message,
            "action": action,
            "user": user,
            "access_token": tokens["access_token"],
            "refresh_token": tokens["refresh_token"],
            "token": tokens["access_token"],
        }
    except HTTPException:
        raise
    except Exception as e:
        print(f"Error in auth_login: {e}")
        raise HTTPException(status_code=400, detail=f"Authentication error: {str(e)}")

@app.post("/auth/refresh")
@app.post("/api/auth/refresh")
async def auth_refresh(req: RefreshTokenRequest):
    try:
        payload = decode_access_token(req.refresh_token)
        if not payload or payload.get("type") != "refresh":
            raise HTTPException(status_code=401, detail="Invalid or expired refresh token.")

        user_id = payload.get("sub")
        user = get_user_by_id(user_id)
        if not user:
            raise HTTPException(status_code=404, detail="User not found.")

        tokens = create_tokens(user_id=user["id"], username=user["username"])
        return {
            "status": "ok",
            "access_token": tokens["access_token"],
            "refresh_token": tokens["refresh_token"],
            "token": tokens["access_token"],
            "user": user,
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=401, detail=f"Refresh token error: {str(e)}")

@app.post("/auth/google")
@app.post("/api/auth/google")
async def google_login(req: GoogleLoginRequest):
    try:
        raw_token = req.id_token or req.token
        google_id = req.google_id
        email = req.email
        suggested = req.suggested_username

        if raw_token:
            # If token is already a valid app JWT token (e.g. from callback code exchange), return user directly
            local_user_id = decode_access_token(raw_token)
            if local_user_id:
                existing_user = get_user_by_id(local_user_id)
                if existing_user:
                    return {
                        "status": "ok",
                        "token": raw_token,
                        "access_token": raw_token,
                        "user": existing_user
                    }

            verified = await verify_google_token(raw_token)
            if verified:
                google_id = verified.get("google_id") or verified.get("sub") or google_id
                email = verified.get("email") or email
                if not suggested:
                    suggested = verified.get("name")
            else:
                raise HTTPException(status_code=400, detail="Google token verification failed. Please sign in again.")

        if not email and not google_id:
            raise HTTPException(status_code=400, detail="Google authentication did not provide an email or account ID.")

        user = get_or_create_google_user(
            google_id=google_id,
            email=email,
            suggested_username=suggested,
            avatar_color=req.avatar_color or "#6366f1"
        )

        jwt_token = create_access_token(user_id=user["id"], email=user.get("email", ""))
        return {
            "status": "ok",
            "token": jwt_token,
            "access_token": jwt_token,
            "user": user
        }
    except HTTPException:
        raise
    except Exception as e:
        print(f"Error in google_login: {e}")
        raise HTTPException(status_code=400, detail=f"Authentication error: {str(e)}")

@app.get("/api/auth/google/callback", response_class=HTMLResponse)
async def google_oauth_callback(
    code: Optional[str] = Query(None),
    state: Optional[str] = Query(None),
    error: Optional[str] = Query(None)
):
    server_token = ""
    user_payload_str = "{}"
    if code:
        try:
            client_id = os.environ.get("GOOGLE_WEB_CLIENT_ID") or os.environ.get("EXPO_PUBLIC_GOOGLE_CLIENT_ID") or "1048666939206-189ioqrice49jv9cbqfukb6fvc4fboc7.apps.googleusercontent.com"
            client_secret = os.environ.get("GOOGLE_CLIENT_SECRET") or os.environ.get("EXPO_PUBLIC_GOOGLE_CLIENT_SECRET") or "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"
            redirect_uri = os.environ.get("EXPO_PUBLIC_GOOGLE_CALLBACK_URL") or "https://promoderation-renato-doctorally.ngrok-free.dev/api/auth/google/callback"

            async with httpx.AsyncClient(timeout=10.0) as http_client:
                token_resp = await http_client.post(
                    "https://oauth2.googleapis.com/token",
                    data={
                        "code": code,
                        "client_id": client_id,
                        "client_secret": client_secret,
                        "redirect_uri": redirect_uri,
                        "grant_type": "authorization_code"
                    }
                )
                if token_resp.status_code == 200:
                    t_data = token_resp.json()
                    raw_id_token = t_data.get("id_token")
                    raw_access_token = t_data.get("access_token")
                    verified = await verify_google_token(raw_id_token or raw_access_token)
                    if verified:
                        google_id = verified.get("google_id") or verified.get("sub")
                        email = verified.get("email") or ""
                        name = verified.get("name") or "Player"
                        user = get_or_create_google_user(
                            google_id=google_id,
                            email=email,
                            suggested_username=name,
                            avatar_color="#6366f1"
                        )
                        server_token = create_access_token(user_id=user["id"], email=user.get("email", ""))
                        user_payload_str = json.dumps(user)
        except Exception as e:
            print(f"[OAuth Callback Error] Code exchange failed: {e}")

    safe_state = (state or "").replace('"', '\\"')

    html_content = f"""<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Party Game - Успешный вход</title>
  <style>
    body {{
      background-color: #060b14;
      color: #ffffff;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      margin: 0;
      padding: 20px;
      box-sizing: border-box;
      text-align: center;
    }}
    .card {{
      background: #0d1527;
      border: 1.5px solid rgba(56, 189, 248, 0.3);
      border-radius: 24px;
      padding: 36px 24px;
      max-width: 380px;
      width: 100%;
      box-shadow: 0 10px 30px rgba(0,0,0,0.6);
    }}
    .icon {{
      font-size: 52px;
      margin-bottom: 16px;
    }}
    h2 {{
      margin: 0 0 10px;
      font-size: 24px;
      font-weight: 800;
      color: #38bdf8;
    }}
    p {{
      color: #94a3b8;
      font-size: 14px;
      line-height: 20px;
      margin-bottom: 24px;
    }}
    .btn {{
      display: block;
      background: #38bdf8;
      color: #041e49;
      font-weight: 800;
      font-size: 15px;
      padding: 14px 20px;
      border-radius: 14px;
      text-decoration: none;
      letter-spacing: 0.3px;
      margin-bottom: 12px;
    }}
    .btn-secondary {{
      background: rgba(56, 189, 248, 0.15);
      color: #38bdf8;
      border: 1px solid rgba(56, 189, 248, 0.4);
    }}
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">🎮</div>
    <h2>Вход выполнен!</h2>
    <p id="statusMsg">Возвращаемся в приложение Party Game...</p>
    <a id="openAppBtn" class="btn" href="#">Открыть Party Game</a>
    <a id="openExpoBtn" class="btn btn-secondary" style="display:none;" href="#">Открыть в Expo Go</a>
  </div>

  <script>
    var hash = window.location.hash || "";
    var search = window.location.search || "";
    var rawParams = (search.replace(/^\\?/, "") + "&" + hash.replace(/^#/, "")).replace(/^&+/, "");
    var urlParams = new URLSearchParams(rawParams);

    // Initial state from URL or server injected
    var state = urlParams.get("state") || "{safe_state}";
    var serverToken = "{server_token}";

    var finalParams = new URLSearchParams(rawParams);
    if (serverToken) {{
      finalParams.set("access_token", serverToken);
      finalParams.set("token", serverToken);
    }}
    var paramsStr = finalParams.toString();

    // Determine target deep link
    var targetUrl = "";
    if (state && (state.indexOf("://") > 0 || state.indexOf("http") === 0)) {{
      var sep = state.indexOf("?") >= 0 ? "&" : "?";
      targetUrl = state + sep + paramsStr;
    }} else {{
      targetUrl = "partygame://auth?" + paramsStr;
    }}

    var openAppBtn = document.getElementById("openAppBtn");
    var openExpoBtn = document.getElementById("openExpoBtn");

    openAppBtn.href = targetUrl;

    if (state && state.indexOf("exp://") === 0) {{
      openExpoBtn.style.display = "block";
      openExpoBtn.href = targetUrl;
    }}

    // Try automatic redirect
    setTimeout(function() {{
      try {{
        window.location.replace(targetUrl);
      }} catch(e) {{
        window.location.href = targetUrl;
      }}
    }}, 200);

    openAppBtn.onclick = function() {{
      window.location.href = targetUrl;
    }};
  </script>
</body>
</html>"""
    response = HTMLResponse(content=html_content)
    response.headers["ngrok-skip-browser-warning"] = "1"
    return response


@app.get("/api/users/{user_id}/history")
@app.get("/users/{user_id}/history")
def get_user_history_endpoint(
    user_id: str,
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    game_type: Optional[str] = Query(None)
):
    try:
        total, history = get_user_game_history(
            user_id=user_id,
            limit=limit,
            offset=offset,
            game_type=game_type
        )
        return {
            "status": "ok",
            "user_id": user_id,
            "total": total,
            "limit": limit,
            "offset": offset,
            "history": history
        }
    except Exception as e:
        print(f"Error fetching user history: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/users/{user_id}/stats")
@app.get("/users/{user_id}/stats")
def get_user_stats_endpoint(user_id: str):
    try:
        stats = get_user_game_stats_summary(user_id)
        if not stats:
            raise HTTPException(status_code=404, detail="User not found")
        return {
            "status": "ok",
            "user_id": user_id,
            "stats": stats
        }
    except HTTPException:
        raise
    except Exception as e:
        print(f"Error fetching user stats: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/users/search")
def search_student_users(q: str = Query("", min_length=1), current_user_id: str = ""):
    if not q or len(q.strip()) < 1:
        return {"users": []}
    users = search_users_for_friend_request(q.strip(), current_user_id)
    return {"users": users}

@app.put("/api/users/profile")
def update_profile(req: UpdateProfileRequest):
    ok, err, updated = update_user_profile(
        user_id=req.user_id,
        username=req.username,
        university=req.university or "",
        faculty=req.faculty or "",
        course=req.course or "",
        bio=req.bio or "",
        avatar_color=req.avatar_color or "#6366f1"
    )
    if not ok:
        raise HTTPException(status_code=400, detail=err)
    return {"status": "ok", "user": updated}

@app.get("/api/users/{user_id}")
def get_user_profile(user_id: str):
    user = get_user_by_id(user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return {"status": "ok", "user": user}

# --- FRIENDS ENDPOINTS ---

@app.get("/api/friends/list/{user_id}")
def list_friends(user_id: str):
    friends = get_friends(user_id)
    for f in friends:
        f["is_online"] = room_manager.is_user_online(f["id"])
    return {"friends": friends}

@app.post("/api/friends/request")
async def send_friend_request_endpoint(req: SendFriendRequestModel):
    ok, err, result = send_friend_request(req.sender_id, req.recipient_id)
    if not ok:
        raise HTTPException(status_code=400, detail=err)

    # Deliver real-time notification to recipient if online
    if not result.get("auto_accepted"):
        await room_manager.send_to_user(req.recipient_id, {
            "type": "friend_request_received",
            "request_id": result["request_id"],
            "sender": result["sender"]
        })
    else:
        # Both became friends automatically
        await room_manager.send_to_user(req.recipient_id, {
            "type": "friend_request_responded",
            "action": "accepted",
            "friend": result["sender"]
        })

    return {"status": "ok", "result": result}

@app.get("/api/friends/requests/incoming/{user_id}")
def get_incoming_requests(user_id: str):
    reqs = get_incoming_friend_requests(user_id)
    return {"requests": reqs}

@app.post("/api/friends/requests/respond")
async def respond_friend_request_endpoint(req: RespondFriendRequestModel):
    ok, err, result = respond_to_friend_request(req.request_id, req.recipient_id, req.action)
    if not ok:
        raise HTTPException(status_code=400, detail=err)

    # Send real-time notification to the original sender
    await room_manager.send_to_user(result["sender_id"], {
        "type": "friend_request_responded",
        "action": result["action"],  # 'accepted' or 'declined'
        "friend": result["friend"]
    })

    return {"status": "ok", "result": result}

@app.post("/api/friends/remove")
def remove_friend_endpoint(req: RemoveFriendRequest):
    removed = remove_friend(req.user_id, req.friend_id)
    return {"status": "ok", "removed": removed}

# --- ROOM INVITATIONS ---

@app.post("/api/rooms/{code}/invite")
async def invite_friend_to_room(code: str, req: InviteFriendRequest):
    room_code = code.upper().strip()
    room = room_manager.get_room(room_code)
    if not room:
        raise HTTPException(status_code=404, detail="Room not found")

    sender = get_user_by_id(req.sender_user_id)
    if not sender:
        raise HTTPException(status_code=404, detail="Sender user not found")

    # Check if recipient has muted invites for this room
    is_muted, remaining = is_room_invite_muted(req.friend_user_id, room_code)
    if is_muted:
        raise HTTPException(status_code=400, detail=f"Игрок временно отключил приглашения (подождите {remaining} сек.)")

    inv_id = create_room_invitation(req.sender_user_id, req.friend_user_id, room_code)

    invite_payload = {
        "type": "room_invitation",
        "invitation_id": inv_id,
        "room_code": room_code,
        "sender": {
            "id": sender["id"],
            "username": sender["username"],
            "university": sender.get("university", ""),
            "faculty": sender.get("faculty", ""),
            "course": sender.get("course", ""),
            "avatar_color": sender.get("avatar_color", "#6366f1")
        }
    }
    sent_live = await room_manager.send_to_user(req.friend_user_id, invite_payload)

    return {"status": "ok", "invitation_id": inv_id, "sent_live": sent_live}

@app.get("/api/invitations/{user_id}")
def get_invitations(user_id: str):
    invites = get_pending_invitations_for_user(user_id)
    return {"invitations": invites}

@app.post("/api/invitations/{invitation_id}/dismiss")
def dismiss_invite(invitation_id: int, user_id: str):
    dismiss_room_invitation(invitation_id, user_id)
    return {"status": "ok"}

@app.post("/api/invitations/{invitation_id}/mute_minute")
def mute_invite_minute(invitation_id: int, req: MuteInviteModel):
    dismiss_room_invitation(invitation_id, req.user_id)
    mute_room_invites_for_minute(req.user_id, req.room_code, req.duration_seconds)
    return {"status": "ok", "muted_seconds": req.duration_seconds}

# --- USER PRESENCE WEBSOCKET ---

@app.websocket("/ws/user/{user_id}")
async def user_presence_websocket(websocket: WebSocket, user_id: str):
    await websocket.accept()
    await room_manager.register_user_socket(user_id, websocket)

    pending = get_pending_invitations_for_user(user_id)
    if pending:
        try:
            await websocket.send_json({
                "type": "pending_invitations",
                "invitations": pending
            })
        except Exception:
            pass

    try:
        while True:
            data = await websocket.receive_json()
            if data.get("type") == "ping":
                await websocket.send_json({"type": "pong"})
    except WebSocketDisconnect:
        await room_manager.unregister_user_socket(user_id)
    except Exception as e:
        await room_manager.unregister_user_socket(user_id)

# --- ROOMS CREATION & LOBBY ENDPOINTS ---

@app.post("/api/rooms/create")
def create_room(req: CreateRoomRequest):
    player_id = str(uuid.uuid4())
    player = Player(
        id=player_id,
        nickname=req.nickname.strip(),
        avatar_color=req.avatar_color or "#6366f1",
        is_host=True,
        user_id=req.user_id,
        university=req.university or "",
        faculty=req.faculty or "",
        course=req.course or ""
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
        is_host=False,
        user_id=req.user_id,
        university=req.university or "",
        faculty=req.faculty or "",
        course=req.course or ""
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

# --- ROOM WEBSOCKET ENDPOINTS ---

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
