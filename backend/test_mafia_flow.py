import asyncio
import json
from app.models import CreateRoomRequest, JoinRoomRequest, Player
from app.rooms import room_manager
from app.games.mafia import CampusMafiaGame, MafiaPhase, MafiaRole

def test_mafia_game_logic():
    print("\n--- Testing Campus Mafia Engine Logic ---")
    # 1. Setup 5 players
    players = {
        f"p{i}": Player(id=f"p{i}", nickname=f"Student_{i}")
        for i in range(1, 6)
    }
    
    game = CampusMafiaGame("TEST01", players)
    game.start()
    
    # Verify roles are assigned
    assert len(game.roles) == 5
    mafia_count = sum(1 for r in game.roles.values() if r == MafiaRole.MAFIA)
    doc_count = sum(1 for r in game.roles.values() if r == MafiaRole.DOCTOR)
    det_count = sum(1 for r in game.roles.values() if r == MafiaRole.DETECTIVE)
    
    print(f"Roles distributed: Mafia={mafia_count}, Doctor={doc_count}, Detective={det_count}")
    assert mafia_count >= 1
    assert doc_count == 1
    assert det_count == 1
    
    # Verify perspective isolation (Anti-Cheat check!)
    for pid in players:
        state = game.get_state_for_player(pid)
        my_role = game.roles[pid]
        # In role reveal, no other player's role should be revealed unless teammate mafia
        for other_p in state["players"]:
            if other_p["id"] != pid:
                if my_role == MafiaRole.MAFIA and game.roles[other_p["id"]] == MafiaRole.MAFIA:
                    assert other_p.get("role") == "mafia"
                else:
                    assert "role" not in other_p, f"LEAK DETECTED: {pid} saw role of {other_p['id']}"
    
    print("Anti-Cheat Role Isolation: PASSED (No role leaks!)")
    
    # 2. Advance to Night
    game._start_night()
    assert game.phase == MafiaPhase.NIGHT
    
    # 3. Simulate Night Actions
    mafia_id = [pid for pid, r in game.roles.items() if r == MafiaRole.MAFIA][0]
    doctor_id = [pid for pid, r in game.roles.items() if r == MafiaRole.DOCTOR][0]
    detective_id = [pid for pid, r in game.roles.items() if r == MafiaRole.DETECTIVE][0]
    target_id = [pid for pid, r in game.roles.items() if r == MafiaRole.CIVILIAN][0]
    
    # Mafia attacks target
    res_m = game.handle_action(mafia_id, "night_action", {"target_id": target_id})
    assert res_m["status"] == "ok"
    
    # Detective investigates target
    res_det = game.handle_action(detective_id, "night_action", {"target_id": target_id})
    assert res_det["status"] == "ok"
    assert res_det["result"] == "INNOCENT"
    
    # Doctor heals someone else
    other_safe_id = mafia_id
    res_doc = game.handle_action(doctor_id, "night_action", {"target_id": other_safe_id})
    assert res_doc["status"] == "ok"
    
    # Resolve night
    game._resolve_night()
    assert game.alive[target_id] is False
    print(f"Night resolved: Target {target_id} eliminated as expected.")
    
    # 4. Advance to Day Voting
    game.phase = MafiaPhase.DAY_VOTING
    # Alive players vote for the Mafia!
    alive_players = [pid for pid, is_alive in game.alive.items() if is_alive]
    for voter in alive_players:
        game.handle_action(voter, "day_vote", {"target_id": mafia_id})
    
    game._resolve_day_voting()
    assert game.alive[mafia_id] is False
    assert game.winner == "civilians"
    assert game.phase == MafiaPhase.GAME_OVER
    print("Day voting & Win Condition check: Civilians Win! PASSED")
    print("All backend engine tests passed successfully!\n")

if __name__ == "__main__":
    test_mafia_game_logic()
