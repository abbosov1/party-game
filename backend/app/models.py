from enum import Enum
from typing import Dict, List, Optional, Any
from pydantic import BaseModel, Field
import time

class GameType(str, Enum):
    MAFIA = "mafia"
    IMPOSTOR = "impostor"
    MEME_COURT = "meme_court"

class Player(BaseModel):
    id: str
    nickname: str  # represents user's unique username
    avatar_color: str = "#6366f1"
    is_host: bool = False
    is_ready: bool = False
    is_connected: bool = True
    mic_muted: bool = False
    deafened: bool = False
    user_id: Optional[str] = None
    university: Optional[str] = ""
    faculty: Optional[str] = ""
    course: Optional[str] = ""
    joined_at: float = Field(default_factory=time.time)

class RoomStatus(str, Enum):
    LOBBY = "lobby"
    PLAYING = "playing"
    ENDED = "ended"

class RoomInfo(BaseModel):
    code: str
    host_id: str
    selected_game: GameType = GameType.MAFIA
    status: RoomStatus = RoomStatus.LOBBY
    players_count: int = 0
    max_players: int = 30
    created_at: float = Field(default_factory=time.time)

class CreateRoomRequest(BaseModel):
    nickname: str  # user's username
    avatar_color: Optional[str] = "#6366f1"
    user_id: Optional[str] = None
    university: Optional[str] = ""
    faculty: Optional[str] = ""
    course: Optional[str] = ""

class JoinRoomRequest(BaseModel):
    code: str
    nickname: str  # user's username
    avatar_color: Optional[str] = "#ec4899"
    user_id: Optional[str] = None
    university: Optional[str] = ""
    faculty: Optional[str] = ""
    course: Optional[str] = ""

class LeaveRoomRequest(BaseModel):
    code: str
    player_id: str

class WSMessage(BaseModel):
    type: str
    payload: Dict[str, Any] = Field(default_factory=dict)

class AuthLoginRequest(BaseModel):
    username: str
    password: str
    avatar_color: Optional[str] = "#6366f1"

class RefreshTokenRequest(BaseModel):
    refresh_token: str

class GoogleLoginRequest(BaseModel):
    token: Optional[str] = None
    id_token: Optional[str] = None
    email: Optional[str] = None
    google_id: Optional[str] = None
    suggested_username: Optional[str] = None
    avatar_color: Optional[str] = "#6366f1"

class UpdateProfileRequest(BaseModel):
    user_id: str
    username: str
    university: Optional[str] = ""
    faculty: Optional[str] = ""
    course: Optional[str] = ""
    bio: Optional[str] = ""
    avatar_color: Optional[str] = "#6366f1"

class AddFriendRequest(BaseModel):
    user_id: str
    friend_username: str

class RemoveFriendRequest(BaseModel):
    user_id: str
    friend_id: str

class InviteFriendRequest(BaseModel):
    sender_user_id: str
    friend_user_id: str

class SendFriendRequestModel(BaseModel):
    sender_id: str
    recipient_id: str

class RespondFriendRequestModel(BaseModel):
    request_id: int
    recipient_id: str
    action: str  # 'accept' or 'decline'

class MuteInviteModel(BaseModel):
    user_id: str
    room_code: str
    duration_seconds: int = 60

