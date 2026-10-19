import os
import re
import sqlite3
import time
from typing import Optional, List, Dict, Any, Tuple
from dotenv import load_dotenv

# Try importing psycopg2 for Neon PostgreSQL
try:
    import psycopg2
    import psycopg2.extras
    PSYCOPG2_AVAILABLE = True
except ImportError:
    PSYCOPG2_AVAILABLE = False

# Load .env from root or current directory
root_env_path = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), ".env")
if os.path.exists(root_env_path):
    load_dotenv(root_env_path)
load_dotenv()

_raw_db = (os.getenv("DATABASE_URL") or os.getenv("DB_PATH") or "party_game.db").strip()
IS_POSTGRES = _raw_db.startswith("postgres://") or _raw_db.startswith("postgresql://")

if IS_POSTGRES:
    DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "party_game.db")
elif _raw_db.startswith("sqlite:///"):
    _clean_db = _raw_db.replace("sqlite:///", "")
    DB_PATH = _clean_db if os.path.isabs(_clean_db) else os.path.join(os.path.dirname(os.path.abspath(__file__)), _clean_db)
else:
    DB_PATH = _raw_db if os.path.isabs(_raw_db) else os.path.join(os.path.dirname(os.path.abspath(__file__)), _raw_db)

USERNAME_REGEX = re.compile(r"^[a-zA-Z0-9_]{3,24}$")

class PostgresCursorWrapper:
    def __init__(self, cursor):
        self.cursor = cursor

    def execute(self, query, params=None):
        pg_query = query.replace("?", "%s")
        if "INSERT OR IGNORE INTO" in pg_query:
            pg_query = pg_query.replace("INSERT OR IGNORE INTO", "INSERT INTO") + " ON CONFLICT DO NOTHING"
        if params is not None:
            return self.cursor.execute(pg_query, params)
        return self.cursor.execute(pg_query)

    def executemany(self, query, seq_of_params):
        pg_query = query.replace("?", "%s")
        if "INSERT OR IGNORE INTO" in pg_query:
            pg_query = pg_query.replace("INSERT OR IGNORE INTO", "INSERT INTO") + " ON CONFLICT DO NOTHING"
        return self.cursor.executemany(pg_query, seq_of_params)

    def fetchone(self):
        row = self.cursor.fetchone()
        return dict(row) if row is not None else None

    def fetchall(self):
        rows = self.cursor.fetchall()
        return [dict(r) for r in rows]

    def __getattr__(self, name):
        return getattr(self.cursor, name)

class PostgresConnectionWrapper:
    def __init__(self, conn):
        self.conn = conn

    def cursor(self):
        return PostgresCursorWrapper(self.conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor))

    def commit(self):
        return self.conn.commit()

    def rollback(self):
        return self.conn.rollback()

    def close(self):
        return self.conn.close()

    def execute(self, query, params=None):
        cur = self.cursor()
        cur.execute(query, params)
        return cur

    def __getattr__(self, name):
        return getattr(self.conn, name)

_pg_active: Optional[bool] = None

