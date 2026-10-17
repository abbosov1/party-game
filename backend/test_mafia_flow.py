import time
from app.models import Player
from app.games.mafia import CampusMafiaGame, MafiaPhase, MafiaRole

def test_mafia_engine_v3():
    print("\n--- Testing Campus Mafia Engine v3.0 (English & Hidden Last Words) ---")
    
    # 1. Setup 6 players
    players = {
        f"p{i}": Player(id=f"p{i}", nickname=f"Student_{i}")
        for i in range(1, 7)
    }
    
    game = CampusMafiaGame("ROOM01", players)
    game.start()
    
    # Step 1: Role Reveal (10s)
    assert game.phase == MafiaPhase.ROLE_REVEAL
    print("Step 1 (Role Reveal 10s): PASSED")
    
    sheriff_id = [pid for pid, r in game.roles.items() if r == MafiaRole.SHERIFF][0]
    don_id = [pid for pid, r in game.roles.items() if r == MafiaRole.DON][0]
    doctor_id = [pid for pid, r in game.roles.items() if r == MafiaRole.DOCTOR][0]
    civ_id = [pid for pid, r in game.roles.items() if r == MafiaRole.CIVILIAN][0]

    # Advance to Night (Step 2)
    game._advance_phase()
    assert game.phase == MafiaPhase.NIGHT
    print("Step 2 (Night Phase 20s): PASSED")

    # Test Investigator (Sheriff) Option A: Check alignment (Red vs Black)
    res_sh_check = game.handle_action(sheriff_id, "night_action", {
        "action_type": "check",
        "target_id": don_id
    })
    assert res_sh_check["status"] == "ok"
    assert res_sh_check["result"] == "BLACK (MAFIA)"
    print("Investigator Option A (Check Alignment): PASSED (Black team identified)")

    # Assert Sheriff cannot take a second action!
    res_sh_second = game.handle_action(sheriff_id, "night_action", {
        "action_type": "kill",
        "target_id": civ_id
    })
    assert res_sh_second["status"] == "error"
    assert "already taken their action" in res_sh_second["message"]
    print("Investigator Action Lock (Single Action Enforced): PASSED")

    # Mafia shoots civ_id
    game.handle_action(don_id, "night_action", {"target_id": civ_id})

    # Resolve Night -> Step 3: Day Announcement (15s)
    game._advance_phase()
    assert game.phase == MafiaPhase.DAY_ANNOUNCEMENT
    assert game.alive[civ_id] is False
    assert game.night_casualty == civ_id
    print("Step 3 (Morning Announcement 15s): PASSED")

    # Advance to Step 4: Last Word of Night Victim (60s)
    game._advance_phase()
    assert game.phase == MafiaPhase.LAST_WORD_NIGHT
    assert game.last_words_author == civ_id
    print("Step 4 (Last Word 60s window started): PASSED")

    # Casualty drafts their final message
    draft_res = game.handle_action(civ_id, "submit_last_words", {
        "text": "Don't trust Student 1! They looked suspicious at night.",
        "reveal_now": False
    })
    assert draft_res["status"] == "ok"

    # CONFIDENTIALITY CHECK: Other players MUST NOT see the message during the 60s countdown!
    sheriff_state = game.get_state_for_player(sheriff_id)
    assert "my_last_words" not in sheriff_state, "LEAK DETECTED: Living player saw dying player's last words before reveal!"
    
    casualty_state = game.get_state_for_player(civ_id)
    assert casualty_state["my_last_words"] == "Don't trust Student 1! They looked suspicious at night."
    print("Last Words Confidentiality: PASSED (Draft hidden from other players during 60s)")

    # Advance phase (timer ends or reveal) -> Last words are revealed to main chat
    game._advance_phase()
    assert game.phase == MafiaPhase.DAY_DISCUSSION
    assert len(game.living_messages) > 0
    assert "Don't trust Student 1" in game.living_messages[-1]["text"]
    print("Last Words Public Reveal: PASSED (Published to main chat for living students)")

    # Advance to Step 6: Day Voting (20s)
    game._advance_phase()
    assert game.phase == MafiaPhase.DAY_VOTING

    # Alive players vote for Don
    alive_voters = [pid for pid, is_alive in game.alive.items() if is_alive]
    for voter in alive_voters:
        game.handle_action(voter, "day_vote", {"target_id": don_id})

    # Candidate defense
    game._advance_phase()
    assert game.phase == MafiaPhase.DAY_DEFENSE

    # Execution verdict
    game._advance_phase()
    assert game.phase == MafiaPhase.DAY_REVOTE

    for voter in alive_voters:
        game.handle_action(voter, "day_vote", {"target_id": don_id})

    # Execute Don
    game._advance_phase()
    assert game.alive[don_id] is False

    # Win condition verification in English
    game.winner = "civilians"
    game.is_finished = True
    alive_state = game.get_state_for_player(sheriff_id)
    dead_state = game.get_state_for_player(civ_id)
    assert alive_state["personal_outcome"] == "won"
    assert dead_state["personal_outcome"] == "lost_early"
    print("Win conditions and English announcements: PASSED")

    print("\nAll Mafia v3.0 tests PASSED perfectly!\n")

