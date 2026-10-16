from abc import ABC, abstractmethod
from typing import Dict, Any, List, Optional
from ..models import Player

class BaseGame(ABC):
    def __init__(self, room_code: str, players: Dict[str, Player]):
        self.room_code = room_code
        self.players = players
        self.is_finished = False
        self.winner = None

    @abstractmethod
    def start(self):
        """Initialize game, assign roles/questions, set initial timers."""
        pass

    @abstractmethod
    def handle_action(self, player_id: str, action: str, data: Dict[str, Any]) -> Dict[str, Any]:
        """Process an action submitted by a player."""
        pass

    @abstractmethod
    def tick(self) -> Optional[Dict[str, Any]]:
        """Periodic clock tick for countdowns and phase transitions."""
        pass

    @abstractmethod
    def get_state_for_player(self, player_id: str) -> Dict[str, Any]:
        """
        Return the perspective-safe state for a specific player.
        Crucial for anti-cheat: never leak other players' secret roles!
        """
        pass
