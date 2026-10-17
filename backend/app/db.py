import os
import re
import sqlite3
import time
from typing import Optional, List, Dict, Any, Tuple

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "party_game.db")

USERNAME_REGEX = re.compile(r"^[a-zA-Z0-9_]{3,24}$")

def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, timeout=30.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA busy_timeout=30000;")
    return conn

def init_db():
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        google_id TEXT UNIQUE,
        email TEXT UNIQUE,
        username TEXT UNIQUE NOT NULL,
        university TEXT DEFAULT '',
        faculty TEXT DEFAULT '',
        course TEXT DEFAULT '',
        bio TEXT DEFAULT '',
        avatar_color TEXT DEFAULT '#6366f1',
        created_at REAL,
        updated_at REAL
    );
    """)

    cursor.execute("""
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
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS room_invitations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        room_code TEXT NOT NULL,
        from_user_id TEXT NOT NULL,
        to_user_id TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        created_at REAL
    );
    """)

    cursor.execute("""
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
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS room_invite_mutes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id TEXT NOT NULL,
        room_code TEXT NOT NULL,
        mute_until REAL NOT NULL,
        UNIQUE(user_id, room_code)
    );
    """)

    conn.commit()
    conn.close()

# Ensure DB is initialized at import time
try:
    init_db()
except Exception as _e:
    print(f"init_db notice: {_e}")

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
    return dict(row) if row else None

def get_user_by_google_id(google_id: str) -> Optional[Dict[str, Any]]:
    if not google_id:
        return None
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM users WHERE google_id = ?", (google_id,))
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None

def get_user_by_email(email: str) -> Optional[Dict[str, Any]]:
    if not email:
        return None
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM users WHERE LOWER(email) = LOWER(?)", (email.strip(),))
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None

def get_user_by_username(username: str) -> Optional[Dict[str, Any]]:
    if not username:
        return None
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM users WHERE LOWER(username) = LOWER(?)", (username.strip(),))
    row = cursor.fetchone()
    conn.close()
    return dict(row) if row else None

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
    cursor.execute("INSERT OR IGNORE INTO friends (user_id, friend_id, status, created_at) VALUES (?, ?, 'accepted', ?)", (user_id, friend_id, now))
    cursor.execute("INSERT OR IGNORE INTO friends (user_id, friend_id, status, created_at) VALUES (?, ?, 'accepted', ?)", (friend_id, user_id, now))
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
        cursor.execute("INSERT OR IGNORE INTO friends (user_id, friend_id, status, created_at) VALUES (?, ?, 'accepted', ?)", (sender_id, recipient_id, now))
        cursor.execute("INSERT OR IGNORE INTO friends (user_id, friend_id, status, created_at) VALUES (?, ?, 'accepted', ?)", (recipient_id, sender_id, now))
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
        cursor.execute("INSERT OR IGNORE INTO friends (user_id, friend_id, status, created_at) VALUES (?, ?, 'accepted', ?)", (sender_id, recipient_id, now))
        cursor.execute("INSERT OR IGNORE INTO friends (user_id, friend_id, status, created_at) VALUES (?, ?, 'accepted', ?)", (recipient_id, sender_id, now))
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
