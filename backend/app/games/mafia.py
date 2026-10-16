import random
import time
from enum import Enum
from typing import Dict, List, Optional, Any, Set
from .base import BaseGame
from ..models import Player

class MafiaRole(str, Enum):
    MAFIA = "mafia"
    DOCTOR = "doctor"
    DETECTIVE = "detective"
    CIVILIAN = "civilian"
    JESTER = "jester"

class MafiaPhase(str, Enum):
    ROLE_REVEAL = "role_reveal"
    NIGHT = "night"
    DAY_ANNOUNCEMENT = "day_announcement"
    DAY_DISCUSSION = "day_discussion"
    DAY_VOTING = "day_voting"
    DAY_EXECUTION = "day_execution"
    GAME_OVER = "game_over"

class CampusMafiaGame(BaseGame):
    def __init__(self, room_code: str, players: Dict[str, Player]):
        super().__init__(room_code, players)
        self.phase = MafiaPhase.ROLE_REVEAL
        self.round_number = 1
        
        # Player statuses
        self.roles: Dict[str, MafiaRole] = {}
        self.alive: Dict[str, bool] = {pid: True for pid in players}
        self.ready_players: Set[str] = set()
        
        # Night actions
        self.mafia_votes: Dict[str, str] = {}  # mafia_player_id -> target_player_id
        self.doctor_target: Optional[str] = None
        self.detective_target: Optional[str] = None
        self.detective_results: Dict[str, Dict[str, str]] = {}  # detective_id -> {target_id: "MAFIA"|"INNOCENT"}
        
        # Day actions
        self.day_votes: Dict[str, str] = {}  # voter_id -> target_player_id
        self.night_casualty: Optional[str] = None
        self.day_casualty: Optional[str] = None
        self.last_announcement: str = ""
        
        # Ghost chat
        self.ghost_messages: List[Dict[str, Any]] = []
        
        # Timers
        self.phase_ends_at: float = time.time() + 25.0
        self.winner: Optional[str] = None # "civilians", "mafia", "jester"

    def start(self):
        """Assign roles randomly based on player count."""
        player_ids = list(self.players.keys())
        random.shuffle(player_ids)
        total = len(player_ids)
        
        # Role distribution formula:
        # Mafia count: 1 for <= 5 players, 2 for 6-9, 3 for 10-15, 4 for 16+
        if total <= 5:
            mafia_count = 1
            has_doctor = total >= 4
            has_detective = total >= 4
            has_jester = False
        elif total <= 8:
            mafia_count = 2
            has_doctor = True
            has_detective = True
            has_jester = total >= 7
        elif total <= 14:
            mafia_count = 3
            has_doctor = True
            has_detective = True
            has_jester = True
        else:
            mafia_count = max(3, total // 4)
            has_doctor = True
            has_detective = True
            has_jester = True

        idx = 0
        # Assign Mafia
        for _ in range(mafia_count):
            self.roles[player_ids[idx]] = MafiaRole.MAFIA
            idx += 1
            
        # Assign Doctor
        if has_doctor and idx < total:
            self.roles[player_ids[idx]] = MafiaRole.DOCTOR
            idx += 1
            
        # Assign Detective
        if has_detective and idx < total:
            self.roles[player_ids[idx]] = MafiaRole.DETECTIVE
            idx += 1
            
        # Assign Jester
        if has_jester and idx < total:
            self.roles[player_ids[idx]] = MafiaRole.JESTER
            idx += 1
            
        # Remainder are Civilians
        while idx < total:
            self.roles[player_ids[idx]] = MafiaRole.CIVILIAN
            idx += 1

        self.phase = MafiaPhase.ROLE_REVEAL
        self.phase_ends_at = time.time() + 20.0  # 20 seconds to read role

    def tick(self) -> Optional[Dict[str, Any]]:
        """Check countdowns and trigger transitions automatically."""
        if self.is_finished:
            return None

        now = time.time()
        if now >= self.phase_ends_at:
            return self._advance_phase()
        return None

    def _advance_phase(self) -> Dict[str, Any]:
        if self.phase == MafiaPhase.ROLE_REVEAL:
            self._start_night()
        elif self.phase == MafiaPhase.NIGHT:
            self._resolve_night()
        elif self.phase == MafiaPhase.DAY_ANNOUNCEMENT:
            self.phase = MafiaPhase.DAY_DISCUSSION
            self.phase_ends_at = time.time() + 50.0  # 50s debate
        elif self.phase == MafiaPhase.DAY_DISCUSSION:
            self.phase = MafiaPhase.DAY_VOTING
            self.day_votes.clear()
            self.phase_ends_at = time.time() + 35.0  # 35s to cast votes
        elif self.phase == MafiaPhase.DAY_VOTING:
            self._resolve_day_voting()
        elif self.phase == MafiaPhase.DAY_EXECUTION:
            # Check win conditions
            if not self._check_win_condition():
                self.round_number += 1
                self._start_night()
        return {"event": "phase_changed", "phase": self.phase}

    def _start_night(self):
        self.phase = MafiaPhase.NIGHT
        self.phase_ends_at = time.time() + 35.0
        self.mafia_votes.clear()
        self.doctor_target = None
        self.detective_target = None

    def _resolve_night(self):
        # 1. Determine who Mafia attacked
        # Count target votes
        target_counts: Dict[str, int] = {}
        for voter_id, target_id in self.mafia_votes.items():
            if self.alive.get(voter_id):
                target_counts[target_id] = target_counts.get(target_id, 0) + 1
        
        killed_player_id = None
        if target_counts:
            # Player with most votes
            sorted_targets = sorted(target_counts.items(), key=lambda x: x[1], reverse=True)
            candidate = sorted_targets[0][0]
            # Check if Doctor healed them
            if candidate == self.doctor_target:
                # Saved!
                killed_player_id = None
                self.last_announcement = "The night was quiet. The Doctor successfully protected a student!"
            else:
                killed_player_id = candidate
                self.alive[killed_player_id] = False
                victim_name = self.players[killed_player_id].nickname
                self.last_announcement = f"Tragedy struck campus last night! {victim_name} was eliminated."
        else:
            self.last_announcement = "The night was peaceful. No attacks were made."

        self.night_casualty = killed_player_id
        self.phase = MafiaPhase.DAY_ANNOUNCEMENT
        self.phase_ends_at = time.time() + 8.0

        self._check_win_condition()

    def _resolve_day_voting(self):
        # Count votes
        vote_counts: Dict[str, int] = {}
        for voter_id, target_id in self.day_votes.items():
            if self.alive.get(voter_id) and target_id != "skip":
                vote_counts[target_id] = vote_counts.get(target_id, 0) + 1

        eliminated_id = None
        if vote_counts:
            sorted_votes = sorted(vote_counts.items(), key=lambda x: x[1], reverse=True)
            top_target, count = sorted_votes[0]
            # Check if strictly more than second place (plurality)
            is_tie = len(sorted_votes) > 1 and sorted_votes[1][1] == count
            if not is_tie and count >= 2: # At least 2 votes required to lynch
                eliminated_id = top_target

        if eliminated_id:
            self.alive[eliminated_id] = False
            self.day_casualty = eliminated_id
            elim_name = self.players[eliminated_id].nickname
            role = self.roles[eliminated_id]
            self.last_announcement = f"The campus voted out {elim_name}! Their role was: {role.value.upper()}."

            if role == MafiaRole.JESTER:
                self.winner = "jester"
                self.is_finished = True
                self.phase = MafiaPhase.GAME_OVER
                return
        else:
            self.day_casualty = None
            self.last_announcement = "The vote was tied or inconclusive. Nobody was expelled today."

        self.phase = MafiaPhase.DAY_EXECUTION
        self.phase_ends_at = time.time() + 8.0
        self._check_win_condition()

    def _check_win_condition(self) -> bool:
        if self.winner:
            return True

        alive_mafia = [pid for pid, role in self.roles.items() if role == MafiaRole.MAFIA and self.alive[pid]]
        alive_civs = [pid for pid, role in self.roles.items() if role != MafiaRole.MAFIA and self.alive[pid]]

        if len(alive_mafia) == 0:
            self.winner = "civilians"
            self.is_finished = True
            self.phase = MafiaPhase.GAME_OVER
            return True
        elif len(alive_mafia) >= len(alive_civs):
            self.winner = "mafia"
            self.is_finished = True
            self.phase = MafiaPhase.GAME_OVER
            return True
        return False

    def handle_action(self, player_id: str, action: str, data: Dict[str, Any]) -> Dict[str, Any]:
        """Handle incoming actions from players."""
        if action == "role_ready":
            self.ready_players.add(player_id)
            if len(self.ready_players) == len(self.players):
                self._start_night()
            return {"status": "ok"}

        elif action == "night_action":
            if self.phase != MafiaPhase.NIGHT or not self.alive.get(player_id):
                return {"status": "error", "message": "Cannot act now"}

            role = self.roles.get(player_id)
            target_id = data.get("target_id")

            if role == MafiaRole.MAFIA:
                # Mafia selects target
                self.mafia_votes[player_id] = target_id
                return {"status": "ok", "action": "mafia_voted", "target_id": target_id}

            elif role == MafiaRole.DOCTOR:
                self.doctor_target = target_id
                return {"status": "ok", "action": "doctor_healed", "target_id": target_id}

            elif role == MafiaRole.DETECTIVE:
                self.detective_target = target_id
                # Reveal affiliation privately to detective
                target_role = self.roles.get(target_id)
                affiliation = "MAFIA" if target_role == MafiaRole.MAFIA else "INNOCENT"
                if player_id not in self.detective_results:
                    self.detective_results[player_id] = {}
                self.detective_results[player_id][target_id] = affiliation
                return {"status": "ok", "action": "investigated", "result": affiliation, "target_id": target_id}

        elif action == "day_vote":
            if self.phase != MafiaPhase.DAY_VOTING or not self.alive.get(player_id):
                return {"status": "error", "message": "Cannot vote now"}
            target_id = data.get("target_id")  # Can be a player_id or "skip"
            self.day_votes[player_id] = target_id
            return {"status": "ok", "action": "voted", "target_id": target_id}

        elif action == "ghost_chat":
            # Only dead players can post in ghost chat
            if self.alive.get(player_id):
                return {"status": "error", "message": "Only dead players can use ghost chat"}
            text = str(data.get("message", "")).strip()[:100]
            if text:
                sender_name = self.players[player_id].nickname
                msg = {"sender_id": player_id, "sender_name": sender_name, "text": text, "timestamp": time.time()}
                self.ghost_messages.append(msg)
                return {"status": "ok", "message": msg}

        return {"status": "ignored"}

    def get_state_for_player(self, player_id: str) -> Dict[str, Any]:
        """
        ANTI-CHEAT PERSPECTIVE STATE:
        Never reveals secret roles of other players to the client!
        """
        my_role = self.roles.get(player_id)
        is_alive = self.alive.get(player_id, False)

        # Build public player directory (safe info only)
        public_players = []
        for pid, p in self.players.items():
            info = {
                "id": pid,
                "nickname": p.nickname,
                "avatar_color": p.avatar_color,
                "is_alive": self.alive.get(pid, True),
            }
            # Only reveal role if game is over, or player is dead and phase >= DAY_EXECUTION
            if self.is_finished:
                info["role"] = self.roles.get(pid).value
            elif my_role == MafiaRole.MAFIA and self.roles.get(pid) == MafiaRole.MAFIA:
                # Mafia can see fellow Mafia teammates!
                info["role"] = "mafia"
            public_players.append(info)

        time_left = max(0, int(self.phase_ends_at - time.time()))

        state = {
            "game_type": "mafia",
            "phase": self.phase.value,
            "round_number": self.round_number,
            "time_left": time_left,
            "is_alive": is_alive,
            "my_role": my_role.value if my_role else "civilian",
            "players": public_players,
            "announcement": self.last_announcement,
            "winner": self.winner,
        }

        # Role-specific private feeds
        if my_role == MafiaRole.MAFIA and self.phase == MafiaPhase.NIGHT:
            # Mafia sees teammates' live target choices
            state["mafia_votes"] = self.mafia_votes

        if my_role == MafiaRole.DETECTIVE:
            # Detective's investigation history
            state["investigations"] = self.detective_results.get(player_id, {})

        if self.phase == MafiaPhase.DAY_VOTING:
            # Tally of current votes (who voted for whom)
            state["day_votes"] = self.day_votes

        # Dead players get ghost chat messages
        if not is_alive or self.is_finished:
            state["ghost_messages"] = self.ghost_messages[-20:]

        return state