def get_connection():
    global _pg_active
    if IS_POSTGRES and PSYCOPG2_AVAILABLE and _pg_active is not False:
        try:
            conn = psycopg2.connect(_raw_db, connect_timeout=3)
            _pg_active = True
            return PostgresConnectionWrapper(conn)
        except Exception as e:
            print(f"[DB Notice] PostgreSQL connection failed ({e}), falling back to SQLite.")
            _pg_active = False

    conn = sqlite3.connect(DB_PATH, timeout=30.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA busy_timeout=30000;")
    return conn

def init_db():
    conn = get_connection()
    cursor = conn.cursor()
    is_postgres = isinstance(conn, PostgresConnectionWrapper)

    if is_postgres:
        cursor.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id VARCHAR(64) PRIMARY KEY,
            username VARCHAR(64) UNIQUE NOT NULL,
            password_hash TEXT DEFAULT '',
            salt TEXT DEFAULT '',
            google_id VARCHAR(128) UNIQUE,
            email VARCHAR(255),
            university VARCHAR(255) DEFAULT '',
            faculty VARCHAR(255) DEFAULT '',
            course VARCHAR(64) DEFAULT '',
            bio TEXT DEFAULT '',
            avatar_color VARCHAR(32) DEFAULT '#6366f1',
            games_played INTEGER DEFAULT 0,
            games_won INTEGER DEFAULT 0,
            rating INTEGER DEFAULT 1000,
            role_stats TEXT DEFAULT '{}',
            created_at DOUBLE PRECISION,
            updated_at DOUBLE PRECISION
        );
        CREATE TABLE IF NOT EXISTS friends (
            id SERIAL PRIMARY KEY,
            user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            friend_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            status VARCHAR(32) NOT NULL DEFAULT 'accepted',
            created_at DOUBLE PRECISION,
            UNIQUE(user_id, friend_id)
        );
        CREATE TABLE IF NOT EXISTS room_invitations (
            id SERIAL PRIMARY KEY,
            room_code VARCHAR(32) NOT NULL,
            from_user_id VARCHAR(64) NOT NULL,
            to_user_id VARCHAR(64) NOT NULL,
            status VARCHAR(32) NOT NULL DEFAULT 'pending',
            created_at DOUBLE PRECISION
        );
        CREATE TABLE IF NOT EXISTS friend_requests (
            id SERIAL PRIMARY KEY,
            sender_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            recipient_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            status VARCHAR(32) NOT NULL DEFAULT 'pending',
            created_at DOUBLE PRECISION,
            updated_at DOUBLE PRECISION
        );
        CREATE TABLE IF NOT EXISTS room_invite_mutes (
            id SERIAL PRIMARY KEY,
            user_id VARCHAR(64) NOT NULL,
            room_code VARCHAR(32) NOT NULL,
            mute_until DOUBLE PRECISION NOT NULL,
            UNIQUE(user_id, room_code)
        );
        CREATE TABLE IF NOT EXISTS game_history (
            id VARCHAR(64) PRIMARY KEY,
            user_id VARCHAR(64) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            room_code VARCHAR(32) NOT NULL,
            game_type VARCHAR(32) NOT NULL DEFAULT 'mafia',
            role VARCHAR(64) NOT NULL,
            role_name VARCHAR(64) DEFAULT '',
            outcome VARCHAR(16) NOT NULL,
            won BOOLEAN NOT NULL,
            winner_team VARCHAR(32) DEFAULT '',
            rating_before INTEGER DEFAULT 1000,
            rating_after INTEGER DEFAULT 1000,
            rating_change INTEGER DEFAULT 0,
            survived BOOLEAN DEFAULT true,
            total_players INTEGER DEFAULT 0,
            day_reached INTEGER DEFAULT 1,
            duration_seconds INTEGER DEFAULT 0,
            played_at DOUBLE PRECISION NOT NULL,
            details TEXT DEFAULT '{}'
        );
        CREATE INDEX IF NOT EXISTS idx_game_history_user_played ON game_history(user_id, played_at DESC);
        """)
        conn.commit()

        # Ensure password_hash and salt columns exist
        for col, ctype in [("password_hash", "TEXT DEFAULT ''"), ("salt", "TEXT DEFAULT ''")]:
            try:
                cursor.execute(f"ALTER TABLE users ADD COLUMN {col} {ctype};")
                conn.commit()
            except Exception:
                conn.rollback()
    else:
        cursor.executescript("""
        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT UNIQUE NOT NULL,
            password_hash TEXT DEFAULT '',
            salt TEXT DEFAULT '',
            google_id TEXT UNIQUE,
            email TEXT UNIQUE,
            university TEXT DEFAULT '',
            faculty TEXT DEFAULT '',
            course TEXT DEFAULT '',
            bio TEXT DEFAULT '',
            avatar_color TEXT DEFAULT '#6366f1',
            games_played INTEGER DEFAULT 0,
            games_won INTEGER DEFAULT 0,
            rating INTEGER DEFAULT 1000,
            role_stats TEXT DEFAULT '{}',
            created_at REAL,
            updated_at REAL
        );
        CREATE TABLE IF NOT EXISTS friends (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id TEXT NOT NULL,
            friend_id TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'accepted',
            created_at REAL,
            UNIQUE(user_id, friend_id),
            FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY(friend_id) REFERENCES users(id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS room_invitations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            room_code TEXT NOT NULL,
            from_user_id TEXT NOT NULL,
            to_user_id TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending',
            created_at REAL
        );
        CREATE TABLE IF NOT EXISTS friend_requests (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sender_id TEXT NOT NULL,
            recipient_id TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending',
            created_at REAL,
            updated_at REAL,
            FOREIGN KEY(sender_id) REFERENCES users(id) ON DELETE CASCADE,
            FOREIGN KEY(recipient_id) REFERENCES users(id) ON DELETE CASCADE
        );
        CREATE TABLE IF NOT EXISTS room_invite_mutes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id TEXT NOT NULL,
            room_code TEXT NOT NULL,
            mute_until REAL NOT NULL,
            UNIQUE(user_id, room_code)
        );
        CREATE TABLE IF NOT EXISTS game_history (
            id TEXT PRIMARY KEY,
            user_id TEXT NOT NULL,
            room_code TEXT NOT NULL,
            game_type TEXT NOT NULL DEFAULT 'mafia',
            role TEXT NOT NULL,
            role_name TEXT DEFAULT '',
            outcome TEXT NOT NULL,
            won INTEGER NOT NULL,
            winner_team TEXT DEFAULT '',
            rating_before INTEGER DEFAULT 1000,
            rating_after INTEGER DEFAULT 1000,
            rating_change INTEGER DEFAULT 0,
            survived INTEGER DEFAULT 1,
            total_players INTEGER DEFAULT 0,
            day_reached INTEGER DEFAULT 1,
            duration_seconds INTEGER DEFAULT 0,
            played_at REAL NOT NULL,
            details TEXT DEFAULT '{}',
            FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_game_history_user_played_sqlite ON game_history(user_id, played_at DESC);
        """)
        for col, col_def in [
            ("password_hash", "TEXT DEFAULT ''"),
            ("salt", "TEXT DEFAULT ''"),
            ("games_played", "INTEGER DEFAULT 0"),
            ("games_won", "INTEGER DEFAULT 0"),
            ("rating", "INTEGER DEFAULT 1000"),
            ("role_stats", "TEXT DEFAULT '{}'"),
        ]:
            try:
                cursor.execute(f"ALTER TABLE users ADD COLUMN {col} {col_def};")
            except Exception:
                pass
        conn.commit()

    conn.close()

# init_db is invoked by FastAPI lifespan or explicitly when needed

ROLE_META = {
    "don": ("👑", "Дон Мафии", "#ef4444"),
    "mafia": ("🕵️", "Мафия", "#ef4444"),
    "lawyer": ("⚖️", "Адвокат", "#ef4444"),
    "don_wife": ("💋", "Жена Дона", "#ef4444"),
    "sheriff": ("⭐", "Шериф (Комиссар)", "#38bdf8"),
    "sergeant": ("🎖️", "Сержант", "#38bdf8"),
    "doctor": ("🩺", "Доктор", "#38bdf8"),
    "bodyguard": ("🛡️", "Телохранитель", "#38bdf8"),
    "president": ("🏛️", "Президент", "#38bdf8"),
    "spy": ("👁️", "Шпион", "#38bdf8"),
    "civilian": ("👥", "Мирный житель", "#38bdf8"),
    "citizen": ("👥", "Мирный житель", "#38bdf8"),
    "student": ("🎓", "Студент", "#38bdf8"),
    "intern": ("🩹", "Интерн", "#38bdf8"),
    "maniac": ("🔪", "Маньяк", "#f59e0b"),
    "terrorist": ("💣", "Террорист", "#f59e0b"),
    "suicide": ("🎭", "Самоубийца", "#f59e0b"),
    "jester": ("🃏", "Шут", "#f59e0b"),
    "kamikaze": ("💥", "Камикадзе", "#f59e0b"),
    "mistress": ("💋", "Любовница", "#c084fc"),
    "hobo": ("👁️", "Бомж", "#c084fc"),
    "bartender": ("🍸", "Бармен", "#c084fc"),
    "paparazzi": ("📸", "Папарацци", "#c084fc"),
    "journalist": ("📰", "Журналист", "#c084fc"),
    "professor": ("🎓", "Профессор", "#c084fc"),
}

def format_user_dict(row_dict: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if not row_dict:
        return None
    games_played = int(row_dict.get("games_played") or 0)
    games_won = int(row_dict.get("games_won") or 0)
    rating = int(row_dict.get("rating") or 1000)
    level = max(1, (games_played // 3) + 1)

    import json
    try:
        raw_rstats = json.loads(row_dict.get("role_stats") or "{}")
    except Exception:
        raw_rstats = {}

    fav_roles = []
    for r_key, r_val in raw_rstats.items():
        if isinstance(r_val, dict):
            played_r = r_val.get("played", 0)
            if played_r > 0:
                won_r = r_val.get("won", 0)
                emoji, name, color = ROLE_META.get(str(r_key).lower(), ("🎭", str(r_key).capitalize(), "#94a3b8"))
                win_rate = round((won_r / played_r) * 100) if played_r > 0 else 0
                fav_roles.append({
                    "role": str(r_key),
                    "role_name": name,
                    "emoji": emoji,
                    "played": played_r,
                    "wins": won_r,
                    "win_rate": win_rate,
                    "color": color,
                })
    fav_roles.sort(key=lambda x: (x["wins"], x["played"]), reverse=True)

    result = dict(row_dict)
    result["games_played"] = games_played
    result["games_won"] = games_won
    result["rating"] = rating
    result["level"] = level
    result["favorite_roles"] = fav_roles[:4]
    return result

def record_match_result(
    user_id: str,
    won: bool,
    role: Optional[str] = None,
    room_code: Optional[str] = None,
    game_type: str = "mafia",
    winner_team: Optional[str] = None,
    survived: bool = False,
    total_players: int = 0,
    day_reached: int = 1,
    duration_seconds: int = 0,
    details: Optional[Dict[str, Any]] = None
) -> Optional[Dict[str, Any]]:
    if not user_id:
        return None
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT games_played, games_won, rating, role_stats FROM users WHERE id = ?", (user_id,))
    row = cursor.fetchone()
    if not row:
        conn.close()
        return None

    played = int(row["games_played"] or 0) + 1
    won_count = int(row["games_won"] or 0) + (1 if won else 0)
    current_rating = int(row["rating"] or 1000)
    rating_change = 25 if won else -15
    new_rating = max(500, current_rating + rating_change)

    import json
    try:
        rstats = json.loads(row["role_stats"] or "{}")
    except Exception:
        rstats = {}

    role_key = (role or "civilian").lower()
    r_entry = rstats.setdefault(role_key, {"played": 0, "won": 0})
    r_entry["played"] = r_entry.get("played", 0) + 1
    if won:
        r_entry["won"] = r_entry.get("won", 0) + 1

    now = time.time()
    cursor.execute("""
    UPDATE users
    SET games_played = ?, games_won = ?, rating = ?, role_stats = ?, updated_at = ?
    WHERE id = ?
    """, (played, won_count, new_rating, json.dumps(rstats), now, user_id))

    # Record full match history in game_history table
    import uuid
    history_id = str(uuid.uuid4())
    outcome_str = "won" if won else "lost"
    role_meta = ROLE_META.get(role_key, ("🎭", role_key.capitalize(), "#94a3b8"))
    role_name = role_meta[1]
    details_json = json.dumps(details or {})

    cursor.execute("""
    INSERT INTO game_history (
        id, user_id, room_code, game_type, role, role_name, outcome, won,
        winner_team, rating_before, rating_after, rating_change,
        survived, total_players, day_reached, duration_seconds, played_at, details
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        history_id, user_id, room_code or "MAFIA", game_type, role_key, role_name,
        outcome_str, won, winner_team or "", current_rating, new_rating, rating_change,
        survived, total_players, day_reached, duration_seconds, now, details_json
    ))
    conn.commit()
    conn.close()

    return {
        "id": history_id,
        "user_id": user_id,
        "won": won,
        "role": role_key,
        "role_name": role_name,
        "rating_change": rating_change,
        "new_rating": new_rating
    }

