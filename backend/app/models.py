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
    nickname: str
    avatar_color: str = "#6366f1"
    is_host: bool = False
    is_ready: bool = False
    is_connected: bool = True
    mic_muted: bool = False
    deafened: bool = False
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
    nickname: str
    avatar_color: Optional[str] = "#6366f1"

class JoinRoomRequest(BaseModel):
    code: str
    nickname: str
    avatar_color: Optional[str] = "#ec4899"

class LeaveRoomRequest(BaseModel):
    code: str
    player_id: str

class WSMessage(BaseModel):
    type: str
    payload: Dict[str, Any] = Field(default_factory=dict)