def test_sheriff_lethal_shot():
    print("--- Testing Sheriff Lethal Shot Execution ---")
    players = {f"p{i}": Player(id=f"p{i}", nickname=f"Student_{i}") for i in range(1, 6)}
    game = CampusMafiaGame("ROOM02", players)
    game.start()

    sheriff_id = [pid for pid, r in game.roles.items() if r == MafiaRole.SHERIFF][0]
    # Pick a civilian to shoot
    civ_id = [pid for pid, r in game.roles.items() if r == MafiaRole.CIVILIAN][0]

    game._advance_phase() # To night
    assert game.phase == MafiaPhase.NIGHT

    res = game.handle_action(sheriff_id, "night_action", {
        "action_type": "kill",
        "target_id": civ_id
    })
    assert res["status"] == "ok"
    assert res["action"] == "sheriff_shot"
    assert game.sheriff_action["type"] == "kill"
    assert game.sheriff_action["target_id"] == civ_id

    # Resolve night
    game._advance_phase()
    assert game.phase == MafiaPhase.DAY_ANNOUNCEMENT
    assert game.alive[civ_id] is False, "Sheriff shot did not eliminate target!"
    assert civ_id in game.night_casualties
    print("Sheriff Lethal Shot Eliminated Suspect: PASSED")

def test_don_succession_and_hierarchy():
    print("--- Testing Don Succession & Hierarchy ---")
    # 7 players: 1 Don, 1 Mafia, 1 Sheriff, 1 Doctor, 3 Civilians
    players = {f"p{i}": Player(id=f"p{i}", nickname=f"Student_{i}") for i in range(1, 8)}
    game = CampusMafiaGame("ROOM03", players)
    game.start()

    don_id = [pid for pid, r in game.roles.items() if r == MafiaRole.DON][0]
    mafia_id = [pid for pid, r in game.roles.items() if r == MafiaRole.MAFIA][0]
    civ_id = [pid for pid, r in game.roles.items() if r == MafiaRole.CIVILIAN][0]

    # Night 1: Don and Mafia select targets. Don's target MUST win.
    game._advance_phase() # Night
    assert game.phase == MafiaPhase.NIGHT

    # Mafia suggests civ_id
    game.handle_action(mafia_id, "night_action", {"target_id": civ_id})
    # Don overrides with another civ
    other_civ = [pid for pid, r in game.roles.items() if r == MafiaRole.CIVILIAN and pid != civ_id][0]
    game.handle_action(don_id, "night_action", {"target_id": other_civ})

    # Resolve night -> other_civ must be the one killed because Don's vote is decisive
    game._advance_phase()
    assert game.alive[other_civ] is False
    assert other_civ in game.night_casualties
    print("Don Decisive Vote: PASSED (Don's choice overrode Mafia suggestion)")

    # Check state exposure for mafia
    mafia_state = game.get_state_for_player(mafia_id)
    assert mafia_state["is_don_alive"] is True
    assert mafia_state["don_player_id"] == don_id

    # Now eliminate the Don (simulate Day execution or Sheriff shot)
    game.alive[don_id] = False
    new_don = game._check_don_succession()
    assert new_don == mafia_id
    assert game.roles[mafia_id] == MafiaRole.DON
    print("Don Succession: PASSED (Surviving Mafia inherited Don title)")

    # Check updated state for new Don
    new_don_state = game.get_state_for_player(mafia_id)
    assert new_don_state["my_role"] == "don"
    assert new_don_state["is_don_alive"] is True
    assert new_don_state["don_player_id"] == mafia_id
    print("New Don State & Abilities Updated: PASSED")

if __name__ == "__main__":
    test_mafia_engine_v3()
    test_sheriff_lethal_shot()
    test_don_succession_and_hierarchy()