def get_user_game_history(
    user_id: str,
    limit: int = 30,
    offset: int = 0,
    game_type: Optional[str] = None
) -> Tuple[int, List[Dict[str, Any]]]:
    conn = get_connection()
    cursor = conn.cursor()

    if game_type:
        cursor.execute("SELECT COUNT(*) as count FROM game_history WHERE user_id = ? AND game_type = ?", (user_id, game_type))
        count_row = cursor.fetchone()
        total = count_row["count"] if count_row else 0

        cursor.execute("""
        SELECT id, room_code, game_type, role, role_name, outcome, won,
               winner_team, rating_before, rating_after, rating_change,
               survived, total_players, day_reached, duration_seconds,
               played_at, details
        FROM game_history
        WHERE user_id = ? AND game_type = ?
        ORDER BY played_at DESC
        LIMIT ? OFFSET ?
        """, (user_id, game_type, limit, offset))
    else:
        cursor.execute("SELECT COUNT(*) as count FROM game_history WHERE user_id = ?", (user_id,))
        count_row = cursor.fetchone()
        total = count_row["count"] if count_row else 0

        cursor.execute("""
        SELECT id, room_code, game_type, role, role_name, outcome, won,
               winner_team, rating_before, rating_after, rating_change,
               survived, total_players, day_reached, duration_seconds,
               played_at, details
        FROM game_history
        WHERE user_id = ?
        ORDER BY played_at DESC
        LIMIT ? OFFSET ?
        """, (user_id, limit, offset))

    rows = cursor.fetchall()
    conn.close()

    import json
    result = []
    for r in rows:
        d = dict(r)
        if isinstance(d.get("details"), str):
            try:
                d["details"] = json.loads(d["details"])
            except Exception:
                d["details"] = {}
        role_key = str(d.get("role", "")).lower()
        role_meta = ROLE_META.get(role_key, ("🎭", d.get("role_name", role_key.capitalize()), "#94a3b8"))
        d["emoji"] = role_meta[0]
        d["role_name"] = d.get("role_name") or role_meta[1]
        d["role_color"] = role_meta[2]
        d["won"] = bool(d.get("won"))
        d["survived"] = bool(d.get("survived"))
        result.append(d)

    return total, result

