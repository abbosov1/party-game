#!/usr/bin/env python3
import os
import sys
import time
import sqlite3
from datetime import datetime

DB_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "app", "party_game.db")

def print_header(title):
    print("\n" + "=" * 80)
    print(f"📊 {title}")
    print("=" * 80)

def show_database():
    if not os.path.exists(DB_PATH):
        print(f"База данных не найдена по пути: {DB_PATH}")
        return

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    # 1. Users
    print_header("ТАБЛИЦА ПОЛЬЗОВАТЕЛЕЙ (users)")
    cursor.execute("SELECT id, username, email, university, faculty, course, avatar_color, created_at FROM users ORDER BY created_at DESC")
    users = cursor.fetchall()

    if not users:
        print(" (Пользователей пока нет)")
    else:
        print(f"{'USERNAME':<16} | {'EMAIL':<26} | {'ВУЗ':<12} | {'ФАКУЛЬТЕТ':<18} | {'КУРС':<8} | {'ЦВЕТ'}")
        print("-" * 95)
        for u in users:
            uni = (u['university'] or '-')[:12]
            fac = (u['faculty'] or '-')[:18]
            crs = (u['course'] or '-')[:8]
            print(f"@{u['username']:<15} | {u['email']:<26} | {uni:<12} | {fac:<18} | {crs:<8} | {u['avatar_color']}")

    # 2. Friends
    print_header("ТАБЛИЦА ДРУЗЕЙ (friends)")
    cursor.execute("""
        SELECT u1.username as user1, u2.username as user2, f.created_at
        FROM friends f
        JOIN users u1 ON u1.id = f.user_id
        JOIN users u2 ON u2.id = f.friend_id
        ORDER BY f.created_at DESC
    """)
    friends = cursor.fetchall()
    if not friends:
        print(" (Дружеских связей пока нет)")
    else:
        print(f"{'ПОЛЬЗОВАТЕЛЬ 1':<22} <---> {'ПОЛЬЗОВАТЕЛЬ 2':<22}")
        print("-" * 50)
        # Avoid double printing symmetric pairs
        seen = set()
        for f in friends:
            pair = tuple(sorted([f['user1'], f['user2']]))
            if pair not in seen:
                seen.add(pair)
                print(f"@{pair[0]:<21} <---> @{pair[1]:<21}")

    # 3. Invitations
    print_header("ТАБЛИЦА ПРИГЛАШЕНИЙ (room_invitations)")
    cursor.execute("""
        SELECT ri.id, ri.room_code, u1.username as from_user, u2.username as to_user, ri.status, ri.created_at
        FROM room_invitations ri
        JOIN users u1 ON u1.id = ri.from_user_id
        JOIN users u2 ON u2.id = ri.to_user_id
        ORDER BY ri.created_at DESC LIMIT 10
    """)
    invites = cursor.fetchall()
    if not invites:
        print(" (Приглашений пока нет)")
    else:
        print(f"{'КОД':<8} | {'ОТ КОГО':<16} | {'КОМУ':<16} | {'СТАТУС':<10} | {'ВРЕМЯ'}")
        print("-" * 75)
        for inv in invites:
            t = datetime.fromtimestamp(inv['created_at']).strftime("%H:%M:%S")
            print(f"{inv['room_code']:<8} | @{inv['from_user']:<15} | @{inv['to_user']:<15} | {inv['status']:<10} | {t}")

    conn.close()

if __name__ == "__main__":
    is_watch = "--watch" in sys.argv or "-w" in sys.argv

    if is_watch:
        try:
            while True:
                os.system("clear" if os.name != "nt" else "cls")
                print(f"👀 РЕЖИМ РЕАЛЬНОГО ВРЕМЕНИ (обновление каждые 2 сек). Нажмите Ctrl+C для выхода.")
                show_database()
                time.sleep(2)
        except KeyboardInterrupt:
            print("\nВыход из мониторинга.")
    else:
        show_database()
        print("\n💡 Подсказка: запустите с флагом --watch, чтобы следить за базой в реальном времени:")
        print("   ./view_db.sh --watch\n")
