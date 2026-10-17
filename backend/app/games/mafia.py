import random
import time
from enum import Enum
from typing import Dict, List, Optional, Any, Set
from .base import BaseGame
from ..models import Player

class MafiaRole(str, Enum):
    MAFIA = "mafia"
    DON = "don"
    SHERIFF = "sheriff"
    DOCTOR = "doctor"
    CIVILIAN = "civilian"
    JESTER = "jester"

class MafiaPhase(str, Enum):
    ROLE_REVEAL = "role_reveal"           # 10s: Personal role animation & info
    NIGHT = "night"                       # 20s: Parallel action + Early Skip dummy hold (12-19s)
    DAY_ANNOUNCEMENT = "day_announcement" # 15s: Morning report of who died / miss
    LAST_WORD_NIGHT = "last_word_night"   # 60s: Night victim farewell (hidden until timer or reveal)
    DAY_DISCUSSION = "day_discussion"     # 20s: Short open debate
    DAY_VOTING = "day_voting"             # 20s: Suspect voting
    DAY_DEFENSE = "day_defense"           # 20s: Candidate defense speech
    DAY_REVOTE = "day_revote"             # 10s: Tie-breaker / Execution verdict
    LAST_WORD_DAY = "last_word_day"       # 60s: Executed player farewell (hidden until timer or reveal)
    GAME_OVER = "game_over"               # 20s: End screen & role reveals