def get_user_game_stats_summary(user_id: str) -> Optional[Dict[str, Any]]:
    user = get_user_by_id(user_id)
    if not user:
        return None

    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
    SELECT won, rating_change, played_at, role, duration_seconds
    FROM game_history
    WHERE user_id = ?
    ORDER BY played_at DESC
    LIMIT 50
    """, (user_id,))
    recent_games = cursor.fetchall()
    conn.close()

    streak = 0
    streak_type = None
    for g in recent_games:
        is_w = bool(g["won"])
        if streak_type is None:
            streak_type = "win" if is_w else "loss"
            streak = 1
        elif (streak_type == "win" and is_w) or (streak_type == "loss" and not is_w):
            streak += 1
        else:
            break

    recent_form = [("W" if g["won"] else "L") for g in recent_games[:5]]
    games_played = int(user.get("games_played") or 0)
    games_won = int(user.get("games_won") or 0)
    win_rate = round((games_won / games_played) * 100) if games_played > 0 else 0

    return {
        "games_played": games_played,
        "games_won": games_won,
        "games_lost": max(0, games_played - games_won),
        "rating": int(user.get("rating") or 1000),
        "level": int(user.get("level") or 1),
        "win_rate": win_rate,
        "favorite_roles": user.get("favorite_roles", []),
        "current_streak": {
            "type": streak_type or "none",
            "count": streak
        },
        "recent_form": recent_form,
    }

def validate_username(username: str) -> Tuple[bool, str]:
    if not username:
        return False, "Username cannot be empty."
    username = username.strip()
    if len(username) < 3 or len(username) > 24:
        return False, "Username must be between 3 and 24 characters."
    if not USERNAME_REGEX.match(username):
        return False, "Username can only contain Latin letters, numbers, and underscores (_)."
    return True, ""

def sanitize_username_candidate(base: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9_]", "", base)
    if len(cleaned) < 3:
        cleaned = f"user_{cleaned}" if cleaned else "student"
    return cleaned[:20]

def generate_unique_username(base_name: str) -> str:
    base = sanitize_username_candidate(base_name)
    conn = get_connection()
    cursor = conn.cursor()

    candidate = base
    counter = 1
    while True:
        cursor.execute("SELECT id FROM users WHERE LOWER(username) = LOWER(?)", (candidate,))
        row = cursor.fetchone()
        if not row:
            conn.close()
            return candidate
        candidate = f"{base[:16]}_{counter}"
        counter += 1

def get_user_by_id(user_id: str) -> Optional[Dict[str, Any]]:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM users WHERE id = ?", (user_id,))
    row = cursor.fetchone()
    conn.close()
    return format_user_dict(dict(row)) if row else None

def get_user_by_google_id(google_id: str) -> Optional[Dict[str, Any]]:
    if not google_id:
        return None
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM users WHERE google_id = ?", (google_id,))
    row = cursor.fetchone()
    conn.close()
    return format_user_dict(dict(row)) if row else None

def get_user_by_email(email: str) -> Optional[Dict[str, Any]]:
    if not email:
        return None
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM users WHERE LOWER(email) = LOWER(?)", (email.strip(),))
    row = cursor.fetchone()
    conn.close()
    return format_user_dict(dict(row)) if row else None

def get_user_by_username(username: str) -> Optional[Dict[str, Any]]:
    if not username:
        return None
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM users WHERE LOWER(username) = LOWER(?)", (username.strip(),))
    row = cursor.fetchone()
    conn.close()
    return format_user_dict(dict(row)) if row else None

def get_raw_user_by_username(username: str) -> Optional[Dict[str, Any]]:
    if not username:
        return None
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM users WHERE LOWER(username) = LOWER(?)", (username.strip(),))
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None

def authenticate_or_register_user(
    username: str,
    password: str,
    avatar_color: str = "#6366f1"
) -> Tuple[bool, str, Optional[Dict[str, Any]], str]:
    """
    Checks if user exists by username:
      - If exists: verifies password and returns (True, 'Success', user, 'login')
        (If wrong password: returns (False, 'Parol noto\'g\'ri', None, 'login'))
      - If does not exist: creates new user and returns (True, 'Registered', user, 'register')
    """
    from .auth import hash_password, verify_password
    import uuid

    valid, err = validate_username(username)
    if not valid:
        return False, err, None, ""

    if not password or len(password) < 4:
        return False, "Password must be at least 4 characters long.", None, ""

    clean_user = username.strip()
    raw_user = get_raw_user_by_username(clean_user)

    if raw_user:
        pwd_hash = raw_user.get("password_hash")
        salt = raw_user.get("salt")

        # If user existed without password (e.g. from google), assign this password
        if not pwd_hash or not salt:
            new_hash, new_salt = hash_password(password)
            conn = get_connection()
            cursor = conn.cursor()
            cursor.execute("UPDATE users SET password_hash = ?, salt = ?, updated_at = ? WHERE id = ?", (new_hash, new_salt, time.time(), raw_user["id"]))
            conn.commit()
            conn.close()
            return True, "Successfully logged in!", get_user_by_id(raw_user["id"]), "login"

        if not verify_password(password, pwd_hash, salt):
            return False, "Incorrect password. Please try again.", None, "login"

        return True, "Successfully logged in!", get_user_by_id(raw_user["id"]), "login"

    # User does not exist -> Auto-register!
    user_id = str(uuid.uuid4())
    pwd_hash, salt = hash_password(password)
    now = time.time()
    dummy_email = f"{clean_user.lower()}@partygame.local"

    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
    INSERT INTO users (id, username, password_hash, salt, email, university, faculty, course, bio, avatar_color, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, '', '', '', '', ?, ?, ?)
    """, (user_id, clean_user, pwd_hash, salt, dummy_email, avatar_color or "#6366f1", now, now))
    conn.commit()
    conn.close()

    new_user = get_user_by_id(user_id)
    return True, "New account created and signed in successfully!", new_user, "register"

