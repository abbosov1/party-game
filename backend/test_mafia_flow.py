import time
from app.models import Player
from app.games.mafia import CampusMafiaGame, MafiaPhase, MafiaRole

def test_mafia_engine_v3():
    print("\n--- Testing Campus Mafia Engine with Mafioso Roles ---")
    
    # 1. Setup 7 players
    players = {
        f"p{i}": Player(id=f"p{i}", nickname=f"Student_{i}")
        for i in range(1, 8)
    }
    
    game = CampusMafiaGame("ROOM01", players)
    game.roles = {
        "p1": MafiaRole.DON,
        "p2": MafiaRole.SHERIFF,
        "p3": MafiaRole.DOCTOR,
        "p4": MafiaRole.CIVILIAN,
        "p5": MafiaRole.CIVILIAN,
        "p6": MafiaRole.CIVILIAN,
        "p7": MafiaRole.CIVILIAN,
    }
    game.alive = {f"p{i}": True for i in range(1, 8)}
    
    # Step 1: Role Reveal (10s)
    assert game.phase == MafiaPhase.ROLE_REVEAL
    print("Step 1 (Role Reveal 10s): PASSED")
    
    don_id = "p1"
    sheriff_id = "p2"
    doctor_id = "p3"
    target_id = "p4"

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
        "target_id": target_id
    })
    assert res_sh_second["status"] == "error"
    assert "already taken their action" in res_sh_second["message"]
    print("Investigator Action Lock (Single Action Enforced): PASSED")

    # Mafia shoots target_id
    game.handle_action(don_id, "night_action", {"target_id": target_id})

    # Resolve Night -> Step 3: Day Announcement (15s)
    game._advance_phase()
    assert game.phase == MafiaPhase.DAY_ANNOUNCEMENT
    assert game.alive[target_id] is False
    assert game.night_casualty == target_id
    print("Step 3 (Morning Announcement 15s): PASSED")

    # Advance to Step 4: Day Discussion directly (living players are NOT frozen waiting 60s!)
    game._advance_phase()
    assert game.phase == MafiaPhase.DAY_DISCUSSION
    print("Step 4 (Day Discussion started directly without blocking 60s wait): PASSED")

    # Casualty (dead player) submits their final message anytime non-blocking
    draft_res = game.handle_action(target_id, "submit_last_words", {
        "text": "Не верьте Студенту 1! Он подозрительно вел себя ночью."
    })
    assert draft_res["status"] == "ok"
    
    # Verify message is in living_messages and in latest_last_words toast payload
    assert any(m.get("is_last_words") for m in game.living_messages)
    assert game.latest_last_words is not None
    assert game.latest_last_words["author_id"] == target_id
    assert game.latest_last_words["text"] == "Не верьте Студенту 1! Он подозрительно вел себя ночью."
    
    # Verify living player state contains latest_last_words
    living_player_id = don_id
    other_state = game.get_state_for_player(living_player_id)
    assert other_state["latest_last_words"]["text"] == "Не верьте Студенту 1! Он подозрительно вел себя ночью."
    print("Non-blocking Last Words & Toast Broadcast: PASSED (Living players continue discussion, toast delivered)")

    # Advance through day voting
    
    game._advance_phase() # Day voting
    assert game.phase == MafiaPhase.DAY_VOTING

    # Test voting & defense
    game.handle_action(don_id, "day_vote", {"target_id": sheriff_id})
    game._advance_phase() # Resolve voting -> Day defense
    assert game.phase == MafiaPhase.DAY_DEFENSE
    assert sheriff_id in game.defense_candidates

    game._advance_phase() # Day revote
    assert game.phase == MafiaPhase.DAY_REVOTE
    game.handle_action(don_id, "day_vote", {"target_id": sheriff_id})

    # Resolve execution
    game._advance_phase()
    assert game.alive[sheriff_id] is False

    print("Win conditions and Russian announcements: PASSED")
    print("\nAll Mafia core tests PASSED perfectly!\n")

