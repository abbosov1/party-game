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
    LAST_WORD_NIGHT = "last_word_night"   # 60s: Night victim farewell
    DAY_DISCUSSION = "day_discussion"     # 20s: Short open debate
    DAY_VOTING = "day_voting"             # 20s: Suspect voting
    DAY_DEFENSE = "day_defense"           # 20s: Candidate defense speech
    DAY_REVOTE = "day_revote"             # 10s: Tie-breaker / Execution verdict
    LAST_WORD_DAY = "last_word_day"       # 60s: Executed player farewell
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
        
        # Sheriff / Detective actions
        # Action format: {"type": "check" | "kill", "target_id": str}
        self.sheriff_action: Optional[Dict[str, str]] = None
        self.sheriff_results: Dict[str, Dict[str, str]] = {} # sheriff_id -> {target_id: "MAFIA"|"INNOCENT"}
        
        # Don action: Searches for the Sheriff
        self.don_target: Optional[str] = None
        self.don_results: Dict[str, Dict[str, str]] = {}     # don_id -> {target_id: "SHERIFF"|"NOT_SHERIFF"}
        
        # Early skip timing
        self.night_started_at: float = 0.0
        self.night_min_duration: float = 14.0 # Randomized between 12-19s
        
        # Casualties & announcements
        self.night_casualty: Optional[str] = None
        self.day_casualty: Optional[str] = None
        self.last_announcement: str = ""
        
        # Voting & Defense candidates
        self.day_votes: Dict[str, str] = {} # voter_id -> target_id
        self.defense_candidates: List[str] = []
        self.current_defense_index: int = 0
        self.revote_candidates: List[str] = []
        
        # Chat system: Strictly isolated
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
        
        # Role allocation:
        # 3-5 players: 1 Mafia, 1 Sheriff, 1 Doctor, Civilians
        # 6-8 players: 1 Don, 1 Mafia, 1 Sheriff, 1 Doctor, 1 Jester, Civilians
        # 9-14 players: 1 Don, 2 Mafia, 1 Sheriff, 1 Doctor, 1 Jester, Civilians
        # 15+ players: 1 Don, max(3, total//4) Mafia, 1 Sheriff, 1 Doctor, 1 Jester, Civilians
        if total <= 5:
            mafia_count = 1
            has_don = False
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
        # 1. Alive Mafia & Don
        alive_mafia = [pid for pid, r in self.roles.items() if r in (MafiaRole.MAFIA, MafiaRole.DON) and self.alive[pid]]
        for m in alive_mafia:
            if m not in self.mafia_votes:
                return False

        # 2. Alive Doctor
        alive_doctor = [pid for pid, r in self.roles.items() if r == MafiaRole.DOCTOR and self.alive[pid]]
        if alive_doctor and not self.doctor_target:
            return False

        # 3. Alive Sheriff
        alive_sheriff = [pid for pid, r in self.roles.items() if r == MafiaRole.SHERIFF and self.alive[pid]]
        if alive_sheriff and not self.sheriff_action:
            return False

        return True

    def _advance_phase(self) -> Dict[str, Any]:
        if self.phase == MafiaPhase.ROLE_REVEAL:
            self._start_night()

        elif self.phase == MafiaPhase.NIGHT:
            self._resolve_night()

        elif self.phase == MafiaPhase.DAY_ANNOUNCEMENT:
            if self.night_casualty and self.night_casualty in self.players:
                # Step 4: Last Word of Night Victim (60s)
                self.phase = MafiaPhase.LAST_WORD_NIGHT
                self.phase_ends_at = time.time() + 60.0
            else:
                # No casualty, move directly to Day Discussion
                self._start_day_discussion()

        elif self.phase == MafiaPhase.LAST_WORD_NIGHT:
            self._start_day_discussion()

        elif self.phase == MafiaPhase.DAY_DISCUSSION:
            # Step 6: Day Voting (20s)
            self.phase = MafiaPhase.DAY_VOTING
            self.day_votes.clear()
            self.phase_ends_at = time.time() + 20.0

        elif self.phase == MafiaPhase.DAY_VOTING:
            self._resolve_day_voting()

        elif self.phase == MafiaPhase.DAY_DEFENSE:
            # Move to next candidate or to verdict / revote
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
            if not self._check_win_condition():
                self.round_number += 1
                self._check_afk_penalties()
                self._start_night()

        elif self.phase == MafiaPhase.GAME_OVER:
            pass

        return {"event": "phase_changed", "phase": self.phase}

    def _start_night(self):
        # Step 2: Night Phase (20s) with randomized early skip delay (12-19s)
        self.phase = MafiaPhase.NIGHT
        self.night_started_at = time.time()
        self.night_min_duration = random.uniform(12.0, 19.0)
        self.phase_ends_at = time.time() + 20.0
        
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
        # 1. Mafia shot resolution
        target_counts: Dict[str, int] = {}
        for voter_id, target_id in self.mafia_votes.items():
            if self.alive.get(voter_id) and target_id != "skip":
                target_counts[target_id] = target_counts.get(target_id, 0) + 1
        
        mafia_target = None
        if target_counts:
            sorted_targets = sorted(target_counts.items(), key=lambda x: x[1], reverse=True)
            mafia_target = sorted_targets[0][0]

        # 2. Sheriff shot resolution (if sheriff chose "kill")
        sheriff_kill_target = None
        if self.sheriff_action and self.sheriff_action.get("type") == "kill":
            sheriff_kill_target = self.sheriff_action.get("target_id")

        # 3. Doctor protection
        # Doctor cannot heal the same person two nights in a row
        effective_doctor_shield = self.doctor_target
        if self.doctor_target == self.last_doctor_target:
            effective_doctor_shield = None
        self.last_doctor_target = self.doctor_target

        # Determine casualties
        casualties = set()
        
        if mafia_target:
            if mafia_target == effective_doctor_shield:
                # Saved by doctor!
                pass
            else:
                casualties.add(mafia_target)

        if sheriff_kill_target and self.alive.get(sheriff_kill_target):
            # Sheriff shot penetrates or hits target
            casualties.add(sheriff_kill_target)

        if casualties:
            for victim in casualties:
                self.alive[victim] = False
            victim_names = ", ".join(self.players[vid].nickname for vid in casualties if vid in self.players)
            self.last_announcement = f"Трагедия в кампусе! Ночью погиб(ли): {victim_names}."
            # Set prime night casualty for the 60s farewell speech
            self.night_casualty = next(iter(casualties))
        else:
            self.night_casualty = None
            if mafia_target and mafia_target == effective_doctor_shield:
                self.last_announcement = "Ночь была тревожной, но Доктор успешно спас студента от пули!"
            else:
                self.last_announcement = "Ночь прошла тихо. Никто не пострадал."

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
            # No votes cast, skip defense
            self.last_announcement = "Студенты не выдвинули подозреваемых на суд."
            self.defense_candidates = []
            self._start_night()
            return

        sorted_votes = sorted(vote_counts.items(), key=lambda x: x[1], reverse=True)
        max_votes = sorted_votes[0][1]
        
        # Get all candidates who got max_votes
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
            elim_name = self.players[eliminated_id].nickname
            role = self.roles[eliminated_id]
            self.last_announcement = f"По решению студенческого суда исключен {elim_name}! Его роль: {role.value.upper()}."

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
            self.last_announcement = "Голоса разделились поровну. Никто не был казнен."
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
                        msg = f"Студент {self.players[pid].nickname} исключен из игры за бездействие (AFK)."
                        self.last_announcement = msg
                else:
                    self.afk_cycles[pid] = 0
        self.player_acted_this_cycle.clear()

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
        # Mark player active for AFK check
        self.player_acted_this_cycle.add(player_id)

        if action == "skip_last_word":
            # Allow dying player to skip remaining time of their 60s speech
            if (self.phase == MafiaPhase.LAST_WORD_NIGHT and player_id == self.night_casualty) or \
               (self.phase == MafiaPhase.LAST_WORD_DAY and player_id == self.day_casualty):
                self.phase_ends_at = time.time() # Trigger instant phase advance
                return {"status": "ok", "action": "skipped"}

        elif action == "night_action":
            if self.phase != MafiaPhase.NIGHT or not self.alive.get(player_id):
                return {"status": "error", "message": "Cannot act now"}

            role = self.roles.get(player_id)
            target_id = data.get("target_id")
            action_type = data.get("action_type", "check") # "check" or "kill"

            # 1. MAFIA or DON
            if role in (MafiaRole.MAFIA, MafiaRole.DON):
                if action_type == "don_search" and role == MafiaRole.DON:
                    # Don checks if target is Sheriff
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
                # Rule: Self-heal only once per game
                if target_id == player_id:
                    if self.doctor_self_heals_used >= 1:
                        return {"status": "error", "message": "You can only heal yourself once per game!"}
                    self.doctor_self_heals_used += 1

                # Rule: Cannot heal same player two nights in a row
                if target_id == self.last_doctor_target:
                    return {"status": "error", "message": "Cannot heal the same student two nights in a row!"}

                self.doctor_target = target_id
                return {"status": "ok", "action": "doctor_healed", "target_id": target_id}

            # 3. SHERIFF (Expanded abilities: Check or Kill!)
            elif role == MafiaRole.SHERIFF:
                if action_type == "kill":
                    self.sheriff_action = {"type": "kill", "target_id": target_id}
                    return {"status": "ok", "action": "sheriff_shot", "target_id": target_id}
                else:
                    # Classic Check
                    self.sheriff_action = {"type": "check", "target_id": target_id}
                    target_role = self.roles.get(target_id)
                    affiliation = "MAFIA" if target_role in (MafiaRole.MAFIA, MafiaRole.DON) else "INNOCENT"
                    if player_id not in self.sheriff_results:
                        self.sheriff_results[player_id] = {}
                    self.sheriff_results[player_id][target_id] = affiliation
                    return {"status": "ok", "action": "investigated", "result": affiliation, "target_id": target_id}

        elif action == "day_vote":
            if self.phase not in (MafiaPhase.DAY_VOTING, MafiaPhase.DAY_REVOTE) or not self.alive.get(player_id):
                return {"status": "error", "message": "Cannot vote now"}
            target_id = data.get("target_id")
            self.day_votes[player_id] = target_id
            return {"status": "ok", "action": "voted", "target_id": target_id}

        elif action == "send_chat":
            # Chat routing based on living / dead status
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
        """
        Anti-Cheat state delivery with personalized win/loss calculation.
        """
        my_role = self.roles.get(player_id)
        is_alive = self.alive.get(player_id, False)

        public_players = []
        for pid, p in self.players.items():
            info = {
                "id": pid,
                "nickname": p.nickname,
                "avatar_color": p.avatar_color,
                "is_alive": self.alive.get(pid, True),
                "mic_muted": p.mic_muted or not self.alive.get(pid, True), # Dead are auto-muted for living
                "deafened": p.deafened,
            }
            # Only reveal role if game is over
            if self.is_finished:
                info["role"] = self.roles.get(pid).value
            elif my_role in (MafiaRole.MAFIA, MafiaRole.DON) and self.roles.get(pid) in (MafiaRole.MAFIA, MafiaRole.DON):
                info["role"] = self.roles.get(pid).value
            public_players.append(info)

        time_left = max(0, int(self.phase_ends_at - time.time()))

        # Rule 5: Win Condition for Dead Players
        # If dead, player NEVER gets a win, even if their team wins!
        personal_outcome = None
        if self.is_finished and self.winner:
            if not is_alive:
                personal_outcome = "lost_early" # "Вы проиграли / Выбыли досрочно"
            else:
                if self.winner == "jester":
                    personal_outcome = "won" if my_role == MafiaRole.JESTER else "lost"
                elif self.winner == "mafia":
                    personal_outcome = "won" if my_role in (MafiaRole.MAFIA, MafiaRole.DON) else "lost"
                elif self.winner == "civilians":
                    personal_outcome = "won" if my_role not in (MafiaRole.MAFIA, MafiaRole.DON, MafiaRole.JESTER) else "lost"

        # Defense candidate active right now
        current_defense_player_id = None
        if self.phase == MafiaPhase.DAY_DEFENSE and self.defense_candidates:
            if self.current_defense_index < len(self.defense_candidates):
                current_defense_player_id = self.defense_candidates[self.current_defense_index]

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
        }

        # Role-specific private feeds
        if my_role in (MafiaRole.MAFIA, MafiaRole.DON) and self.phase == MafiaPhase.NIGHT:
            state["mafia_votes"] = self.mafia_votes

        if my_role == MafiaRole.DON:
            state["don_results"] = self.don_results.get(player_id, {})

        if my_role == MafiaRole.SHERIFF:
            state["sheriff_results"] = self.sheriff_results.get(player_id, {})

        if my_role == MafiaRole.DOCTOR:
            state["doctor_self_heals_used"] = self.doctor_self_heals_used
            state["last_doctor_target"] = self.last_doctor_target

        if self.phase in (MafiaPhase.DAY_VOTING, MafiaPhase.DAY_REVOTE):
            state["day_votes"] = self.day_votes

        # Chat feeds:
        # Living players only receive living messages
        # Dead players receive Graveyard messages
        if is_alive:
            state["chat_messages"] = self.living_messages[-25:]
        else:
            state["chat_messages"] = self.graveyard_messages[-25:]

        return state