def get_or_create_google_user(
    google_id: str,
    email: str,
    suggested_username: Optional[str] = None,
    avatar_color: str = "#6366f1"
) -> Dict[str, Any]:
    google_id = (google_id or "").strip()
    email = (email or "").lower().strip()

    if not google_id and not email:
        raise ValueError("Either google_id or email must be provided.")

    if google_id:
        existing = get_user_by_google_id(google_id)
        if existing:
            return existing

    if email:
        existing_email = get_user_by_email(email)
        if existing_email:
            if google_id and existing_email.get("google_id") != google_id:
                conn = get_connection()
                cursor = conn.cursor()
                try:
                    cursor.execute("UPDATE users SET google_id = ?, updated_at = ? WHERE id = ?", (google_id, time.time(), existing_email["id"]))
                    conn.commit()
                except Exception as update_err:
                    print(f"Notice updating google_id: {update_err}")
                finally:
                    conn.close()
            return get_user_by_id(existing_email["id"])

    # Create new user
    import uuid
    user_id = str(uuid.uuid4())
    now = time.time()

    base = suggested_username or (email.split("@")[0] if "@" in email else "student")
    final_username = generate_unique_username(base)

    if not google_id:
        google_id = f"g_{uuid.uuid4().hex[:12]}"
    if not email:
        email = f"{final_username}@gmail.com"

    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
    INSERT INTO users (id, google_id, email, username, university, faculty, course, bio, avatar_color, created_at, updated_at)
    VALUES (?, ?, ?, ?, '', '', '', '', ?, ?, ?)
    """, (user_id, google_id, email, final_username, avatar_color or "#6366f1", now, now))
    conn.commit()
    conn.close()

    return get_user_by_id(user_id)

def update_user_profile(
    user_id: str,
    username: str,
    university: str,
    faculty: str,
    course: str,
    bio: str,
    avatar_color: str
) -> Tuple[bool, str, Optional[Dict[str, Any]]]:
    valid, err = validate_username(username)
    if not valid:
        return False, err, None

    conn = get_connection()
    cursor = conn.cursor()

    # Check uniqueness
    cursor.execute("SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND id != ?", (username.strip(), user_id))
    conflict = cursor.fetchone()
    if conflict:
        conn.close()
        return False, f"Username '@{username}' is already taken by another student.", None

    now = time.time()
    cursor.execute("""
    UPDATE users
    SET username = ?, university = ?, faculty = ?, course = ?, bio = ?, avatar_color = ?, updated_at = ?
    WHERE id = ?
    """, (username.strip(), university.strip(), faculty.strip(), course.strip(), bio.strip(), avatar_color.strip(), now, user_id))
    conn.commit()
    conn.close()

    updated = get_user_by_id(user_id)
    return True, "", updated

def search_users(query: str, current_user_id: str, limit: int = 20) -> List[Dict[str, Any]]:
    conn = get_connection()
    cursor = conn.cursor()
    like_q = f"%{query.strip()}%"
    cursor.execute("""
    SELECT id, username, email, university, faculty, course, bio, avatar_color
    FROM users
    WHERE id != ? AND (username LIKE ? OR email LIKE ?)
    LIMIT ?
    """, (current_user_id, like_q, like_q, limit))
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]

def get_friends(user_id: str) -> List[Dict[str, Any]]:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
    SELECT u.id, u.username, u.email, u.university, u.faculty, u.course, u.bio, u.avatar_color, f.created_at as friendship_date
    FROM friends f
    JOIN users u ON u.id = f.friend_id
    WHERE f.user_id = ?
    ORDER BY u.username ASC
    """, (user_id,))
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]