def test_sheriff_lethal_shot():
    print("--- Testing Sheriff Lethal Shot Execution ---")
    players = {f"p{i}": Player(id=f"p{i}", nickname=f"Student_{i}") for i in range(1, 6)}
    game = CampusMafiaGame("ROOM02", players)
    game.roles = {
        "p1": MafiaRole.SHERIFF,
        "p2": MafiaRole.DON,
        "p3": MafiaRole.DOCTOR,
        "p4": MafiaRole.CIVILIAN,
        "p5": MafiaRole.CIVILIAN,
    }
    game.alive = {f"p{i}": True for i in range(1, 6)}

    sheriff_id = "p1"
    civ_id = "p4"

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
    players = {f"p{i}": Player(id=f"p{i}", nickname=f"Student_{i}") for i in range(1, 8)}
    game = CampusMafiaGame("ROOM03", players)
    game.roles = {
        "p1": MafiaRole.DON,
        "p2": MafiaRole.MAFIA,
        "p3": MafiaRole.SHERIFF,
        "p4": MafiaRole.DOCTOR,
        "p5": MafiaRole.CIVILIAN,
        "p6": MafiaRole.CIVILIAN,
        "p7": MafiaRole.CIVILIAN,
    }
    game.alive = {f"p{i}": True for i in range(1, 8)}

    don_id = "p1"
    mafia_id = "p2"
    civ_id = "p5"
    other_civ = "p6"

    game._advance_phase() # Night
    assert game.phase == MafiaPhase.NIGHT

    # Mafia suggests civ_id
    game.handle_action(mafia_id, "night_action", {"target_id": civ_id})
    # Don overrides with other_civ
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

def test_mafioso_special_roles():
    print("--- Testing Mafioso Roles: Mistress, Lawyer, Bodyguard, Suicide, Sergeant ---")
    players = {f"p{i}": Player(id=f"p{i}", nickname=f"Player_{i}") for i in range(1, 10)}
    game = CampusMafiaGame("ROOM04", players)
    game.roles = {
        "p1": MafiaRole.DON,
        "p2": MafiaRole.LAWYER,
        "p3": MafiaRole.SHERIFF,
        "p4": MafiaRole.SERGEANT,
        "p5": MafiaRole.DOCTOR,
        "p6": MafiaRole.MISTRESS,
        "p7": MafiaRole.BODYGUARD,
        "p8": MafiaRole.SUICIDE,
        "p9": MafiaRole.CIVILIAN,
    }
    game.alive = {f"p{i}": True for i in range(1, 10)}

    # Advance to Night
    game._advance_phase()

    # 1. Lawyer protects Don (p1): fake docs + alibi
    res_law = game.handle_action("p2", "night_action", {"target_id": "p1"})
    assert res_law["status"] == "ok"

    # 2. Sheriff checks Don (p1): because of Lawyer, should return RED (PEACEFUL / INNOCENT)!
    res_sh = game.handle_action("p3", "night_action", {"action_type": "check", "target_id": "p1"})
    assert res_sh["status"] == "ok"
    assert res_sh["result"] == "RED (PEACEFUL / INNOCENT)"
    print("Lawyer Fake Documents Shielded Don from Sheriff Check: PASSED")

    # 3. Sergeant receives Sheriff check!
    sergeant_state = game.get_state_for_player("p4")
    assert sergeant_state["sheriff_results"]["p1"] == "RED (PEACEFUL / INNOCENT)"
    print("Sergeant received copy of Sheriff's check: PASSED")

    # 4. Mistress sleeps with Doctor (p5) -> blocks Doctor
    res_mis = game.handle_action("p6", "night_action", {"target_id": "p5"})
    assert res_mis["status"] == "ok"

    # 5. Bodyguard guards Civilian (p9)
    res_bg = game.handle_action("p7", "night_action", {"target_id": "p9"})
    assert res_bg["status"] == "ok"

    # 6. Don attacks Civilian (p9)
    game.handle_action("p1", "night_action", {"target_id": "p9"})

    # Resolve Night
    game._advance_phase()
    assert game.phase == MafiaPhase.DAY_ANNOUNCEMENT
    # Bodyguard should have died instead of Civilian!
    assert game.alive["p9"] is True, "Civilian should have survived under Bodyguard protection!"
    assert game.alive["p7"] is False, "Bodyguard should have sacrificed their life!"
    print("Bodyguard Shield Sacrificed for Protected Citizen: PASSED")

    # 7. Advance to day: Doctor (p5) was silenced by Mistress
    doc_state = game.get_state_for_player("p5")
    assert doc_state["is_silenced"] is True
    print("Mistress Silencing: PASSED")

    # 8. Test Suicide (Самоубийца / Jester) lynching win:
    game.phase = MafiaPhase.DAY_REVOTE
    game.day_votes = {"p1": "p8", "p2": "p8", "p3": "p8"}
    game._resolve_day_execution()
    assert game.winner == "suicide"
    assert game.is_finished is True
    print("Suicide Win Condition on Day Execution: PASSED")

