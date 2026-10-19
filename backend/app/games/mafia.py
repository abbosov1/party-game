import random
import time
from enum import Enum
from typing import Dict, List, Optional, Any, Set
from .base import BaseGame
from ..models import Player

class MafiaRole(str, Enum):
    # 🕊️ Мирные (Peaceful / Town)
    CIVILIAN = "civilian"       # Мирный житель
    SHERIFF = "sheriff"         # Комиссар
    DOCTOR = "doctor"           # Доктор
    MISTRESS = "mistress"       # Любовница
    HOBO = "hobo"               # Бомж
    LUCKY = "lucky"             # Счастливчик
    SPY = "spy"                 # Шпион
    SERGEANT = "sergeant"       # Сержант
    PRESIDENT = "president"     # Президент
    BODYGUARD = "bodyguard"     # Телохранитель
    PAPARAZZI = "paparazzi"     # Папарации
    FAN = "fan"                 # Фанат
    PROFESSOR = "professor"     # Профессор
    STUDENT = "student"         # Студент (создается Профессором)
    INTERN = "intern"           # Интерн (выпускник Профессора)
    KAMIKAZE = "kamikaze"       # Смертник

    # 🦹‍♂️ Мафия (Mafia Syndicate)
    DON = "don"                 # Дон
    MAFIA = "mafia"             # Мафия
    LAWYER = "lawyer"           # Адвокат
    DON_WIFE = "don_wife"       # Жена Дона

    # 🔪 Одиночки (Neutrals / Solos)
    MANIAC = "maniac"           # Маньяк
    TERRORIST = "terrorist"     # Террорист
    SUICIDE = "suicide"         # Самоубийца
    JESTER = "suicide"          # Алиас для обратной совместимости
    BARTENDER = "bartender"     # Бармен
    JOURNALIST = "journalist"   # Журналист

# Factions definition
MAFIA_FACTION = {
    MafiaRole.DON,
    MafiaRole.MAFIA,
    MafiaRole.LAWYER,
    MafiaRole.DON_WIFE,
}

PEACEFUL_FACTION = {
    MafiaRole.CIVILIAN,
    MafiaRole.SHERIFF,
    MafiaRole.DOCTOR,
    MafiaRole.MISTRESS,
    MafiaRole.HOBO,
    MafiaRole.LUCKY,
    MafiaRole.SPY,
    MafiaRole.SERGEANT,
    MafiaRole.PRESIDENT,
    MafiaRole.BODYGUARD,
    MafiaRole.PAPARAZZI,
    MafiaRole.FAN,
    MafiaRole.PROFESSOR,
    MafiaRole.STUDENT,
    MafiaRole.INTERN,
    MafiaRole.KAMIKAZE,
}

NEUTRAL_FACTION = {
    MafiaRole.MANIAC,
    MafiaRole.TERRORIST,
    MafiaRole.SUICIDE,
    MafiaRole.BARTENDER,
    MafiaRole.JOURNALIST,
}