def are_friends(user_id: str, friend_id: str) -> bool:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT 1 FROM friends WHERE user_id = ? AND friend_id = ?", (user_id, friend_id))
    row = cursor.fetchone()
    conn.close()
    return bool(row)

def add_friend_by_username(user_id: str, friend_username: str) -> Tuple[bool, str, Optional[Dict[str, Any]]]:
    friend = get_user_by_username(friend_username.strip())
    if not friend:
        return False, f"User with username '@{friend_username}' not found.", None
    
    friend_id = friend["id"]
    if friend_id == user_id:
        return False, "You cannot add yourself as a friend.", None

    if are_friends(user_id, friend_id):
        return False, f"@{friend['username']} is already in your friends list.", None

    conn = get_connection()
    cursor = conn.cursor()
    now = time.time()
    # Bilateral friendship
    cursor.execute("INSERT INTO friends (user_id, friend_id, status, created_at) VALUES (?, ?, 'accepted', ?) ON CONFLICT DO NOTHING", (user_id, friend_id, now))
    cursor.execute("INSERT INTO friends (user_id, friend_id, status, created_at) VALUES (?, ?, 'accepted', ?) ON CONFLICT DO NOTHING", (friend_id, user_id, now))
    conn.commit()
    conn.close()

    return True, "", friend

