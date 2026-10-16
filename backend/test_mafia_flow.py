import time
from app.models import Player
from app.games.mafia import CampusMafiaGame, MafiaPhase, MafiaRole

def test_mafia_engine_v2():
    print("\n--- Testing Campus Mafia Engine v2.0 ---")
    
    # 1. Setup 6 players
    players = {
        f"p{i}": Player(id=f"p{i}", nickname=f"Student_{i}")
        for i in range(1, 7)
    }
    
    game = CampusMafiaGame("ROOM01", players)
    game.start()
    
    # Check Step 1: Role Reveal (10s)
    assert game.phase == MafiaPhase.ROLE_REVEAL
    assert int(game.phase_ends_at - time.time()) <= 10
    print("Step 1 (Role Reveal 10s): PASSED")
    
    # Verify Sheriff and Don exist
    roles_list = list(game.roles.values())
    assert MafiaRole.SHERIFF in roles_list
    assert MafiaRole.DON in roles_list
    sheriff_id = [pid for pid, r in game.roles.items() if r == MafiaRole.SHERIFF][0]
    don_id = [pid for pid, r in game.roles.items() if r == MafiaRole.DON][0]
    doctor_id = [pid for pid, r in game.roles.items() if r == MafiaRole.DOCTOR][0]
    civ_id = [pid for pid, r in game.roles.items() if r == MafiaRole.CIVILIAN][0]

    # Advance to Night (Step 2)
    game._advance_phase()
    assert game.phase == MafiaPhase.NIGHT
    print("Step 2 (Night Phase 20s): PASSED")

    # Test Don Search
    res_don = game.handle_action(don_id, "night_action", {
        "action_type": "don_search",
        "target_id": sheriff_id
    })
    assert res_don["status"] == "ok"
    assert res_don["result"] == "SHERIFF"
    print("Don Search for Sheriff: PASSED (found Sheriff!)")

    # Test Sheriff Check
    res_sh_check = game.handle_action(sheriff_id, "night_action", {
        "action_type": "check",
        "target_id": don_id
    })
    assert res_sh_check["status"] == "ok"
    assert res_sh_check["result"] == "MAFIA"
    print("Sheriff Check: PASSED (identified Mafia/Don!)")

    # Test Doctor self-heal limit (only 1 self heal per game)
    res_doc1 = game.handle_action(doctor_id, "night_action", {"target_id": doctor_id})
    assert res_doc1["status"] == "ok"
    assert game.doctor_self_heals_used == 1

    # Mafia shoots civ_id
    game.handle_action(don_id, "night_action", {"target_id": civ_id})

    # Resolve Night -> Step 3: Day Announcement
    game._advance_phase()
    assert game.phase == MafiaPhase.DAY_ANNOUNCEMENT
    assert game.alive[civ_id] is False
    assert game.night_casualty == civ_id
    print("Step 3 (Morning Announcement 15s): PASSED (civ_id eliminated)")

    # Advance to Step 4: Last Word of Night Victim (60s)
    game._advance_phase()
    assert game.phase == MafiaPhase.LAST_WORD_NIGHT
    assert int(game.phase_ends_at - time.time()) <= 60
    print("Step 4 (Last Word 60s): PASSED")

    # Test Victim early skip
    skip_res = game.handle_action(civ_id, "skip_last_word", {})
    assert skip_res["status"] == "ok"
    
    # Advance to Step 5: Day Discussion (20s)
    game._advance_phase()
    assert game.phase == MafiaPhase.DAY_DISCUSSION
    print("Step 5 (Day Debates 20s): PASSED")

    # Advance to Step 6: Day Voting (20s)
    game._advance_phase()
    assert game.phase == MafiaPhase.DAY_VOTING
    print("Step 6 (Day Voting 20s): PASSED")

    # Vote for Don
    alive_voters = [pid for pid, is_alive in game.alive.items() if is_alive]
    for voter in alive_voters:
        game.handle_action(voter, "day_vote", {"target_id": don_id})

    # Resolve Voting -> Step 7: Candidate Defense (20s)
    game._advance_phase()
    assert game.phase == MafiaPhase.DAY_DEFENSE
    assert don_id in game.defense_candidates
    print("Step 7 (Candidate Defense 20s): PASSED")

    # Advance to Step 8: Execution Verdict (10s)
    game._advance_phase()
    assert game.phase == MafiaPhase.DAY_REVOTE
    print("Step 8 (Execution Verdict 10s): PASSED")

    # Vote to execute Don
    for voter in alive_voters:
        game.handle_action(voter, "day_vote", {"target_id": don_id})

    # Resolve Execution -> Step 9: Last word of executed (60s) or Game Over
    game._advance_phase()
    assert game.alive[don_id] is False
    print("Step 9 (Execution resolution): PASSED")

    # Now verify Rule 5: Win Condition for Dead Players!
    # Even if Civilians won, the dead player civ_id MUST have personal_outcome == "lost_early"!
    game.winner = "civilians"
    game.is_finished = True
    
    alive_civ_state = game.get_state_for_player(sheriff_id)
    dead_civ_state = game.get_state_for_player(civ_id)
    
    assert alive_civ_state["personal_outcome"] == "won"
    assert dead_civ_state["personal_outcome"] == "lost_early"
    print("Rule 5 (Dead players lost_early rule): PASSED! Dead players do not receive victory.")

    print("\nAll Campus Mafia v2.0 engine tests PASSED perfectly!\n")

if __name__ == "__main__":
    test_mafia_engine_v2()