ROLE_TITLES_RU = {
    MafiaRole.CIVILIAN: "Мирный житель",
    MafiaRole.SHERIFF: "Комиссар",
    MafiaRole.DOCTOR: "Доктор",
    MafiaRole.MISTRESS: "Любовница",
    MafiaRole.HOBO: "Бомж",
    MafiaRole.LUCKY: "Счастливчик",
    MafiaRole.SPY: "Шпион",
    MafiaRole.SERGEANT: "Сержант",
    MafiaRole.PRESIDENT: "Президент",
    MafiaRole.BODYGUARD: "Телохранитель",
    MafiaRole.PAPARAZZI: "Папарации",
    MafiaRole.FAN: "Фанат",
    MafiaRole.PROFESSOR: "Профессор",
    MafiaRole.STUDENT: "Студент",
    MafiaRole.INTERN: "Интерн",
    MafiaRole.KAMIKAZE: "Смертник",
    MafiaRole.DON: "Дон",
    MafiaRole.MAFIA: "Мафия",
    MafiaRole.LAWYER: "Адвокат",
    MafiaRole.DON_WIFE: "Жена Дона",
    MafiaRole.MANIAC: "Маньяк",
    MafiaRole.TERRORIST: "Террорист",
    MafiaRole.SUICIDE: "Самоубийца",
    MafiaRole.BARTENDER: "Бармен",
    MafiaRole.JOURNALIST: "Журналист",
}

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
        
        # --- Night Actions & Roles State ---
        # 1. Mafia & Don
        self.mafia_votes: Dict[str, str] = {}  # mafia_id -> target_id
        self.don_target: Optional[str] = None
        self.don_results: Dict[str, Dict[str, str]] = {}     # don_id -> {target_id: "SHERIFF"|"NOT_SHERIFF"}
        
        # 2. Doctor & Intern
        self.doctor_target: Optional[str] = None
        self.last_doctor_target: Optional[str] = None
        self.doctor_self_heals_used: int = 0
        
        # 3. Sheriff / Komissar & Sergeant
        self.sheriff_action: Optional[Dict[str, Any]] = None # {"type": "check"|"kill", "target_id": str, "target_name": str, "result": str}
        self.sheriff_results: Dict[str, Dict[str, str]] = {} # sheriff_id -> {target_id: result_str}
        
        # 4. Mistress (Любовница)
        self.mistress_target: Optional[str] = None
        self.last_mistress_target: Optional[str] = None
        
        # 5. Hobo (Бомж)
        self.hobo_target: Optional[str] = None
        self.last_hobo_target: Optional[str] = None
        self.hobo_results: Dict[str, Dict[str, str]] = {} # hobo_id -> {round: text}
        
        # 6. Bodyguard (Телохранитель)
        self.bodyguard_target: Optional[str] = None
        
        # 7. Paparazzi (Папарации)
        self.paparazzi_target: Optional[str] = None
        self.last_paparazzi_target: Optional[str] = None
        self.paparazzi_results: Dict[str, Dict[str, str]] = {} # paparazzi_id -> {round: text}
        
        # 8. Lawyer (Адвокат)
        self.lawyer_target: Optional[str] = None
        self.last_lawyer_target: Optional[str] = None
        self.lawyer_alibi_player: Optional[str] = None # Protected from daytime execution
        
        # 9. Don's Wife (Жена Дона)
        self.don_wife_action: Optional[Dict[str, Any]] = None # {"type": "check"|"silence", "target_id": str, "result": str}
        self.don_wife_silence_used: bool = False
        self.don_wife_results: Dict[str, Dict[str, str]] = {}
        
        # 10. Maniac (Маньяк)
        self.maniac_target: Optional[str] = None
        self.last_maniac_target: Optional[str] = None
        
        # 11. Terrorist (Террорист)
        self.terrorist_action: Optional[Dict[str, Any]] = None # {"type": "plant"|"detonate", "target_id": str}
        self.terrorist_bombs: Set[str] = set() # player_ids with planted bombs
        self.terrorist_kills_total: int = 0
        
        # 12. Bartender (Бармен)
        self.bartender_target: Optional[str] = None
        self.intoxicated_player: Optional[str] = None
        
        # 13. Journalist (Журналист)
        self.journalist_target: Optional[str] = None
        self.journalist_reports: List[str] = []
        
        # 14. Fan (Фанат)
        self.fan_idols: Dict[str, str] = {} # fan_id -> idol_player_id
        self.fan_turned_neutral: Set[str] = set() # fans whose idols died
        self.fan_kill_target: Optional[str] = None
        
        # 15. Professor & Student (Профессор и Студент)
        self.professor_target: Optional[str] = None
        self.student_progress: Dict[str, Dict[str, Any]] = {} # student_id -> {"nights": int, "track": "sergeant"|"intern"}
        
        # 16. Kamikaze (Смертник)
        self.kamikaze_revenge_target: Optional[str] = None # player picked upon daytime execution
        
        # 17. President (Президент)
        self.president_decrees_used: int = 0
        self.president_decree_active: Optional[str] = None
        
        # Silencing tracking (Mistress or Don's Wife)
        self.silenced_players: Set[str] = set() # cannot speak or vote on day
        
        # Early skip timing
        self.game_started_at: float = time.time()
        self.night_started_at: float = 0.0
        self.night_min_duration: float = 14.0 # Randomized between 12-19s
        
        # Casualties & announcements
        self.night_casualty: Optional[str] = None
        self.night_casualties: List[str] = []
        self.current_night_casualty_index: int = 0
        self.day_casualty: Optional[str] = None
        self.last_announcement: str = ""
        
        # Last words management (non-blocking for alive players)
        self.last_words_author: Optional[str] = None
        self.last_words_text: Optional[str] = None
        self.last_words_revealed: bool = False
        self.last_words_authors_submitted: Set[str] = set()
        self.latest_last_words: Optional[Dict[str, Any]] = None
        
        # Voting & Defense candidates
        self.day_votes: Dict[str, str] = {} # voter_id -> target_id
        self.defense_candidates: List[str] = []
        self.current_defense_index: int = 0
        self.revote_candidates: List[str] = []
        
        # Chat system: Strictly isolated channels
        self.living_messages: List[Dict[str, Any]] = []
        self.graveyard_messages: List[Dict[str, Any]] = []
        self.mafia_messages: List[Dict[str, Any]] = [] # Secret Mafia frequency (Spy has wiretap!)
        
        # Timers
        self.phase_ends_at: float = time.time() + 10.0 # 10s role reveal
        self.winner: Optional[str] = None # "civilians", "mafia", "suicide", "terrorist", "maniac"

    def start(self):
        """Assign roles based on player count adhering to Mafioso rules."""
        player_ids = list(self.players.keys())
        random.shuffle(player_ids)
        total = len(player_ids)
        
        assigned_roles: List[MafiaRole] = []
        
        if total <= 4:
            # 3-4 players: 1 Mafia (Don), Sheriff, Doctor, (Civilian)
            base = [MafiaRole.DON, MafiaRole.SHERIFF, MafiaRole.DOCTOR]
            if total == 4:
                base.append(random.choice([MafiaRole.CIVILIAN, MafiaRole.MISTRESS, MafiaRole.LUCKY]))
            assigned_roles = base
        elif total <= 6:
            # 5-6 players: 1-2 Mafia (Don, +Mafia if 6), Sheriff, Doctor, Mistress/Civilian, Neutral
            if total == 5:
                # 5 players: 1 Mafia (Don), 1 Sheriff, 1 Doctor, 1 Mistress/Civilian, 1 Neutral
                assigned_roles = [
                    MafiaRole.DON,
                    MafiaRole.SHERIFF,
                    MafiaRole.DOCTOR,
                    random.choice([MafiaRole.MISTRESS, MafiaRole.CIVILIAN, MafiaRole.LUCKY]),
                    random.choice([MafiaRole.SUICIDE, MafiaRole.BARTENDER, MafiaRole.MANIAC, MafiaRole.CIVILIAN]),
                ]
            else:
                # 6 players: 2 Mafia (Don + Mafia), 1 Sheriff, 1 Doctor, 1 Mistress, 1 Civilian/Neutral
                assigned_roles = [
                    MafiaRole.DON,
                    MafiaRole.MAFIA,
                    MafiaRole.SHERIFF,
                    MafiaRole.DOCTOR,
                    MafiaRole.MISTRESS,
                    random.choice([MafiaRole.CIVILIAN, MafiaRole.LUCKY, MafiaRole.SUICIDE]),
                ]
        elif total <= 8:
            # 7-8 players: STRICTLY 2 Mafia (Don + Mafia/Lawyer/Don Wife), 5-6 Peaceful/Neutrals
            # IMPORTANT: 3 Mafia in a 7-player game breaks the game on Night 1 (3 vs 3 -> instant win).
            mafia_support = random.choice([MafiaRole.MAFIA, MafiaRole.LAWYER, MafiaRole.DON_WIFE])
            if total == 7:
                # 7 players: 2 Mafia, 1 Sheriff, 1 Sergeant, 1 Doctor, 1 Mistress/Bodyguard, 1 Civilian/Hobo
                assigned_roles = [
                    MafiaRole.DON,
                    mafia_support,
                    MafiaRole.SHERIFF,
                    MafiaRole.SERGEANT,
                    MafiaRole.DOCTOR,
                    random.choice([MafiaRole.MISTRESS, MafiaRole.BODYGUARD]),
                    random.choice([MafiaRole.CIVILIAN, MafiaRole.HOBO, MafiaRole.LUCKY]),
                ]
            else:
                # 8 players: 2 Mafia, 1 Sheriff, 1 Sergeant, 1 Doctor, 1 Bodyguard, 1 Mistress/Hobo, 1 Neutral (Maniac/Suicide)
                assigned_roles = [
                    MafiaRole.DON,
                    mafia_support,
                    MafiaRole.SHERIFF,
                    MafiaRole.SERGEANT,
                    MafiaRole.DOCTOR,
                    MafiaRole.BODYGUARD,
                    random.choice([MafiaRole.MISTRESS, MafiaRole.HOBO, MafiaRole.CIVILIAN]),
                    random.choice([MafiaRole.SUICIDE, MafiaRole.MANIAC, MafiaRole.BARTENDER, MafiaRole.KAMIKAZE]),
                ]
        elif total <= 11:
            # 9-11 players: 3 Mafia (Don, Mafia, Lawyer/Don Wife), Sheriff, Sergeant, Doctor, Bodyguard, Hobo/Paparazzi, Neutrals, Civilians
            assigned_roles = [
                MafiaRole.DON,
                MafiaRole.MAFIA,
                random.choice([MafiaRole.LAWYER, MafiaRole.DON_WIFE, MafiaRole.MAFIA]),
                MafiaRole.SHERIFF,
                MafiaRole.SERGEANT,
                MafiaRole.DOCTOR,
                MafiaRole.BODYGUARD,
                random.choice([MafiaRole.HOBO, MafiaRole.PAPARAZZI]),
            ]
            extra_neutrals = [MafiaRole.MANIAC, MafiaRole.TERRORIST, MafiaRole.SUICIDE, MafiaRole.BARTENDER]
            random.shuffle(extra_neutrals)
            extra_peace = [MafiaRole.PRESIDENT, MafiaRole.LUCKY, MafiaRole.MISTRESS, MafiaRole.KAMIKAZE, MafiaRole.SPY]
            random.shuffle(extra_peace)
            while len(assigned_roles) < total:
                if len(assigned_roles) % 2 == 0 and extra_neutrals:
                    assigned_roles.append(extra_neutrals.pop())
                elif extra_peace:
                    assigned_roles.append(extra_peace.pop())
                else:
                    assigned_roles.append(MafiaRole.CIVILIAN)
        else:
            # 12+ players: Don, 2-3 Mafia, Lawyer, Don Wife, Sheriff, Sergeant, Doctor, Bodyguard, Hobo, Mistress, Paparazzi, President, Professor, Kamikaze, etc.
            assigned_roles = [
                MafiaRole.DON,
                MafiaRole.MAFIA,
                MafiaRole.MAFIA,
                MafiaRole.LAWYER,
                MafiaRole.DON_WIFE,
                MafiaRole.SHERIFF,
                MafiaRole.SERGEANT,
                MafiaRole.DOCTOR,
                MafiaRole.BODYGUARD,
                MafiaRole.HOBO,
                MafiaRole.MISTRESS,
                MafiaRole.PRESIDENT,
            ]
            flavour_pool = [
                MafiaRole.MANIAC, MafiaRole.TERRORIST, MafiaRole.SUICIDE, MafiaRole.BARTENDER,
                MafiaRole.JOURNALIST, MafiaRole.PAPARAZZI, MafiaRole.KAMIKAZE, MafiaRole.SPY,
                MafiaRole.PROFESSOR, MafiaRole.FAN, MafiaRole.LUCKY, MafiaRole.CIVILIAN
            ]
            random.shuffle(flavour_pool)
            while len(assigned_roles) < total:
                if flavour_pool:
                    assigned_roles.append(flavour_pool.pop())
                else:
                    assigned_roles.append(MafiaRole.CIVILIAN)

        # Assign randomly to player IDs
        for i, pid in enumerate(player_ids):
            self.roles[pid] = assigned_roles[i]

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
        """Check if living active roles have submitted their night actions."""
        # 1. Living Mafia / Don
        alive_mafia = [pid for pid, r in self.roles.items() if r in (MafiaRole.MAFIA, MafiaRole.DON) and self.alive[pid]]
        for m in alive_mafia:
            if m not in self.mafia_votes:
                return False

        # 2. Living Doctor
        alive_doctor = [pid for pid, r in self.roles.items() if r == MafiaRole.DOCTOR and self.alive[pid]]
        if alive_doctor and not self.doctor_target:
            return False

        # 3. Living Sheriff
        alive_sheriff = [pid for pid, r in self.roles.items() if r == MafiaRole.SHERIFF and self.alive[pid]]
        if alive_sheriff and not self.sheriff_action:
            return False

        # 4. Living Maniac
        alive_maniac = [pid for pid, r in self.roles.items() if r == MafiaRole.MANIAC and self.alive[pid]]
        if alive_maniac and not self.maniac_target:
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

    def _check_don_succession(self) -> Optional[str]:
        """If Mafia Don is dead, next surviving Mafia member inherits Don."""
        alive_don = next((pid for pid, r in self.roles.items() if r == MafiaRole.DON and self.alive.get(pid)), None)
        if alive_don:
            return None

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

    def _check_sheriff_succession(self) -> Optional[str]:
        """If Komissar dies, Sergeant becomes the new Komissar."""
        alive_sheriff = next((pid for pid, r in self.roles.items() if r == MafiaRole.SHERIFF and self.alive.get(pid)), None)
        if alive_sheriff:
            return None

        alive_sergeant = next((pid for pid, r in self.roles.items() if r == MafiaRole.SERGEANT and self.alive.get(pid)), None)
        if alive_sergeant:
            self.roles[alive_sergeant] = MafiaRole.SHERIFF
            sergeant_name = self.players[alive_sergeant].nickname if alive_sergeant in self.players else "Sergeant"
            self.living_messages.append({
                "sender_name": "Game System",
                "text": f"⭐ Sergeant {sergeant_name} has taken over as the new Komissar!",
                "is_ghost": False,
                "timestamp": time.time(),
            })
            return alive_sergeant
        return None

    def _check_doctor_succession(self) -> Optional[str]:
        """If Doctor dies, Intern becomes the new Doctor."""
        alive_doctor = next((pid for pid, r in self.roles.items() if r == MafiaRole.DOCTOR and self.alive.get(pid)), None)
        if alive_doctor:
            return None

        alive_intern = next((pid for pid, r in self.roles.items() if r == MafiaRole.INTERN and self.alive.get(pid)), None)
        if alive_intern:
            self.roles[alive_intern] = MafiaRole.DOCTOR
            intern_name = self.players[alive_intern].nickname if alive_intern in self.players else "Intern"
            self.living_messages.append({
                "sender_name": "Game System",
                "text": f"🩺 Intern {intern_name} has stepped up as the new Doctor!",
                "is_ghost": False,
                "timestamp": time.time(),
            })
            return alive_intern
        return None

    def _check_fan_transformation(self):
        """If a Fan's idol dies, Fan becomes neutral rogue killer!"""
        for fan_id, idol_id in list(self.fan_idols.items()):
            if fan_id not in self.fan_turned_neutral and self.alive.get(fan_id):
                if not self.alive.get(idol_id, True):
                    self.fan_turned_neutral.add(fan_id)
                    fan_name = self.players[fan_id].nickname if fan_id in self.players else "Fan"
                    self.living_messages.append({
                        "sender_name": "Game System",
                        "text": f"💔 {fan_name}'s idol has perished! The Fan is now an unpredictable rogue seeking vengeance!",
                        "is_ghost": False,
                        "timestamp": time.time(),
                    })

    def _start_night(self):
        # Step 2: Night Phase (20s) with randomized early skip delay (12-19s)
        self.phase = MafiaPhase.NIGHT
        self.night_started_at = time.time()
        self.night_min_duration = random.uniform(12.0, 19.0)
        self.phase_ends_at = time.time() + 20.0
        
        # Verify successions before night actions begin
        self._check_don_succession()
        self._check_sheriff_succession()
        self._check_doctor_succession()
        self._check_fan_transformation()

        # Reset per-night action states
        self.mafia_votes.clear()
        self.doctor_target = None
        self.sheriff_action = None
        self.don_target = None
        self.mistress_target = None
        self.hobo_target = None
        self.bodyguard_target = None
        self.paparazzi_target = None
        self.lawyer_target = None
        self.lawyer_alibi_player = None
        self.don_wife_action = None
        self.maniac_target = None
        self.terrorist_action = None
        self.bartender_target = None
        self.journalist_target = None
        self.professor_target = None
        self.fan_kill_target = None
        self.silenced_players.clear()

    def _start_day_discussion(self):
        # Step 5: Day Debates / Discussion (20s)
        self.phase = MafiaPhase.DAY_DISCUSSION
        self.phase_ends_at = time.time() + 20.0

    def _resolve_night(self):
        """Comprehensive resolution of all nocturnal actions and role interactions."""
        # Track visitors per target for Hobo & Journalist
        # target_id -> list of (visitor_id, role)
        visitors_by_target: Dict[str, List[tuple[str, MafiaRole]]] = {}
        def record_visit(visitor_id: str, target_id: Optional[str]):
            if target_id and visitor_id in self.roles:
                visitors_by_target.setdefault(target_id, []).append((visitor_id, self.roles[visitor_id]))

        # --- STEP 1: SILENCING & BLOCKING (Don's Wife & Mistress) ---
        blocked_players: Set[str] = set()

        # A. Don's Wife unstoppable kidnapping/silence (1x per game)
        if self.don_wife_action and self.don_wife_action.get("type") == "silence":
            dw_target = self.don_wife_action.get("target_id")
            if dw_target and self.alive.get(dw_target):
                blocked_players.add(dw_target)
                self.silenced_players.add(dw_target)
                self.don_wife_silence_used = True
                record_visit("don_wife", dw_target)

        # B. Mistress (Любовница)
        mistress_actor = next((pid for pid, r in self.roles.items() if r == MafiaRole.MISTRESS and self.alive.get(pid)), None)
        effective_mistress_target = None
        if mistress_actor and self.mistress_target and mistress_actor not in blocked_players:
            effective_mistress_target = self.mistress_target
            record_visit(mistress_actor, effective_mistress_target)
            self.last_mistress_target = effective_mistress_target
            
            # Feature: If Doctor also visits Mistress target, Doctor nullifies the drug!
            if self.doctor_target == effective_mistress_target:
                effective_mistress_target = None # Cancelled by Doctor
            else:
                blocked_players.add(effective_mistress_target)
                self.silenced_players.add(effective_mistress_target)

        # --- STEP 2: PROTECTIONS SETUP (Doctor, Bodyguard, Lawyer) ---
        effective_doctor_target = None
        doctor_actor = next((pid for pid, r in self.roles.items() if r == MafiaRole.DOCTOR and self.alive.get(pid)), None)
        if doctor_actor and self.doctor_target and doctor_actor not in blocked_players:
            effective_doctor_target = self.doctor_target
            self.last_doctor_target = effective_doctor_target
            record_visit(doctor_actor, effective_doctor_target)

        effective_bodyguard_target = None
        bodyguard_actor = next((pid for pid, r in self.roles.items() if r == MafiaRole.BODYGUARD and self.alive.get(pid)), None)
        if bodyguard_actor and self.bodyguard_target and bodyguard_actor not in blocked_players:
            effective_bodyguard_target = self.bodyguard_target
            record_visit(bodyguard_actor, effective_bodyguard_target)

        # Lawyer (Адвокат): protects ally from check + grants day alibi
        lawyer_actor = next((pid for pid, r in self.roles.items() if r == MafiaRole.LAWYER and self.alive.get(pid)), None)
        lawyer_fake_doc_player = None
        if lawyer_actor and self.lawyer_target and lawyer_actor not in blocked_players:
            lawyer_fake_doc_player = self.lawyer_target
            self.lawyer_alibi_player = self.lawyer_target
            self.last_lawyer_target = self.lawyer_target
            record_visit(lawyer_actor, self.lawyer_target)

        # --- STEP 3: INVESTIGATIONS & CHECKS ---
        # A. Sheriff (Комиссар) Check
        sheriff_actor = next((pid for pid, r in self.roles.items() if r == MafiaRole.SHERIFF and self.alive.get(pid)), None)
        if sheriff_actor and self.sheriff_action and sheriff_actor not in blocked_players:
            sh_target = self.sheriff_action.get("target_id")
            if sh_target:
                record_visit(sheriff_actor, sh_target)
                if self.sheriff_action.get("type") == "check":
                    target_role = self.roles.get(sh_target)
                    # Check fake documents from Lawyer
                    if sh_target == lawyer_fake_doc_player:
                        alignment = "RED (PEACEFUL / INNOCENT)"
                    elif target_role in MAFIA_FACTION:
                        alignment = "BLACK (MAFIA)"
                    else:
                        alignment = "RED (PEACEFUL / INNOCENT)"
                    
                    self.sheriff_results.setdefault(sheriff_actor, {})[sh_target] = alignment
                    self.sheriff_action["result"] = alignment
                    
                    # Copy check to Sergeant!
                    sergeant_actor = next((pid for pid, r in self.roles.items() if r == MafiaRole.SERGEANT and self.alive.get(pid)), None)
                    if sergeant_actor:
                        self.sheriff_results.setdefault(sergeant_actor, {})[sh_target] = alignment

        # B. Don search for Sheriff
        don_actor = next((pid for pid, r in self.roles.items() if r == MafiaRole.DON and self.alive.get(pid)), None)
        if don_actor and self.don_target and don_actor not in blocked_players:
            record_visit(don_actor, self.don_target)
            target_role = self.roles.get(self.don_target)
            is_sheriff = "SHERIFF" if target_role == MafiaRole.SHERIFF else "NOT_SHERIFF"
            self.don_results.setdefault(don_actor, {})[self.don_target] = is_sheriff

        # C. Don's Wife role check
        don_wife_actor = next((pid for pid, r in self.roles.items() if r == MafiaRole.DON_WIFE and self.alive.get(pid)), None)
        if don_wife_actor and self.don_wife_action and don_wife_actor not in blocked_players:
            if self.don_wife_action.get("type") == "check":
                dw_target = self.don_wife_action.get("target_id")
                guessed_role = self.don_wife_action.get("guessed_role")
                if dw_target:
                    record_visit(don_wife_actor, dw_target)
                    actual_role = self.roles.get(dw_target)
                    res = "CORRECT" if guessed_role == actual_role else f"ROLE: {ROLE_TITLES_RU.get(actual_role, 'Unknown')}"
                    self.don_wife_results.setdefault(don_wife_actor, {})[dw_target] = res

        # D. Professor (Профессор)
        prof_actor = next((pid for pid, r in self.roles.items() if r == MafiaRole.PROFESSOR and self.alive.get(pid)), None)
        if prof_actor and self.professor_target and prof_actor not in blocked_players:
            record_visit(prof_actor, self.professor_target)
            if self.roles.get(self.professor_target) == MafiaRole.CIVILIAN:
                self.roles[self.professor_target] = MafiaRole.STUDENT
                self.student_progress[self.professor_target] = {"nights": 1, "track": random.choice(["sergeant", "intern"])}
            elif self.roles.get(self.professor_target) == MafiaRole.STUDENT:
                prog = self.student_progress.setdefault(self.professor_target, {"nights": 1, "track": "sergeant"})
                prog["nights"] += 1
                if prog["nights"] >= 3:
                    # Graduate student
                    if prog["track"] == "intern":
                        self.roles[self.professor_target] = MafiaRole.INTERN
                    else:
                        self.roles[self.professor_target] = MafiaRole.SERGEANT

        # --- STEP 4: LETHAL ATTACKS TALLY ---
        # 1. Mafia / Don victim
        mafia_target = None
        alive_don = next((pid for pid, r in self.roles.items() if r == MafiaRole.DON and self.alive.get(pid)), None)
        if alive_don and alive_don not in blocked_players and self.mafia_votes.get(alive_don) and self.mafia_votes.get(alive_don) != "skip":
            mafia_target = self.mafia_votes[alive_don]
        else:
            target_counts: Dict[str, int] = {}
            for voter_id, target_id in self.mafia_votes.items():
                if self.alive.get(voter_id) and voter_id not in blocked_players and target_id != "skip":
                    target_counts[target_id] = target_counts.get(target_id, 0) + 1
            if target_counts:
                sorted_targets = sorted(target_counts.items(), key=lambda x: x[1], reverse=True)
                mafia_target = sorted_targets[0][0]

        if mafia_target:
            killer_id = alive_don if alive_don else "mafia"
            record_visit(killer_id, mafia_target)

        # 2. Maniac (Маньяк) victim
        maniac_actor = next((pid for pid, r in self.roles.items() if r == MafiaRole.MANIAC and self.alive.get(pid)), None)
        effective_maniac_target = None
        if maniac_actor and self.maniac_target and maniac_actor not in blocked_players:
            effective_maniac_target = self.maniac_target
            self.last_maniac_target = effective_maniac_target
            record_visit(maniac_actor, effective_maniac_target)

        # 3. Sheriff (Комиссар) lethal shot
        sheriff_kill_target = None
        if sheriff_actor and self.sheriff_action and sheriff_actor not in blocked_players:
            if self.sheriff_action.get("type") == "kill":
                sheriff_kill_target = self.sheriff_action.get("target_id")

        # 4. Terrorist (Террорист)
        terrorist_actor = next((pid for pid, r in self.roles.items() if r == MafiaRole.TERRORIST and self.alive.get(pid)), None)
        detonated_victims: Set[str] = set()
        if terrorist_actor and self.terrorist_action and terrorist_actor not in blocked_players:
            act_type = self.terrorist_action.get("type")
            t_target = self.terrorist_action.get("target_id")
            if act_type == "plant" and t_target:
                self.terrorist_bombs.add(t_target)
            elif act_type == "detonate":
                detonated_victims = set(self.terrorist_bombs)
                self.terrorist_bombs.clear()

        # 5. Rogue Fan
        effective_fan_kill = None
        for fan_id in self.fan_turned_neutral:
            if self.alive.get(fan_id) and self.fan_kill_target and fan_id not in blocked_players:
                effective_fan_kill = self.fan_kill_target
                record_visit(fan_id, effective_fan_kill)

        # --- STEP 5: RESOLVE DAMAGE, RETALIATION & PROTECTIONS ---
        attacks_on_player: Dict[str, List[str]] = {} # victim_id -> list of attacker_roles
        if mafia_target:
            attacks_on_player.setdefault(mafia_target, []).append("mafia")
        if effective_maniac_target:
            attacks_on_player.setdefault(effective_maniac_target, []).append("maniac")
        if sheriff_kill_target:
            attacks_on_player.setdefault(sheriff_kill_target, []).append("sheriff")
        if effective_fan_kill:
            attacks_on_player.setdefault(effective_fan_kill, []).append("fan")
        for tv in detonated_victims:
            attacks_on_player.setdefault(tv, []).append("terrorist")

        fatalities = set()
        victim_killer_map: Dict[str, str] = {}
        bodyguard_absorbed = False

        for victim_id, attackers in attacks_on_player.items():
            if not self.alive.get(victim_id):
                continue
            
            # Check Doctor Shield
            if victim_id == effective_doctor_target:
                continue # Saved by Doctor!

            # Check Bodyguard Shield
            if victim_id == effective_bodyguard_target and bodyguard_actor and self.alive.get(bodyguard_actor):
                # Bodyguard takes the bullet in place of the victim!
                fatalities.add(bodyguard_actor)
                victim_killer_map[bodyguard_actor] = "bodyguard_sacrifice"
                bodyguard_absorbed = True
                continue

            # Check Lucky Guy (Счастливчик): 50% survival chance
            if self.roles.get(victim_id) == MafiaRole.LUCKY:
                if random.random() < 0.5:
                    continue # Lucky guy survived!

            # Target is slain
            fatalities.add(victim_id)
            if "mafia" in attackers:
                victim_killer_map[victim_id] = "don" if alive_don else "mafia"
            elif "sheriff" in attackers:
                victim_killer_map[victim_id] = "sheriff"
            elif "maniac" in attackers:
                victim_killer_map[victim_id] = "maniac"
            elif "terrorist" in attackers:
                victim_killer_map[victim_id] = "terrorist"
            elif "fan" in attackers:
                victim_killer_map[victim_id] = "fan"
            else:
                victim_killer_map[victim_id] = "unknown"

            # Check Kamikaze (Смертник): If attacked at night, kills attacker in revenge!
            if self.roles.get(victim_id) == MafiaRole.KAMIKAZE:
                if "mafia" in attackers and alive_don and self.alive.get(alive_don):
                    fatalities.add(alive_don)
                    victim_killer_map[alive_don] = "kamikaze"
                if "maniac" in attackers and maniac_actor and self.alive.get(maniac_actor):
                    fatalities.add(maniac_actor)
                    victim_killer_map[maniac_actor] = "kamikaze"

        # Update alive status
        for dead_id in fatalities:
            self.alive[dead_id] = False

        # If Terrorist detonated, check Terrorist win condition
        if detonated_victims:
            detonated_deaths = fatalities.intersection(detonated_victims)
            self.terrorist_kills_total += len(detonated_deaths)
            if self.terrorist_kills_total >= 3:
                self.winner = "terrorist"

        # --- STEP 6: HOBO, PAPARAZZI & JOURNALIST INTEL ---
        # A. Paparazzi (Папарации)
        paparazzi_actor = next((pid for pid, r in self.roles.items() if r == MafiaRole.PAPARAZZI and self.alive.get(pid)), None)
        if paparazzi_actor and self.paparazzi_target and paparazzi_actor not in blocked_players:
            self.last_paparazzi_target = self.paparazzi_target
            # Did target commit murder tonight? (Exclude Terrorist bombs)
            did_kill = False
            if self.paparazzi_target == alive_don and mafia_target in fatalities:
                did_kill = True
            elif self.paparazzi_target == maniac_actor and effective_maniac_target in fatalities:
                did_kill = True
            elif self.paparazzi_target == sheriff_actor and sheriff_kill_target in fatalities:
                did_kill = True
            
            res_str = "YES (COMMITTED MURDER)" if did_kill else "NO (DID NOT COMMIT MURDER)"
            round_key = str(self.round_number)
            self.paparazzi_results.setdefault(paparazzi_actor, {})[round_key] = res_str

        # B. Hobo (Бомж)
        hobo_actor = next((pid for pid, r in self.roles.items() if r == MafiaRole.HOBO and self.alive.get(pid)), None)
        if hobo_actor and self.hobo_target and hobo_actor not in blocked_players:
            self.last_hobo_target = self.hobo_target
            # Hobo sees visitors/killers to that target (Terrorist is invisible to Hobo)
            visitors = visitors_by_target.get(self.hobo_target, [])
            visible_names = [
                self.players[vid].nickname for vid, r in visitors
                if vid != hobo_actor and r != MafiaRole.TERRORIST and vid in self.players
            ]
            if visible_names:
                hobo_res = f"Saw visitors: {', '.join(visible_names)}"
            else:
                hobo_res = "Nobody visited this house tonight."
            round_key = str(self.round_number)
            self.hobo_results.setdefault(hobo_actor, {})[round_key] = hobo_res

        # C. Journalist (Журналист)
        journalist_actor = next((pid for pid, r in self.roles.items() if r == MafiaRole.JOURNALIST and self.alive.get(pid)), None)
        if journalist_actor and self.journalist_target and journalist_actor not in blocked_players:
            target_name = self.players[self.journalist_target].nickname if self.journalist_target in self.players else "Target"
            visited_roles = [
                ROLE_TITLES_RU.get(r, r.value) for vid, r in visitors_by_target.get(self.journalist_target, [])
                if vid != journalist_actor
            ]
            if visited_roles:
                roles_str = ", ".join(visited_roles)
                report = f"📰 Journalist Scoop: {target_name} was visited tonight by: {roles_str}!"
            else:
                report = f"📰 Journalist Scoop: {target_name} had no visitors tonight."
            self.living_messages.append({
                "sender_name": "Newspaper (Journalist)",
                "text": report,
                "is_ghost": False,
                "timestamp": time.time(),
            })

        # --- STEP 7: BARTENDER INTOXICATION (Бармен) ---
        bartender_actor = next((pid for pid, r in self.roles.items() if r == MafiaRole.BARTENDER and self.alive.get(pid)), None)
        if bartender_actor and self.bartender_target and bartender_actor not in blocked_players:
            # Feature: Does not work on Hobo!
            if self.roles.get(self.bartender_target) != MafiaRole.HOBO:
                self.intoxicated_player = self.bartender_target

        # --- STEP 8: SUCCESSION CHECKS ---
        self._check_don_succession()
        self._check_sheriff_succession()
        self._check_doctor_succession()
        self._check_fan_transformation()

        # --- STEP 9: ANNOUNCEMENTS ---
        if fatalities:
            self.night_casualties = list(fatalities)
            self.current_night_casualty_index = 0
            self.night_casualty = self.night_casualties[0]
            
            detail_lines = []
            for vid in self.night_casualties:
                if vid in self.players:
                    v_name = self.players[vid].nickname
                    v_role = self.roles.get(vid)
                    v_role_ru = ROLE_TITLES_RU.get(v_role, v_role.value if v_role else "Житель").capitalize()
                    killer = victim_killer_map.get(vid, "mafia")

                    if killer == "don":
                        detail_lines.append(f"Дон убил игрока {v_name} ({v_role_ru})")
                    elif killer == "mafia":
                        detail_lines.append(f"Мафия убила игрока {v_name} ({v_role_ru})")
                    elif killer == "sheriff":
                        detail_lines.append(f"Комиссар застрелил игрока {v_name} ({v_role_ru})")
                    elif killer == "maniac":
                        detail_lines.append(f"Маньяк убил игрока {v_name} ({v_role_ru})")
                    elif killer == "terrorist":
                        detail_lines.append(f"Террорист подорвал игрока {v_name} ({v_role_ru})")
                    elif killer == "fan":
                        detail_lines.append(f"Фанат убил игрока {v_name} ({v_role_ru})")
                    elif killer == "kamikaze":
                        detail_lines.append(f"Смертник в отместку убил игрока {v_name} ({v_role_ru})")
                    elif killer == "bodyguard_sacrifice":
                        detail_lines.append(f"Телохранитель {v_name} ({v_role_ru}) погиб, защищая союзника")
                    else:
                        detail_lines.append(f"Неизвестный убил игрока {v_name} ({v_role_ru})")

            if len(detail_lines) == 1:
                self.last_announcement = f"🌙 Этой ночью {detail_lines[0]}."
            else:
                self.last_announcement = "🌙 Ночной отчет о происшествиях:\n" + "\n".join(f"• {line}" for line in detail_lines)
        else:
            self.night_casualties = []
            self.current_night_casualty_index = 0
            self.night_casualty = None
            if effective_doctor_target and effective_doctor_target in attacks_on_player:
                self.last_announcement = "☀️ Ночь была опасной, но Доктор успешно спас жителя от нападения!"
            else:
                self.last_announcement = "☀️ Ночь прошла спокойно, происшествий и жертв нет."

        # Step 3: Morning announcement (15s)
        self.phase = MafiaPhase.DAY_ANNOUNCEMENT
        self.phase_ends_at = time.time() + 15.0

        self._check_win_condition()

    def _resolve_day_voting(self):
        """Tally nominations with Bartender scrambling, President double votes, and silenced checks."""
        vote_counts: Dict[str, int] = {}
        living_targets = [pid for pid, is_a in self.alive.items() if is_a]

        for voter_id, target_id in self.day_votes.items():
            if not self.alive.get(voter_id) or voter_id in self.silenced_players or target_id == "skip":
                continue

            actual_target = target_id
            # Bartender intoxication scrambling:
            if voter_id == self.intoxicated_player and len(living_targets) > 1:
                other_targets = [t for t in living_targets if t != voter_id]
                if other_targets:
                    actual_target = random.choice(other_targets)

            # President double vote:
            weight = 2 if self.roles.get(voter_id) == MafiaRole.PRESIDENT else 1
            vote_counts[actual_target] = vote_counts.get(actual_target, 0) + weight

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
        """Final execution verdict, alibis, Suicide/Kamikaze triggers, tie-breakers."""
        vote_counts: Dict[str, int] = {}
        living_targets = [pid for pid, is_a in self.alive.items() if is_a]

        for voter_id, target_id in self.day_votes.items():
            if not self.alive.get(voter_id) or voter_id in self.silenced_players or target_id == "skip":
                continue

            actual_target = target_id
            if voter_id == self.intoxicated_player and len(living_targets) > 1:
                other_targets = [t for t in living_targets if t != voter_id]
                if other_targets:
                    actual_target = random.choice(other_targets)

            weight = 2 if self.roles.get(voter_id) == MafiaRole.PRESIDENT else 1
            vote_counts[actual_target] = vote_counts.get(actual_target, 0) + weight

        eliminated_id = None
        if vote_counts:
            sorted_votes = sorted(vote_counts.items(), key=lambda x: x[1], reverse=True)
            top_target, count = sorted_votes[0]
            is_tie = len(sorted_votes) > 1 and sorted_votes[1][1] == count
            if not is_tie:
                eliminated_id = top_target

        if eliminated_id:
            # Check 1: President immunity to lynching
            if self.roles.get(eliminated_id) == MafiaRole.PRESIDENT:
                self.day_casualty = None
                self.last_announcement = f"Городской суд проголосовал против {self.players[eliminated_id].nickname}, но Президент обладает неприкосновенностью и не может быть казнен!"
                if not self._check_win_condition():
                    self.round_number += 1
                    self._check_afk_penalties()
                    self._start_night()
                return

            # Check 2: Lawyer Alibi
            if eliminated_id == self.lawyer_alibi_player:
                self.day_casualty = None
                self.last_announcement = f"Суд проголосовал против {self.players[eliminated_id].nickname}, но Адвокат предоставил железное алиби! Казнь отменена."
                if not self._check_win_condition():
                    self.round_number += 1
                    self._check_afk_penalties()
                    self._start_night()
                return

            # Execute player
            self.alive[eliminated_id] = False
            self.day_casualty = eliminated_id
            self.last_words_author = eliminated_id
            self.last_words_text = None
            self.last_words_revealed = False

            elim_name = self.players[eliminated_id].nickname
            role = self.roles[eliminated_id]
            role_ru = ROLE_TITLES_RU.get(role, role.value)
            self.last_announcement = f"⚖️ По решению суда казнен игрок {elim_name} ({role_ru.capitalize()})."

            # Check Suicide (Самоубийца / Jester): Wins immediately if executed!
            if role == MafiaRole.SUICIDE:
                self.winner = "suicide"
                self.is_finished = True
                self.phase = MafiaPhase.GAME_OVER
                self.phase_ends_at = time.time() + 20.0
                self._record_game_stats()
                return

            # Check Kamikaze (Смертник): Takes down selected victim with him!
            if role == MafiaRole.KAMIKAZE and self.kamikaze_revenge_target:
                rev_id = self.kamikaze_revenge_target
                if rev_id in self.players and self.alive.get(rev_id):
                    self.alive[rev_id] = False
                    rev_name = self.players[rev_id].nickname
                    self.last_announcement += f" As his dying breath, Kamikaze took down {rev_name} with him!"

            # Check successions
            self._check_don_succession()
            self._check_sheriff_succession()
            self._check_doctor_succession()
            self._check_fan_transformation()

            # Seamless continuation: executed player can write last words without freezing living players!
            if not self._check_win_condition():
                self.round_number += 1
                self._check_afk_penalties()
                self._start_night()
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
        self._check_sheriff_succession()
        self._check_doctor_succession()

    def _check_win_condition(self) -> bool:
        if self.winner:
            return True

        alive_mafia = [pid for pid, r in self.roles.items() if r in MAFIA_FACTION and self.alive[pid]]
        alive_civs = [pid for pid, r in self.roles.items() if r in PEACEFUL_FACTION and self.alive[pid]]
        alive_maniac = [pid for pid, r in self.roles.items() if r == MafiaRole.MANIAC and self.alive[pid]]
        alive_terrorist = [pid for pid, r in self.roles.items() if r == MafiaRole.TERRORIST and self.alive[pid]]

        # Maniac Solo Win
        if len(alive_maniac) == 1 and len(alive_mafia) == 0 and len(alive_civs) <= 1:
            self.winner = "maniac"
            self.is_finished = True
            self.phase = MafiaPhase.GAME_OVER
            self.phase_ends_at = time.time() + 20.0
            self._record_game_stats()
            return True

        # Peaceful Citizens Win
        if len(alive_mafia) == 0 and len(alive_maniac) == 0 and len(alive_terrorist) == 0:
            self.winner = "civilians"
            self.is_finished = True
            self.phase = MafiaPhase.GAME_OVER
            self.phase_ends_at = time.time() + 20.0
            self._record_game_stats()
            return True

        # Mafia Syndicate Win
        if len(alive_mafia) >= len(alive_civs) and len(alive_maniac) == 0:
            self.winner = "mafia"
            self.is_finished = True
            self.phase = MafiaPhase.GAME_OVER
            self.phase_ends_at = time.time() + 20.0
            self._record_game_stats()
            return True

        return False

    def _get_player_personal_outcome(self, pid: str) -> str:
        if not self.is_finished or not self.winner:
            return "ongoing"
        my_role = self.roles.get(pid)
        if self.winner == "suicide":
            return "won" if my_role == MafiaRole.SUICIDE else "lost"
        elif self.winner == "mafia":
            return "won" if my_role in MAFIA_FACTION else "lost"
        elif self.winner == "maniac":
            return "won" if my_role == MafiaRole.MANIAC else "lost"
        elif self.winner == "terrorist":
            return "won" if my_role == MafiaRole.TERRORIST else "lost"
        elif self.winner == "civilians":
            return "won" if my_role in PEACEFUL_FACTION else "lost"
        return "lost"

    def _record_game_stats(self):
        if getattr(self, "stats_recorded", False) or not self.winner:
            return
        self.stats_recorded = True
        try:
            from app.db import record_match_result
            room_code = getattr(self, "room_code", "MAFIA")
            started_at = getattr(self, "game_started_at", None) or (time.time() - 120.0)
            duration_sec = max(10, int(time.time() - started_at))
            day_num = getattr(self, "day_number", 1)
            total_count = len(self.players)

            for pid, player in self.players.items():
                if player and getattr(player, "user_id", None):
                    outcome = self._get_player_personal_outcome(pid)
                    is_win = (outcome == "won")
                    role_val = self.roles.get(pid)
                    role_str = role_val.value if hasattr(role_val, "value") else str(role_val or "")
                    survived = bool(self.alive.get(pid, False))

                    details = {
                        "day_reached": day_num,
                        "survived": survived,
                        "winner_team": self.winner,
                        "total_players": total_count,
                    }

                    record_match_result(
                        user_id=player.user_id,
                        won=is_win,
                        role=role_str,
                        room_code=room_code,
                        game_type="mafia",
                        winner_team=self.winner,
                        survived=survived,
                        total_players=total_count,
                        day_reached=day_num,
                        duration_seconds=duration_sec,
                        details=details
                    )
        except Exception as e:
            print(f"Notice: match stats recording: {e}")

    def handle_action(self, player_id: str, action: str, data: Dict[str, Any]) -> Dict[str, Any]:
        """Process player interactions."""
        self.player_acted_this_cycle.add(player_id)

        # 1. Handle Last Words (Non-blocking: any eliminated player can submit their final words anytime)
        if action == "submit_last_words":
            if not self.alive.get(player_id, True):
                text = str(data.get("text", "")).strip()[:250]
                if text:
                    self.last_words_authors_submitted.add(player_id)
                    author_name = self.players[player_id].nickname
                    self.living_messages.append({
                        "sender_id": player_id,
                        "sender_name": author_name,
                        "text": f"🕊️ ПОСЛЕДНЕЕ СЛОВО: {text}",
                        "timestamp": time.time(),
                        "is_last_words": True,
                    })
                    self.latest_last_words = {
                        "author_id": player_id,
                        "author": author_name,
                        "text": text,
                        "timestamp": time.time(),
                    }
                return {"status": "ok", "saved": True}
            return {"status": "error", "message": "Only eliminated players can submit last words"}

        # 2. Night Actions
        elif action == "night_action":
            if self.phase != MafiaPhase.NIGHT or not self.alive.get(player_id):
                return {"status": "error", "message": "Cannot act now"}

            role = self.roles.get(player_id)
            target_id = data.get("target_id")
            action_type = data.get("action_type") # specific to role

            # A. MAFIA / DON
            if role in (MafiaRole.MAFIA, MafiaRole.DON):
                self.mafia_votes[player_id] = target_id
                if role == MafiaRole.DON:
                    self.don_target = target_id
                return {"status": "ok", "action": "mafia_voted", "target_id": target_id}

            # B. LAWYER (Адвокат)
            elif role == MafiaRole.LAWYER:
                if target_id == self.last_lawyer_target:
                    return {"status": "error", "message": "Cannot protect the same player two nights in a row!"}
                self.lawyer_target = target_id
                return {"status": "ok", "action": "lawyer_protected", "target_id": target_id}

            # C. DON'S WIFE (Жена Дона)
            elif role == MafiaRole.DON_WIFE:
                if action_type == "silence":
                    if self.don_wife_silence_used:
                        return {"status": "error", "message": "You can only use your silence/kidnap once per game!"}
                    self.don_wife_action = {"type": "silence", "target_id": target_id}
                    return {"status": "ok", "action": "wife_silenced", "target_id": target_id}
                else:
                    guessed_role = data.get("guessed_role")
                    self.don_wife_action = {"type": "check", "target_id": target_id, "guessed_role": guessed_role}
                    return {"status": "ok", "action": "wife_checked", "target_id": target_id}

            # D. DOCTOR (Доктор)
            elif role == MafiaRole.DOCTOR:
                if target_id == player_id:
                    if self.doctor_self_heals_used >= 1:
                        return {"status": "error", "message": "You can only heal yourself once per game!"}
                    self.doctor_self_heals_used += 1

                if target_id == self.last_doctor_target:
                    return {"status": "error", "message": "Cannot heal the same player two nights in a row!"}

                self.doctor_target = target_id
                return {"status": "ok", "action": "doctor_healed", "target_id": target_id}

            # E. SHERIFF / KOMISSAR (Комиссар)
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
                    target_role = self.roles.get(target_id)
                    # Check fake documents from Lawyer
                    if target_id == self.lawyer_target:
                        alignment = "RED (PEACEFUL / INNOCENT)"
                    elif target_role in MAFIA_FACTION:
                        alignment = "BLACK (MAFIA)"
                    else:
                        alignment = "RED (PEACEFUL / INNOCENT)"

                    self.sheriff_results.setdefault(player_id, {})[target_id] = alignment
                    self.sheriff_action = {
                        "type": "check",
                        "target_id": target_id,
                        "target_name": target_name,
                        "result": alignment,
                    }
                    # Also share check with living Sergeant immediately
                    sergeant_actor = next((pid for pid, r in self.roles.items() if r == MafiaRole.SERGEANT and self.alive.get(pid)), None)
                    if sergeant_actor:
                        self.sheriff_results.setdefault(sergeant_actor, {})[target_id] = alignment
                    return {"status": "ok", "action": "investigated", "result": alignment, "target_id": target_id, "target_name": target_name}

            # F. MISTRESS (Любовница)
            elif role == MafiaRole.MISTRESS:
                if target_id == self.last_mistress_target:
                    return {"status": "error", "message": "Cannot visit the same player two nights in a row!"}
                self.mistress_target = target_id
                return {"status": "ok", "action": "mistress_visited", "target_id": target_id}

            # G. HOBO (Бомж)
            elif role == MafiaRole.HOBO:
                if target_id == self.last_hobo_target:
                    return {"status": "error", "message": "Cannot visit the same player two nights in a row!"}
                self.hobo_target = target_id
                return {"status": "ok", "action": "hobo_visited", "target_id": target_id}

            # H. BODYGUARD (Телохранитель)
            elif role == MafiaRole.BODYGUARD:
                self.bodyguard_target = target_id
                return {"status": "ok", "action": "bodyguard_guarded", "target_id": target_id}

            # I. PAPARAZZI (Папарации)
            elif role == MafiaRole.PAPARAZZI:
                if target_id == self.last_paparazzi_target:
                    return {"status": "error", "message": "Cannot follow the same player two nights in a row!"}
                self.paparazzi_target = target_id
                return {"status": "ok", "action": "paparazzi_followed", "target_id": target_id}

            # J. MANIAC (Маньяк)
            elif role == MafiaRole.MANIAC:
                if target_id == self.last_maniac_target:
                    return {"status": "error", "message": "Cannot attack the same player two nights in a row!"}
                self.maniac_target = target_id
                return {"status": "ok", "action": "maniac_attacked", "target_id": target_id}

            # K. TERRORIST (Террорист)
            elif role == MafiaRole.TERRORIST:
                if action_type == "detonate":
                    self.terrorist_action = {"type": "detonate"}
                    return {"status": "ok", "action": "terrorist_detonated"}
                else:
                    self.terrorist_action = {"type": "plant", "target_id": target_id}
                    if target_id:
                        self.terrorist_bombs.add(target_id)
                    return {"status": "ok", "action": "terrorist_planted", "target_id": target_id}

            # L. BARTENDER (Бармен)
            elif role == MafiaRole.BARTENDER:
                self.bartender_target = target_id
                return {"status": "ok", "action": "bartender_intoxicated", "target_id": target_id}

            # M. JOURNALIST (Журналист)
            elif role == MafiaRole.JOURNALIST:
                self.journalist_target = target_id
                return {"status": "ok", "action": "journalist_interviewed", "target_id": target_id}

            # N. PROFESSOR (Профессор)
            elif role == MafiaRole.PROFESSOR:
                self.professor_target = target_id
                return {"status": "ok", "action": "professor_lectured", "target_id": target_id}

            # O. FAN (Фанат)
            elif role == MafiaRole.FAN:
                if player_id not in self.fan_idols:
                    self.fan_idols[player_id] = target_id
                    return {"status": "ok", "action": "fan_chose_idol", "target_id": target_id}
                elif player_id in self.fan_turned_neutral:
                    self.fan_kill_target = target_id
                    return {"status": "ok", "action": "fan_attacked", "target_id": target_id}

        # 3. Day Vote
        elif action == "day_vote":
            if self.phase not in (MafiaPhase.DAY_VOTING, MafiaPhase.DAY_REVOTE) or not self.alive.get(player_id):
                return {"status": "error", "message": "Cannot vote now"}
            if player_id in self.silenced_players:
                return {"status": "error", "message": "You were silenced and cannot vote today!"}
            
            target_id = data.get("target_id")
            if target_id == player_id:
                return {"status": "error", "message": "Нельзя голосовать за самого себя!"}
            self.day_votes[player_id] = target_id
            return {"status": "ok", "action": "voted", "target_id": target_id}

        # 4. Kamikaze Revenge Target selection (if Kamikaze is executed)
        elif action == "kamikaze_revenge":
            if self.roles.get(player_id) == MafiaRole.KAMIKAZE:
                self.kamikaze_revenge_target = data.get("target_id")
                return {"status": "ok", "target_id": self.kamikaze_revenge_target}

        # 5. Chat & Radio messages
        elif action == "send_chat":
            is_alive = self.alive.get(player_id, False)
            text = str(data.get("message", "")).strip()[:150]
            channel = data.get("channel", "general") # "general", "mafia"
            if not text:
                return {"status": "ignored"}

            sender_name = self.players[player_id].nickname
            role = self.roles.get(player_id)

            if channel == "mafia" and (role in MAFIA_FACTION or role == MafiaRole.SPY):
                # Mask names for Spy
                display_sender = "Mafia Ally" if role == MafiaRole.SPY else sender_name
                msg = {
                    "sender_id": player_id,
                    "sender_name": display_sender,
                    "text": text,
                    "timestamp": time.time(),
                    "channel": "mafia",
                }
                self.mafia_messages.append(msg)
                return {"status": "ok", "message": msg}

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

    def _advance_phase(self) -> Dict[str, Any]:
        if self.phase == MafiaPhase.ROLE_REVEAL:
            self._start_night()

        elif self.phase == MafiaPhase.NIGHT:
            self._resolve_night()

        elif self.phase == MafiaPhase.DAY_ANNOUNCEMENT:
            self._start_day_discussion()

        elif self.phase == MafiaPhase.LAST_WORD_NIGHT:
            self._start_day_discussion()

        elif self.phase == MafiaPhase.DAY_DISCUSSION:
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

    def get_state_for_player(self, player_id: str) -> Dict[str, Any]:
        """Anti-Cheat state delivery customized for the player's role."""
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
            elif my_role in MAFIA_FACTION and self.roles.get(pid) in MAFIA_FACTION:
                info["role"] = self.roles.get(pid).value
            public_players.append(info)

        time_left = max(0, int(self.phase_ends_at - time.time()))

        # Win / Loss calculation
        personal_outcome = None
        if self.is_finished and self.winner:
            if not is_alive and self.winner != "suicide":
                personal_outcome = "lost_early"
            else:
                if self.winner == "suicide":
                    personal_outcome = "won" if my_role == MafiaRole.SUICIDE else "lost"
                elif self.winner == "mafia":
                    personal_outcome = "won" if my_role in MAFIA_FACTION else "lost"
                elif self.winner == "maniac":
                    personal_outcome = "won" if my_role == MafiaRole.MANIAC else "lost"
                elif self.winner == "terrorist":
                    personal_outcome = "won" if my_role == MafiaRole.TERRORIST else "lost"
                elif self.winner == "civilians":
                    personal_outcome = "won" if my_role in PEACEFUL_FACTION else "lost"

        current_defense_player_id = None
        if self.phase == MafiaPhase.DAY_DEFENSE and self.defense_candidates:
            if self.current_defense_index < len(self.defense_candidates):
                current_defense_player_id = self.defense_candidates[self.current_defense_index]

        is_current_casualty = (
            (self.phase == MafiaPhase.LAST_WORD_NIGHT and player_id == self.night_casualty) or
            (self.phase == MafiaPhase.LAST_WORD_DAY and player_id == self.day_casualty)
        )

        state: Dict[str, Any] = {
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
            "is_silenced": player_id in self.silenced_players,
        }

        if not is_alive and player_id not in self.last_words_authors_submitted:
            state["can_submit_last_words"] = True

        if self.latest_last_words and (time.time() - self.latest_last_words.get("timestamp", 0) < 5.0):
            state["latest_last_words"] = self.latest_last_words

        if is_current_casualty:
            state["my_last_words"] = self.last_words_text

        # Role-specific state provisions
        if my_role in MAFIA_FACTION:
            alive_don = next((pid for pid, r in self.roles.items() if r == MafiaRole.DON and self.alive.get(pid)), None)
            state["don_player_id"] = alive_don
            state["is_don_alive"] = bool(alive_don)
            state["don_victim_target"] = self.mafia_votes.get(alive_don) if alive_don else None
            state["don_nickname"] = self.players[alive_don].nickname if alive_don and alive_don in self.players else None
            if self.phase == MafiaPhase.NIGHT:
                state["mafia_votes"] = self.mafia_votes
            state["mafia_chat"] = self.mafia_messages[-20:]

        if my_role == MafiaRole.SPY:
            state["mafia_chat"] = self.mafia_messages[-20:]
            if self.phase == MafiaPhase.NIGHT:
                state["mafia_votes"] = self.mafia_votes

        if my_role == MafiaRole.DON:
            state["don_results"] = self.don_results.get(player_id, {})

        if my_role in (MafiaRole.SHERIFF, MafiaRole.SERGEANT):
            state["sheriff_results"] = self.sheriff_results.get(player_id, {})
            if my_role == MafiaRole.SHERIFF:
                state["sheriff_action"] = self.sheriff_action

        if my_role == MafiaRole.DOCTOR:
            state["doctor_self_heals_used"] = self.doctor_self_heals_used
            state["last_doctor_target"] = self.last_doctor_target

        if my_role == MafiaRole.HOBO:
            round_key = str(self.round_number)
            state["hobo_result"] = self.hobo_results.get(player_id, {}).get(round_key)
            state["last_hobo_target"] = self.last_hobo_target

        if my_role == MafiaRole.PAPARAZZI:
            round_key = str(self.round_number)
            state["paparazzi_result"] = self.paparazzi_results.get(player_id, {}).get(round_key)
            state["last_paparazzi_target"] = self.last_paparazzi_target

        if my_role == MafiaRole.MISTRESS:
            state["last_mistress_target"] = self.last_mistress_target

        if my_role == MafiaRole.MANIAC:
            state["last_maniac_target"] = self.last_maniac_target

        if my_role == MafiaRole.LAWYER:
            state["last_lawyer_target"] = self.last_lawyer_target

        if my_role == MafiaRole.DON_WIFE:
            state["don_wife_silence_used"] = self.don_wife_silence_used
            state["don_wife_results"] = self.don_wife_results.get(player_id, {})

        if my_role == MafiaRole.TERRORIST:
            state["terrorist_bombs_count"] = len(self.terrorist_bombs)
            state["terrorist_bombs"] = list(self.terrorist_bombs)

        if my_role == MafiaRole.FAN:
            state["fan_idol_id"] = self.fan_idols.get(player_id)
            state["fan_is_neutral"] = player_id in self.fan_turned_neutral

        if my_role == MafiaRole.STUDENT:
            state["student_progress"] = self.student_progress.get(player_id)

        if self.phase in (MafiaPhase.DAY_VOTING, MafiaPhase.DAY_REVOTE):
            state["day_votes"] = self.day_votes

        if is_alive:
            state["chat_messages"] = self.living_messages[-30:]
        else:
            state["chat_messages"] = self.graveyard_messages[-30:]

        return state
