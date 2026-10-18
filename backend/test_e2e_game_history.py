import asyncio
import sys
import os
import uuid

# Add backend directory to sys.path
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'backend'))

from app.models import Player, CreateRoomRequest, JoinRoomRequest
from app.rooms import room_manager
from app.games.mafia import CampusMafiaGame, MafiaPhase, MafiaRole
from app.db import (
    get_user_game_history,
    get_user_game_stats_summary,
    get_or_create_google_user,
    record_match_result
)

async def test_full_game_lifecycle():
    print("=== STARTING FULL MULTIPLAYER E2E TEST WITH MATCH HISTORY ===")

    # 1. Create or get test users
    u1 = get_or_create_google_user("e2e_google_1", "host_player@test.com", "HostTester", "#6366f1")
    u2 = get_or_create_google_user("e2e_google_2", "player_two@test.com", "PlayerTwo", "#ef4444")
    u3 = get_or_create_google_user("e2e_google_3", "player_three@test.com", "PlayerThree", "#10b981")
    u4 = get_or_create_google_user("e2e_google_4", "player_four@test.com", "PlayerFour", "#f59e0b")

    print(f"Created 4 test users: {u1['username']}, {u2['username']}, {u3['username']}, {u4['username']}")

    # 2. Host creates room
    p1 = Player(id="p1", nickname="HostTester", avatar_color="#6366f1", is_host=True, user_id=u1["id"])
    room = room_manager.create_room(p1)
    code = room.code
    print(f"Room created: #{code}")

    # 3. 3 other players join
    p2 = Player(id="p2", nickname="PlayerTwo", avatar_color="#ef4444", is_host=False, user_id=u2["id"])
    p3 = Player(id="p3", nickname="PlayerThree", avatar_color="#10b981", is_host=False, user_id=u3["id"])
    p4 = Player(id="p4", nickname="PlayerFour", avatar_color="#f59e0b", is_host=False, user_id=u4["id"])

    room.add_player(p2)
    room.add_player(p3)
    room.add_player(p4)
    assert len(room.players) == 4, "Room should have 4 players"
    print("All 4 players joined room successfully!")

    # 4. Host starts Mafia game
    started = room.start_game()
    assert started, "Game should start successfully"
    game: CampusMafiaGame = room.current_game
    assert game is not None, "CampusMafiaGame instance should exist"
    print("Mafia Game started! Phase:", game.phase)

    # 5. Fast forward past ROLE_REVEAL into NIGHT
    game.phase = MafiaPhase.NIGHT
    game.night_started_at = 0.0

    # Ensure roles: Don vs Citizens
    game.roles["p1"] = MafiaRole.DON
    game.roles["p2"] = MafiaRole.SHERIFF
    game.roles["p3"] = MafiaRole.DOCTOR
    game.roles["p4"] = MafiaRole.CIVILIAN

    # Night action: Don shoots p4
    res = game.handle_action("p1", "night_action", {"target_id": "p4"})
    assert res.get("status") == "ok"
    print("Don shot p4 successfully!")

    # Fast forward night resolution
    game._resolve_night()
    assert not game.alive["p4"], "p4 should be eliminated"
    print(f"Night resolved: Victim eliminated. Living players: {[pid for pid, al in game.alive.items() if al]}")

    # Day phase: Day voting to eliminate Don (p1)
    game.phase = MafiaPhase.DAY_VOTING
    game.day_votes = {}
    game.handle_action("p2", "day_vote", {"target_id": "p1"})
    game.handle_action("p3", "day_vote", {"target_id": "p1"})
    print("Citizens voted to execute Don (p1)")

    # Execute day trial
    game._resolve_day_voting()
    game._resolve_day_execution()
    assert not game.alive["p1"], "p1 (Don) should be executed"
    print("Don executed! Checking win condition...")

    # Check win condition
    game._check_win_condition()
    assert game.winner == "civilians", f"Civilians should win, got: {game.winner}"
    assert game.phase == MafiaPhase.GAME_OVER, "Phase should be GAME_OVER"
    print("Civilians Victory Confirmed! Phase is GAME_OVER.")

    # 6. Check that match results were recorded in Neon DB
    total, hist = get_user_game_history(u1["id"])
    print(f"HostTester (Don) match history count: {total}")
    assert total > 0, "HostTester should have recorded match in history"
    last_match = hist[0]
    print(f"Last match for HostTester: outcome={last_match['outcome']}, rating_change={last_match['rating_change']}")
    assert last_match['won'] is False, "Don should have lost"

    total_p2, hist_p2 = get_user_game_history(u2["id"])
    assert total_p2 > 0, "PlayerTwo (Sheriff) should have recorded match in history"
    last_match_p2 = hist_p2[0]
    print(f"Last match for PlayerTwo (Sheriff): outcome={last_match_p2['outcome']}, rating_change={last_match_p2['rating_change']}")
    assert last_match_p2['won'] is True, "Sheriff should have won"

    # Check user stats summary
    stats_p2 = get_user_game_stats_summary(u2["id"])
    print(f"PlayerTwo stats summary: win_rate={stats_p2['win_rate']}%, streak={stats_p2['current_streak']}, form={stats_p2['recent_form']}")
    assert 'W' in stats_p2['recent_form'], "Recent form should contain 'W'"

    print("=== ALL MULTIPLAYER & MATCH HISTORY TESTS PASSED 100% PERFECTLY! ===")

if __name__ == "__main__":
    asyncio.run(test_full_game_lifecycle())