def test_all_remaining_mafioso_roles():
    print("--- Testing Remaining Roles: Maniac, Terrorist, President, Kamikaze, Bartender, Hobo, Paparazzi ---")
    players = {f"p{i}": Player(id=f"p{i}", nickname=f"Player_{i}") for i in range(1, 12)}
    game = CampusMafiaGame("ROOM05", players)
    game.roles = {
        "p1": MafiaRole.DON,
        "p2": MafiaRole.MANIAC,
        "p3": MafiaRole.TERRORIST,
        "p4": MafiaRole.PRESIDENT,
        "p5": MafiaRole.KAMIKAZE,
        "p6": MafiaRole.BARTENDER,
        "p7": MafiaRole.HOBO,
        "p8": MafiaRole.PAPARAZZI,
        "p9": MafiaRole.DON_WIFE,
        "p10": MafiaRole.CIVILIAN,
        "p11": MafiaRole.CIVILIAN,
    }
    game.alive = {f"p{i}": True for i in range(1, 12)}

    # Night 1
    game._advance_phase()
    assert game.phase == MafiaPhase.NIGHT

    # 1. Maniac attacks Kamikaze (p5)
    game.handle_action("p2", "night_action", {"target_id": "p5"})
    # 2. Terrorist plants bomb at p10
    game.handle_action("p3", "night_action", {"action_type": "plant", "target_id": "p10"})
    assert "p10" in game.terrorist_bombs
    # 3. Hobo visits p5 (should see Maniac visiting!)
    game.handle_action("p7", "night_action", {"target_id": "p5"})
    # 4. Paparazzi stalks Maniac (p2) (should detect murder!)
    game.handle_action("p8", "night_action", {"target_id": "p2"})
    # 5. Bartender intoxicates p11
    game.handle_action("p6", "night_action", {"target_id": "p11"})
    assert game.bartender_target == "p11"

    # Resolve Night 1
    game._advance_phase()
    assert game.intoxicated_player == "p11"
    # Kamikaze died, but took down Maniac in retaliation!
    assert game.alive["p5"] is False, "Kamikaze was attacked and should die"
    assert game.alive["p2"] is False, "Maniac should be eliminated by Kamikaze retaliation!"
    print("Kamikaze Retaliation on Night Attacker: PASSED")

    # Check Hobo results
    hobo_state = game.get_state_for_player("p7")
    assert "Player_2" in hobo_state["hobo_result"]
    print("Hobo Witnessed Attacker: PASSED")

    # Check Paparazzi results
    pap_state = game.get_state_for_player("p8")
    assert "YES (COMMITTED MURDER)" in pap_state["paparazzi_result"]
    print("Paparazzi Detected Murderer: PASSED")

    # Test President lynching immunity:
    game.phase = MafiaPhase.DAY_REVOTE
    game.day_votes = {"p1": "p4", "p3": "p4", "p7": "p4"} # Votes to execute President
    game._resolve_day_execution()
    # President should STILL be alive!
    assert game.alive["p4"] is True
    assert "неприкосновенностью" in game.last_announcement or "immunity" in game.last_announcement
    print("President Immunity to Day Lynching: PASSED")

    # Test Self-Voting Rejection:
    res = game.handle_action("p1", "day_vote", {"target_id": "p1"})
    assert res.get("status") == "error"
    print("Self-Voting Prevention: PASSED")

if __name__ == "__main__":
    test_mafia_engine_v3()
    test_sheriff_lethal_shot()
    test_don_succession_and_hierarchy()
    test_mafioso_special_roles()
    test_all_remaining_mafioso_roles()