class CampusMafiaGame(BaseGame):
    def __init__(self, room_code: str, players: Dict[str, Player]):
        super().__init__(room_code, players)
        self.phase = MafiaPhase.ROLE_REVEAL
        self.round_number = 1
        
        # Player statuses
        self.roles: Dict[str, MafiaRole] = {}
        self.alive: Dict[str, bool] = {pid: True for pid in players}
        
        # AFK tracking: inactive cycles counter
        self.afk_cycles: Dict[str, int] = {pid: 0 for pid in players}
        self.player_acted_this_cycle: Set[str] = set()
        
        # Night actions
        self.mafia_votes: Dict[str, str] = {}  # mafia_id -> target_id
        self.doctor_target: Optional[str] = None
        self.last_doctor_target: Optional[str] = None
        self.doctor_self_heals_used: int = 0
        
        # Sheriff / Investigator actions
        # Action format: {"type": "check" | "kill", "target_id": str}
        self.sheriff_action: Optional[Dict[str, str]] = None
        self.sheriff_results: Dict[str, Dict[str, str]] = {} # sheriff_id -> {target_id: "BLACK (MAFIA)"|"RED (PEACEFUL / INNOCENT)"}
        
        # Don action: Searches for the Sheriff
        self.don_target: Optional[str] = None
        self.don_results: Dict[str, Dict[str, str]] = {}     # don_id -> {target_id: "SHERIFF"|"NOT_SHERIFF"}
        
        # Early skip timing
        self.night_started_at: float = 0.0
        self.night_min_duration: float = 14.0 # Randomized between 12-19s
        
        # Casualties & announcements
        self.night_casualty: Optional[str] = None
        self.night_casualties: List[str] = []
        self.current_night_casualty_index: int = 0
        self.day_casualty: Optional[str] = None
        self.last_announcement: str = ""
        
        # Last words management (hidden for 60s until revealed)
        self.last_words_author: Optional[str] = None
        self.last_words_text: Optional[str] = None
        self.last_words_revealed: bool = False
        
        # Voting & Defense candidates
        self.day_votes: Dict[str, str] = {} # voter_id -> target_id
        self.defense_candidates: List[str] = []
        self.current_defense_index: int = 0
        self.revote_candidates: List[str] = []
        
        # Chat system: Strictly isolated channels
        self.living_messages: List[Dict[str, Any]] = []
        self.graveyard_messages: List[Dict[str, Any]] = []
        
        # Timers
        self.phase_ends_at: float = time.time() + 10.0 # 10s role reveal
        self.winner: Optional[str] = None # "civilians", "mafia", "jester"

    def start(self):
        """Assign roles based on player count."""
        player_ids = list(self.players.keys())
        random.shuffle(player_ids)
        total = len(player_ids)
        
        if total <= 5:
            has_don = True
            mafia_count = 0 # 1 Don total in small game
            has_sheriff = total >= 3
            has_doctor = total >= 4
            has_jester = False
        elif total <= 8:
            has_don = True
            mafia_count = 1 # 1 Don + 1 Mafia = 2 total
            has_sheriff = True
            has_doctor = True
            has_jester = total >= 7
        elif total <= 14:
            has_don = True
            mafia_count = 2 # 1 Don + 2 Mafia = 3 total
            has_sheriff = True
            has_doctor = True
            has_jester = True
        else:
            has_don = True
            mafia_count = max(2, (total // 4) - 1)
            has_sheriff = True
            has_doctor = True
            has_jester = True

        idx = 0
        if has_don and idx < total:
            self.roles[player_ids[idx]] = MafiaRole.DON
            idx += 1

        for _ in range(mafia_count):
            if idx < total:
                self.roles[player_ids[idx]] = MafiaRole.MAFIA
                idx += 1

        if has_sheriff and idx < total:
            self.roles[player_ids[idx]] = MafiaRole.SHERIFF
            idx += 1

        if has_doctor and idx < total:
            self.roles[player_ids[idx]] = MafiaRole.DOCTOR
            idx += 1

        if has_jester and idx < total:
            self.roles[player_ids[idx]] = MafiaRole.JESTER
            idx += 1

        while idx < total:
            self.roles[player_ids[idx]] = MafiaRole.CIVILIAN
            idx += 1

        # Step 1: Role Reveal (10s)
        self.phase = MafiaPhase.ROLE_REVEAL
        self.phase_ends_at = time.time() + 10.0

    def tick(self) -> Optional[Dict[str, Any]]:
        if self.is_finished:
            return None

        now = time.time()
        
        # Check early skip for Night:
        if self.phase == MafiaPhase.NIGHT:
            elapsed = now - self.night_started_at
            if elapsed >= self.night_min_duration and self._all_night_actions_submitted():
                return self._advance_phase()

        if now >= self.phase_ends_at:
            return self._advance_phase()
        return None

    def _all_night_actions_submitted(self) -> bool:
        """Check if all living active roles have submitted their night actions."""
        alive_mafia = [pid for pid, r in self.roles.items() if r in (MafiaRole.MAFIA, MafiaRole.DON) and self.alive[pid]]
        for m in alive_mafia:
            if m not in self.mafia_votes:
                return False

        alive_doctor = [pid for pid, r in self.roles.items() if r == MafiaRole.DOCTOR and self.alive[pid]]
        if alive_doctor and not self.doctor_target:
            return False

        alive_sheriff = [pid for pid, r in self.roles.items() if r == MafiaRole.SHERIFF and self.alive[pid]]
        if alive_sheriff and not self.sheriff_action:
            return False

        return True

    def _reveal_last_words(self):
        """Publish the hidden last words into the main chat for everyone to read."""
        if self.last_words_revealed:
            return
        self.last_words_revealed = True
        if self.last_words_author and self.last_words_author in self.players:
            author_name = self.players[self.last_words_author].nickname
            text = self.last_words_text.strip() if self.last_words_text else "(No final message was written)"
            msg = {
                "sender_id": self.last_words_author,
                "sender_name": f"💀 {author_name} (Last Words)",
                "text": text,
                "timestamp": time.time(),
                "is_ghost": False,
                "is_last_words": True,
            }
            self.living_messages.append(msg)

    def _advance_phase(self) -> Dict[str, Any]:
        if self.phase == MafiaPhase.ROLE_REVEAL:
            self._start_night()

        elif self.phase == MafiaPhase.NIGHT:
            self._resolve_night()

        elif self.phase == MafiaPhase.DAY_ANNOUNCEMENT:
            if self.night_casualties:
                # Step 4: Last Word of Night Victims (60s each)
                self.phase = MafiaPhase.LAST_WORD_NIGHT
                self.phase_ends_at = time.time() + 60.0
                self.current_night_casualty_index = 0
                self.night_casualty = self.night_casualties[0]
                self.last_words_author = self.night_casualty
                self.last_words_text = None
                self.last_words_revealed = False
            else:
                self._start_day_discussion()

        elif self.phase == MafiaPhase.LAST_WORD_NIGHT:
            self._reveal_last_words()
            # If there is another casualty from the night (e.g. Sheriff shot too), give them 60s
            if self.current_night_casualty_index + 1 < len(self.night_casualties):
                self.current_night_casualty_index += 1
                next_victim = self.night_casualties[self.current_night_casualty_index]
                self.phase = MafiaPhase.LAST_WORD_NIGHT
                self.phase_ends_at = time.time() + 60.0
                self.night_casualty = next_victim
                self.last_words_author = next_victim
                self.last_words_text = None
                self.last_words_revealed = False
            else:
                self._start_day_discussion()

        elif self.phase == MafiaPhase.DAY_DISCUSSION:
            # Step 6: Day Voting (20s)
            self.phase = MafiaPhase.DAY_VOTING
            self.day_votes.clear()
            self.phase_ends_at = time.time() + 20.0

        elif self.phase == MafiaPhase.DAY_VOTING:
            self._resolve_day_voting()

        elif self.phase == MafiaPhase.DAY_DEFENSE:
            self.current_defense_index += 1
            if self.current_defense_index < len(self.defense_candidates):
                self.phase = MafiaPhase.DAY_DEFENSE
                self.phase_ends_at = time.time() + 20.0
            else:
                # Step 8: Execution Verdict / Revote (10s)
                self.phase = MafiaPhase.DAY_REVOTE
                self.day_votes.clear()
                self.phase_ends_at = time.time() + 10.0

        elif self.phase == MafiaPhase.DAY_REVOTE:
            self._resolve_day_execution()

        elif self.phase == MafiaPhase.LAST_WORD_DAY:
            self._reveal_last_words()
            if not self._check_win_condition():
                self.round_number += 1
                self._check_afk_penalties()
                self._start_night()

        elif self.phase == MafiaPhase.GAME_OVER:
            pass

        return {"event": "phase_changed", "phase": self.phase}

    def _check_don_succession(self) -> Optional[str]:
        """
        Rule: If the Mafia Don is dead, the next surviving Mafia member
        inherits the Don title, abilities, and night hit leadership.
        """
        alive_don = next((pid for pid, r in self.roles.items() if r == MafiaRole.DON and self.alive.get(pid)), None)
        if alive_don:
            return None # Don is still alive

        alive_mafia = [pid for pid, r in self.roles.items() if r == MafiaRole.MAFIA and self.alive.get(pid)]
        if alive_mafia:
            new_don_id = alive_mafia[0]
            self.roles[new_don_id] = MafiaRole.DON
            new_don_name = self.players[new_don_id].nickname if new_don_id in self.players else "Mafia member"
            self.living_messages.append({
                "sender_name": "Game System",
                "text": f"👑 {new_don_name} has inherited the title of Mafia Don!",
                "is_ghost": False,
                "timestamp": time.time(),
            })
            return new_don_id
        return None

    def _start_night(self):
        # Step 2: Night Phase (20s) with randomized early skip delay (12-19s)
        self.phase = MafiaPhase.NIGHT
        self.night_started_at = time.time()
        self.night_min_duration = random.uniform(12.0, 19.0)
        self.phase_ends_at = time.time() + 20.0
        
        # Verify Don succession before night actions begin
        self._check_don_succession()

        self.mafia_votes.clear()
        self.doctor_target = None
        self.sheriff_action = None
        self.don_target = None

    def _start_day_discussion(self):
        # Step 5: Day Debates / Discussion (20s)
        self.phase = MafiaPhase.DAY_DISCUSSION
        self.phase_ends_at = time.time() + 20.0

    def _resolve_night(self):
        """Resolve night actions (Mafia kills, Doctor heals, Sheriff check/kill)."""
        # Determine Mafia victim:
        # If alive Don voted, the Don's decision is decisive!
        alive_don = next((pid for pid, r in self.roles.items() if r == MafiaRole.DON and self.alive.get(pid)), None)
        mafia_target = None
        if alive_don and self.mafia_votes.get(alive_don) and self.mafia_votes.get(alive_don) != "skip":
            mafia_target = self.mafia_votes[alive_don]
        else:
            target_counts: Dict[str, int] = {}
            for voter_id, target_id in self.mafia_votes.items():
                if self.alive.get(voter_id) and target_id != "skip":
                    target_counts[target_id] = target_counts.get(target_id, 0) + 1
            if target_counts:
                sorted_targets = sorted(target_counts.items(), key=lambda x: x[1], reverse=True)
                mafia_target = sorted_targets[0][0]

        sheriff_kill_target = None
        if self.sheriff_action and self.sheriff_action.get("type") == "kill":
            sheriff_kill_target = self.sheriff_action.get("target_id")

        effective_doctor_shield = self.doctor_target
        if self.doctor_target == self.last_doctor_target:
            effective_doctor_shield = None
        self.last_doctor_target = self.doctor_target

        casualties = set()
        
        if mafia_target:
            if mafia_target == effective_doctor_shield:
                # Saved by doctor!
                pass
            else:
                casualties.add(mafia_target)

        if sheriff_kill_target and self.alive.get(sheriff_kill_target):
            casualties.add(sheriff_kill_target)

        if casualties:
            for victim in casualties:
                self.alive[victim] = False
            
            # Check if Don was eliminated; if so, inherit Don role immediately
            self._check_don_succession()

            self.night_casualties = list(casualties)
            self.current_night_casualty_index = 0
            self.night_casualty = self.night_casualties[0]
            victim_names = ", ".join(self.players[vid].nickname for vid in self.night_casualties if vid in self.players)
            self.last_announcement = f"Tragedy in the city! Eliminated last night: {victim_names}."
        else:
            self.night_casualties = []
            self.current_night_casualty_index = 0
            self.night_casualty = None
            if mafia_target and mafia_target == effective_doctor_shield:
                self.last_announcement = "The night was perilous, but the Doctor successfully shielded a citizen from the attack!"
            else:
                self.last_announcement = "The night was peaceful. No casualties reported."

        # Step 3: Morning announcement (15s)
        self.phase = MafiaPhase.DAY_ANNOUNCEMENT
        self.phase_ends_at = time.time() + 15.0

        self._check_win_condition()

    def _resolve_day_voting(self):
        """Tally nominations and transition to candidate defense."""
        vote_counts: Dict[str, int] = {}
        for voter_id, target_id in self.day_votes.items():
            if self.alive.get(voter_id) and target_id != "skip":
                vote_counts[target_id] = vote_counts.get(target_id, 0) + 1

        if not vote_counts:
            self.last_announcement = "No suspects were nominated by the players."
            self.defense_candidates = []
            self._start_night()
            return

        sorted_votes = sorted(vote_counts.items(), key=lambda x: x[1], reverse=True)
        max_votes = sorted_votes[0][1]
        top_candidates = [tid for tid, count in sorted_votes if count == max_votes]
        
        self.defense_candidates = top_candidates
        self.current_defense_index = 0
        
        # Step 7: Candidate Defense (20s per candidate)
        self.phase = MafiaPhase.DAY_DEFENSE
        self.phase_ends_at = time.time() + 20.0

    def _resolve_day_execution(self):
        """Final execution verdict or tie resolution."""
        vote_counts: Dict[str, int] = {}
        for voter_id, target_id in self.day_votes.items():
            if self.alive.get(voter_id) and target_id != "skip":
                vote_counts[target_id] = vote_counts.get(target_id, 0) + 1

        eliminated_id = None
        if vote_counts:
            sorted_votes = sorted(vote_counts.items(), key=lambda x: x[1], reverse=True)
            top_target, count = sorted_votes[0]
            is_tie = len(sorted_votes) > 1 and sorted_votes[1][1] == count
            if not is_tie:
                eliminated_id = top_target

        if eliminated_id:
            self.alive[eliminated_id] = False
            self.day_casualty = eliminated_id
            self.last_words_author = eliminated_id
            self.last_words_text = None
            self.last_words_revealed = False

            # Check if Don was executed; if so, inherit Don role immediately
            self._check_don_succession()
            
            elim_name = self.players[eliminated_id].nickname
            role = self.roles[eliminated_id]
            self.last_announcement = f"By city court decision, {elim_name} was executed! Role: {role.value.upper()}."

            if role == MafiaRole.JESTER:
                self.winner = "jester"
                self.is_finished = True
                self.phase = MafiaPhase.GAME_OVER
                self.phase_ends_at = time.time() + 20.0
                return

            # Step 9: Last Word of Executed (60s)
            self.phase = MafiaPhase.LAST_WORD_DAY
            self.phase_ends_at = time.time() + 60.0
        else:
            self.day_casualty = None
            self.last_announcement = "The vote was tied or inconclusive. No one was executed today."
            if not self._check_win_condition():
                self.round_number += 1
                self._check_afk_penalties()
                self._start_night()

        self._check_win_condition()

    def _check_afk_penalties(self):
        """Rule 3: Eliminate players who do 0 actions for 2 full cycles."""
        for pid in list(self.alive.keys()):
            if self.alive[pid]:
                if pid not in self.player_acted_this_cycle:
                    self.afk_cycles[pid] += 1
                    if self.afk_cycles[pid] >= 2:
                        self.alive[pid] = False
                        msg = f"Player {self.players[pid].nickname} was removed due to inactivity (AFK penalty)."
                        self.last_announcement = msg
                else:
                    self.afk_cycles[pid] = 0
        self.player_acted_this_cycle.clear()
        self._check_don_succession()

    def _check_win_condition(self) -> bool:
        if self.winner:
            return True

        alive_mafia = [pid for pid, r in self.roles.items() if r in (MafiaRole.MAFIA, MafiaRole.DON) and self.alive[pid]]
        alive_civs = [pid for pid, r in self.roles.items() if r not in (MafiaRole.MAFIA, MafiaRole.DON) and self.alive[pid]]

        if len(alive_mafia) == 0:
            self.winner = "civilians"
            self.is_finished = True
            self.phase = MafiaPhase.GAME_OVER
            self.phase_ends_at = time.time() + 20.0
            return True
        elif len(alive_mafia) >= len(alive_civs):
            self.winner = "mafia"
            self.is_finished = True
            self.phase = MafiaPhase.GAME_OVER
            self.phase_ends_at = time.time() + 20.0
            return True
        return False

    def handle_action(self, player_id: str, action: str, data: Dict[str, Any]) -> Dict[str, Any]:
        """Process player interactions."""
        self.player_acted_this_cycle.add(player_id)

        # Handle Last Words typing & submission
        if action == "submit_last_words":
            if (self.phase == MafiaPhase.LAST_WORD_NIGHT and player_id == self.night_casualty) or \
               (self.phase == MafiaPhase.LAST_WORD_DAY and player_id == self.day_casualty):
                text = str(data.get("text", "")).strip()[:250]
                self.last_words_text = text
                instant_reveal = bool(data.get("reveal_now", False))
                if instant_reveal:
                    self._reveal_last_words()
                    self.phase_ends_at = time.time() # Advance phase immediately
                return {"status": "ok", "saved": True}
            return {"status": "error", "message": "Only the casualty can submit last words"}

        elif action == "night_action":
            if self.phase != MafiaPhase.NIGHT or not self.alive.get(player_id):
                return {"status": "error", "message": "Cannot act now"}

            role = self.roles.get(player_id)
            target_id = data.get("target_id")
            action_type = data.get("action_type", "check") # "check", "kill", "heal", or "don_search"

            # 1. MAFIA or DON
            if role in (MafiaRole.MAFIA, MafiaRole.DON):
                if action_type == "don_search" and role == MafiaRole.DON:
                    target_role = self.roles.get(target_id)
                    is_sheriff = "SHERIFF" if target_role == MafiaRole.SHERIFF else "NOT_SHERIFF"
                    if player_id not in self.don_results:
                        self.don_results[player_id] = {}
                    self.don_results[player_id][target_id] = is_sheriff
                    self.don_target = target_id
                    return {"status": "ok", "action": "don_searched", "result": is_sheriff, "target_id": target_id}
                else:
                    self.mafia_votes[player_id] = target_id
                    return {"status": "ok", "action": "mafia_voted", "target_id": target_id}

            # 2. DOCTOR
            elif role == MafiaRole.DOCTOR:
                if target_id == player_id:
                    if self.doctor_self_heals_used >= 1:
                        return {"status": "error", "message": "You can only heal yourself once per game!"}
                    self.doctor_self_heals_used += 1

                if target_id == self.last_doctor_target:
                    return {"status": "error", "message": "Cannot heal the same player two nights in a row!"}

                self.doctor_target = target_id
                return {"status": "ok", "action": "doctor_healed", "target_id": target_id}

            # 3. SHERIFF / KOMISSAR (Option A: Check alignment, Option B: Kill)
            elif role == MafiaRole.SHERIFF:
                if self.sheriff_action is not None:
                    return {"status": "error", "message": "Komissar (Sheriff) has already taken their action tonight!"}

                if not target_id or target_id == player_id or not self.alive.get(target_id):
                    return {"status": "error", "message": "Invalid target player!"}

                target_name = self.players[target_id].nickname if target_id in self.players else "Target"

                if action_type == "kill":
                    self.sheriff_action = {
                        "type": "kill",
                        "target_id": target_id,
                        "target_name": target_name,
                    }
                    return {"status": "ok", "action": "sheriff_shot", "target_id": target_id, "target_name": target_name}
                else:
                    # Option A: Investigate alignment (Red vs Black)
                    target_role = self.roles.get(target_id)
                    alignment = "BLACK (MAFIA)" if target_role in (MafiaRole.MAFIA, MafiaRole.DON) else "RED (PEACEFUL / INNOCENT)"
                    if player_id not in self.sheriff_results:
                        self.sheriff_results[player_id] = {}
                    self.sheriff_results[player_id][target_id] = alignment
                    self.sheriff_action = {
                        "type": "check",
                        "target_id": target_id,
                        "target_name": target_name,
                        "result": alignment,
                    }
                    return {"status": "ok", "action": "investigated", "result": alignment, "target_id": target_id, "target_name": target_name}

        elif action == "day_vote":
            if self.phase not in (MafiaPhase.DAY_VOTING, MafiaPhase.DAY_REVOTE) or not self.alive.get(player_id):
                return {"status": "error", "message": "Cannot vote now"}
            target_id = data.get("target_id")
            self.day_votes[player_id] = target_id
            return {"status": "ok", "action": "voted", "target_id": target_id}

        elif action == "send_chat":
            is_alive = self.alive.get(player_id, False)
            text = str(data.get("message", "")).strip()[:150]
            if not text:
                return {"status": "ignored"}

            sender_name = self.players[player_id].nickname
            msg = {
                "sender_id": player_id,
                "sender_name": sender_name,
                "text": text,
                "timestamp": time.time(),
                "is_ghost": not is_alive,
            }

            if is_alive:
                self.living_messages.append(msg)
            else:
                self.graveyard_messages.append(msg)

            return {"status": "ok", "message": msg}

        return {"status": "ignored"}

    def get_state_for_player(self, player_id: str) -> Dict[str, Any]:
        """Anti-Cheat state delivery with personalized win/loss calculation."""
        my_role = self.roles.get(player_id)
        is_alive = self.alive.get(player_id, False)

        public_players = []
        for pid, p in self.players.items():
            info = {
                "id": pid,
                "nickname": p.nickname,
                "avatar_color": p.avatar_color,
                "is_alive": self.alive.get(pid, True),
            }
            if self.is_finished:
                info["role"] = self.roles.get(pid).value
            elif my_role in (MafiaRole.MAFIA, MafiaRole.DON) and self.roles.get(pid) in (MafiaRole.MAFIA, MafiaRole.DON):
                info["role"] = self.roles.get(pid).value
            public_players.append(info)

        time_left = max(0, int(self.phase_ends_at - time.time()))

        # Rule 5: Win Condition for Dead Players
        personal_outcome = None
        if self.is_finished and self.winner:
            if not is_alive:
                personal_outcome = "lost_early"
            else:
                if self.winner == "jester":
                    personal_outcome = "won" if my_role == MafiaRole.JESTER else "lost"
                elif self.winner == "mafia":
                    personal_outcome = "won" if my_role in (MafiaRole.MAFIA, MafiaRole.DON) else "lost"
                elif self.winner == "civilians":
                    personal_outcome = "won" if my_role not in (MafiaRole.MAFIA, MafiaRole.DON, MafiaRole.JESTER) else "lost"

        current_defense_player_id = None
        if self.phase == MafiaPhase.DAY_DEFENSE and self.defense_candidates:
            if self.current_defense_index < len(self.defense_candidates):
                current_defense_player_id = self.defense_candidates[self.current_defense_index]

        # Determine last words visibility
        is_current_casualty = (
            (self.phase == MafiaPhase.LAST_WORD_NIGHT and player_id == self.night_casualty) or
            (self.phase == MafiaPhase.LAST_WORD_DAY and player_id == self.day_casualty)
        )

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
            "personal_outcome": personal_outcome,
            "night_casualty": self.night_casualty,
            "day_casualty": self.day_casualty,
            "current_defense_player_id": current_defense_player_id,
            "is_last_words_author": is_current_casualty,
            "last_words_author_name": (
                self.players[self.last_words_author].nickname
                if self.last_words_author and self.last_words_author in self.players
                else None
            ),
        }

        # Confidentiality check: only the casualty sees their draft during the 60s window!
        if is_current_casualty:
            state["my_last_words"] = self.last_words_text

        if my_role in (MafiaRole.MAFIA, MafiaRole.DON):
            alive_don = next((pid for pid, r in self.roles.items() if r == MafiaRole.DON and self.alive.get(pid)), None)
            state["don_player_id"] = alive_don
            state["is_don_alive"] = bool(alive_don)
            state["don_victim_target"] = self.mafia_votes.get(alive_don) if alive_don else None
            state["don_nickname"] = self.players[alive_don].nickname if alive_don and alive_don in self.players else None
            if self.phase == MafiaPhase.NIGHT:
                state["mafia_votes"] = self.mafia_votes

        if my_role == MafiaRole.DON:
            state["don_results"] = self.don_results.get(player_id, {})

        if my_role == MafiaRole.SHERIFF:
            state["sheriff_results"] = self.sheriff_results.get(player_id, {})
            state["sheriff_action"] = self.sheriff_action

        if my_role == MafiaRole.DOCTOR:
            state["doctor_self_heals_used"] = self.doctor_self_heals_used
            state["last_doctor_target"] = self.last_doctor_target

        if self.phase in (MafiaPhase.DAY_VOTING, MafiaPhase.DAY_REVOTE):
            state["day_votes"] = self.day_votes

        if is_alive:
            state["chat_messages"] = self.living_messages[-30:]
        else:
            state["chat_messages"] = self.graveyard_messages[-30:]

        return state