def remove_friend(user_id: str, friend_id: str) -> bool:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM friends WHERE (user_id = ? AND friend_id = ?) OR (user_id = ? AND friend_id = ?)", (user_id, friend_id, friend_id, user_id))
    deleted = cursor.rowcount > 0
    conn.commit()
    conn.close()
    return deleted

def create_room_invitation(from_user_id: str, to_user_id: str, room_code: str) -> int:
    conn = get_connection()
    cursor = conn.cursor()
    now = time.time()
    cursor.execute("""
    INSERT INTO room_invitations (room_code, from_user_id, to_user_id, status, created_at)
    VALUES (?, ?, ?, 'pending', ?)
    """, (room_code.upper().strip(), from_user_id, to_user_id, now))
    inv_id = cursor.lastrowid
    conn.commit()
    conn.close()
    return inv_id

def get_pending_invitations_for_user(user_id: str) -> List[Dict[str, Any]]:
    conn = get_connection()
    cursor = conn.cursor()
    # Return invitations from last 10 minutes
    min_time = time.time() - 600
    cursor.execute("""
    SELECT ri.id, ri.room_code, ri.created_at,
           u.id as from_user_id, u.username as from_username, u.university, u.faculty, u.avatar_color
    FROM room_invitations ri
    JOIN users u ON u.id = ri.from_user_id
    WHERE ri.to_user_id = ? AND ri.status = 'pending' AND ri.created_at >= ?
    ORDER BY ri.created_at DESC
    """, (user_id, min_time))
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]

def dismiss_room_invitation(invitation_id: int, user_id: str):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("UPDATE room_invitations SET status = 'dismissed' WHERE id = ? AND to_user_id = ?", (invitation_id, user_id))
    conn.commit()
    conn.close()

def search_users_for_friend_request(query: str, current_user_id: str, limit: int = 20) -> List[Dict[str, Any]]:
    conn = get_connection()
    cursor = conn.cursor()
    like_q = f"%{query.strip()}%"
    cursor.execute("""
    SELECT id, username, email, university, faculty, course, bio, avatar_color
    FROM users
    WHERE id != ? AND (username LIKE ? OR email LIKE ?)
    LIMIT ?
    """, (current_user_id, like_q, like_q, limit))
    rows = cursor.fetchall()
    
    results = []
    for r in rows:
        u = dict(r)
        target_id = u["id"]
        # Check if already friends
        cursor.execute("SELECT 1 FROM friends WHERE user_id = ? AND friend_id = ?", (current_user_id, target_id))
        u["is_friend"] = bool(cursor.fetchone())

        # Check pending outgoing request
        cursor.execute("SELECT id FROM friend_requests WHERE sender_id = ? AND recipient_id = ? AND status = 'pending'", (current_user_id, target_id))
        out_req = cursor.fetchone()
        u["has_pending_outgoing"] = bool(out_req)

        # Check pending incoming request
        cursor.execute("SELECT id FROM friend_requests WHERE sender_id = ? AND recipient_id = ? AND status = 'pending'", (target_id, current_user_id))
        in_req = cursor.fetchone()
        u["has_pending_incoming"] = bool(in_req)
        u["pending_request_id"] = in_req["id"] if in_req else (out_req["id"] if out_req else None)

        results.append(u)

    conn.close()
    return results

def send_friend_request(sender_id: str, recipient_id: str) -> Tuple[bool, str, Optional[Dict[str, Any]]]:
    if sender_id == recipient_id:
        return False, "Нельзя отправить запрос самому себе.", None

    if are_friends(sender_id, recipient_id):
        return False, "Вы уже являетесь друзьями.", None

    conn = get_connection()
    cursor = conn.cursor()

    # Check if there is already an active pending request from sender to recipient
    cursor.execute("SELECT id FROM friend_requests WHERE sender_id = ? AND recipient_id = ? AND status = 'pending'", (sender_id, recipient_id))
    existing = cursor.fetchone()
    if existing:
        conn.close()
        return False, "Запрос в друзья уже отправлен и ожидает ответа.", None

    # Check if recipient had already sent a request to sender (cross request)
    cursor.execute("SELECT id FROM friend_requests WHERE sender_id = ? AND recipient_id = ? AND status = 'pending'", (recipient_id, sender_id))
    cross = cursor.fetchone()
    now = time.time()
    if cross:
        cursor.execute("UPDATE friend_requests SET status = 'accepted', updated_at = ? WHERE id = ?", (now, cross["id"]))
        cursor.execute("INSERT INTO friends (user_id, friend_id, status, created_at) VALUES (?, ?, 'accepted', ?) ON CONFLICT DO NOTHING", (sender_id, recipient_id, now))
        cursor.execute("INSERT INTO friends (user_id, friend_id, status, created_at) VALUES (?, ?, 'accepted', ?) ON CONFLICT DO NOTHING", (recipient_id, sender_id, now))
        conn.commit()
        conn.close()
        sender_user = get_user_by_id(sender_id)
        return True, "Взаимный запрос принят! Вы стали друзьями.", {"request_id": cross["id"], "auto_accepted": True, "sender": sender_user}

    cursor.execute("""
    INSERT INTO friend_requests (sender_id, recipient_id, status, created_at, updated_at)
    VALUES (?, ?, 'pending', ?, ?)
    """, (sender_id, recipient_id, now, now))
    req_id = cursor.lastrowid
    conn.commit()
    conn.close()

    sender_user = get_user_by_id(sender_id)
    return True, "", {"request_id": req_id, "auto_accepted": False, "sender": sender_user}

def get_incoming_friend_requests(user_id: str) -> List[Dict[str, Any]]:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("""
    SELECT fr.id, fr.sender_id, fr.created_at,
           u.username, u.email, u.university, u.faculty, u.course, u.avatar_color
    FROM friend_requests fr
    JOIN users u ON u.id = fr.sender_id
    WHERE fr.recipient_id = ? AND fr.status = 'pending'
    ORDER BY fr.created_at DESC
    """, (user_id,))
    rows = cursor.fetchall()
    conn.close()
    return [dict(r) for r in rows]

def respond_to_friend_request(request_id: int, recipient_id: str, action: str) -> Tuple[bool, str, Optional[Dict[str, Any]]]:
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM friend_requests WHERE id = ? AND recipient_id = ?", (request_id, recipient_id))
    req = cursor.fetchone()
    if not req:
        conn.close()
        return False, "Запрос не найден.", None

    if req["status"] != "pending":
        conn.close()
        return False, f"Запрос уже был обработан ({req['status']}).", None

    now = time.time()
    sender_id = req["sender_id"]

    if action == "accept":
        cursor.execute("UPDATE friend_requests SET status = 'accepted', updated_at = ? WHERE id = ?", (now, request_id))
        cursor.execute("INSERT INTO friends (user_id, friend_id, status, created_at) VALUES (?, ?, 'accepted', ?) ON CONFLICT DO NOTHING", (sender_id, recipient_id, now))
        cursor.execute("INSERT INTO friends (user_id, friend_id, status, created_at) VALUES (?, ?, 'accepted', ?) ON CONFLICT DO NOTHING", (recipient_id, sender_id, now))
        conn.commit()
        conn.close()
        recipient_user = get_user_by_id(recipient_id)
        return True, "Запрос принят! Вы добавлены в друзья.", {
            "action": "accepted",
            "sender_id": sender_id,
            "recipient_id": recipient_id,
            "friend": recipient_user
        }
    else:
        cursor.execute("UPDATE friend_requests SET status = 'declined', updated_at = ? WHERE id = ?", (now, request_id))
        conn.commit()
        conn.close()
        recipient_user = get_user_by_id(recipient_id)
        return True, "Запрос отклонен.", {
            "action": "declined",
            "sender_id": sender_id,
            "recipient_id": recipient_id,
            "friend": recipient_user
        }

def mute_room_invites_for_minute(user_id: str, room_code: str, duration_seconds: int = 60):
    conn = get_connection()
    cursor = conn.cursor()
    mute_until = time.time() + duration_seconds
    cursor.execute("""
    INSERT INTO room_invite_mutes (user_id, room_code, mute_until)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id, room_code) DO UPDATE SET mute_until = excluded.mute_until
    """, (user_id, room_code.upper().strip(), mute_until))
    conn.commit()
    conn.close()

def is_room_invite_muted(user_id: str, room_code: str) -> Tuple[bool, int]:
    conn = get_connection()
    cursor = conn.cursor()
    now = time.time()
    cursor.execute("""
    SELECT mute_until FROM room_invite_mutes
    WHERE user_id = ? AND room_code = ? AND mute_until > ?
    """, (user_id, room_code.upper().strip(), now))
    row = cursor.fetchone()
    conn.close()
    if row:
        remaining = int(row["mute_until"] - now)
        return True, max(1, remaining)
    return False, 0
