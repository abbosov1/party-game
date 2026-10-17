import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  Modal,
  Alert,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { FontAwesome5, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { MafiaGameState, Player, MafiaRole } from '../types';
import { Avatar } from '../components/Avatar';
import { RoleBadge } from '../components/RoleBadge';
import { InGameVoiceHUD } from '../components/InGameVoiceHUD';
import { VoiceModerationModal } from '../components/VoiceModerationModal';
import { VoiceSpeakingWaves } from '../components/VoiceSpeakingWaves';
import { wsService } from '../services/websocket';
import { voiceService, VoiceState } from '../services/voice';

interface MafiaGameScreenProps {
  gameState: MafiaGameState;
  myPlayerId: string;
  isHost: boolean;
  roomCode?: string;
  serverHost?: string;
  serverPort?: string;
}

export const MafiaGameScreen: React.FC<MafiaGameScreenProps> = ({
  gameState,
  myPlayerId,
  isHost,
  roomCode = 'MAFIA',
  serverHost = 'localhost',
  serverPort = '8001',
}) => {
  const [selectedTarget, setSelectedTarget] = useState<string | null>(null);
  const [investigatorSelectedTarget, setInvestigatorSelectedTarget] = useState<Player | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [lastWordsDraft, setLastWordsDraft] = useState('');
  const [showChatModal, setShowChatModal] = useState(false);
  const [showModerationModal, setShowModerationModal] = useState(false);
  const [lastPhase, setLastPhase] = useState<string>('');
  const [voiceState, setVoiceState] = useState<VoiceState>(voiceService.getState());

  useEffect(() => {
    return voiceService.subscribe(setVoiceState);
  }, []);

  // Haptic feedback on phase transitions
  useEffect(() => {
    if (gameState.phase !== lastPhase) {
      setLastPhase(gameState.phase);
      setSelectedTarget(null);
      setInvestigatorSelectedTarget(null);

      try {
        if (gameState.phase === 'night') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        } else if (gameState.phase === 'day_announcement' || gameState.phase === 'last_word_day') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        } else {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        }
      } catch (e) {}
    }
  }, [gameState.phase]);

  // Sync initial last words draft if player is the author
  useEffect(() => {
    if (gameState.is_last_words_author && gameState.my_last_words !== undefined) {
      setLastWordsDraft(gameState.my_last_words || '');
    }
  }, [gameState.is_last_words_author, gameState.my_last_words]);

  const sendAction = (action: string, payload: Record<string, any> = {}) => {
    wsService.send({
      type: 'game_action',
      action,
      payload,
    });
  };

  const handleSendChat = () => {
    if (!chatInput.trim()) return;
    sendAction('send_chat', { message: chatInput.trim() });
    setChatInput('');
  };

  const handleSaveLastWords = (revealNow: boolean) => {
    if (!lastWordsDraft.trim()) {
      Alert.alert('Empty Message', 'Please enter your last words before sending.');
      return;
    }
    sendAction('submit_last_words', {
      text: lastWordsDraft.trim(),
      reveal_now: revealNow,
    });
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {}
    if (revealNow) {
      Alert.alert('Revealed!', 'Your final words have been published to the main chat.');
    } else {
      Alert.alert('Saved!', 'Your draft is saved. It will be revealed when the 60s countdown expires.');
    }
  };

  const handleReturnToLobby = () => {
    wsService.send({ type: 'reset_game' });
  };

  const isAlive = gameState.is_alive;
  const alivePlayers = gameState.players.filter((p) => p.is_alive);
  const myPlayer = gameState.players.find((p) => p.id === myPlayerId);
  const myNickname = myPlayer?.nickname || 'Player';

  // Phase Metadata in English
  const getPhaseMeta = () => {
    switch (gameState.phase) {
      case 'role_reveal':
        return {
          step: 'STEP 1',
          title: 'ROLE REVEAL',
          color: '#6366f1',
          icon: 'eye',
          desc: 'Memorize your identity and game objectives',
        };
      case 'night':
        return {
          step: 'STEP 2',
          title: 'NIGHT ACTIONS',
          color: '#38bdf8',
          icon: 'moon',
          desc: 'Active roles act simultaneously on their screens',
        };
      case 'day_announcement':
        return {
          step: 'STEP 3',
          title: 'MORNING REPORT',
          color: '#ef4444',
          icon: 'newspaper',
          desc: 'Summary of nocturnal events',
        };
      case 'last_word_night':
        return {
          step: 'STEP 4',
          title: "NIGHT VICTIM'S LAST WORDS",
          color: '#dc2626',
          icon: 'microphone',
          desc: '60 seconds for the casualty to draft their final message',
        };
      case 'day_discussion':
        return {
          step: 'STEP 5',
          title: 'DAY DEBATES',
          color: '#f59e0b',
          icon: 'comments',
          desc: 'Open discussion. Look for contradictions and suspicious claims!',
        };
      case 'day_voting':
        return {
          step: 'STEP 6',
          title: 'VOTING & ACCUSATIONS',
          color: '#ec4899',
          icon: 'gavel',
          desc: 'Tap a suspect to nominate them for the city court',
        };
      case 'day_defense':
        return {
          step: 'STEP 7',
          title: 'CANDIDATE DEFENSE',
          color: '#eab308',
          icon: 'shield-alt',
          desc: 'The accused player delivers their defense speech',
        };
      case 'day_revote':
        return {
          step: 'STEP 8',
          title: 'EXECUTION VERDICT',
          color: '#b91c1c',
          icon: 'skull',
          desc: 'Final court vote: confirm execution',
        };
      case 'last_word_day':
        return {
          step: 'STEP 9',
          title: "EXECUTED PLAYER'S LAST WORDS",
          color: '#7c3aed',
          icon: 'microphone-alt',
          desc: 'The executed player bids farewell to the players',
        };
      case 'game_over':
        return {
          step: 'STEP 10',
          title: 'MATCH RESULTS',
          color: '#10b981',
          icon: 'trophy',
          desc: 'Final statistics and complete role reveals',
        };
      default:
        return {
          step: '',
          title: 'MAFIA ONLINE',
          color: '#ffffff',
          icon: 'gamepad',
          desc: '',
        };
    }
  };

  const meta = getPhaseMeta();

  return (
    <View style={styles.container}>
      {/* 1. PERSISTENT ROLE VISIBILITY (Rule 1) */}
      <RoleBadge role={gameState.my_role} size="banner" />

      {/* 2. Top Phase Info Bar */}
      <View style={styles.topHud}>
        <View style={styles.phaseInfo}>
          <Text style={styles.phaseStep}>{meta.step}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <FontAwesome5 name={meta.icon as any} size={13} color={meta.color} />
            <Text style={[styles.phaseTitle, { color: meta.color }]}>{meta.title}</Text>
          </View>
        </View>

        <View style={styles.timerPill}>
          <Ionicons name="timer-outline" size={15} color="#fbbf24" />
          <Text style={styles.timerText}>{gameState.time_left}s</Text>
        </View>

        {/* Clean Chat Toggle Button (No non-functional voice buttons) */}
        <TouchableOpacity
          style={styles.chatToggleBtn}
          onPress={() => setShowChatModal(true)}
        >
          <Ionicons name="chatbubbles" size={16} color="#c084fc" />
          <Text style={styles.chatToggleText}>CHAT</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* ================= STEP 1: ROLE REVEAL (10s) ================= */}
        {gameState.phase === 'role_reveal' && (
          <View style={styles.centerCard}>
            <Text style={styles.subtext}>ROLE ASSIGNMENT (10 SECONDS)</Text>
            <RoleBadge role={gameState.my_role} size="large" showDescription={true} />

            {/* Show Mafia Teammates to each other */}
            {(gameState.my_role === 'mafia' || gameState.my_role === 'don') && (
              <View style={styles.teammatesBox}>
                <Text style={styles.teammatesTitle}>YOUR MAFIA SYNDICATE:</Text>
                {gameState.players
                  .filter((p) => (p.role === 'mafia' || p.role === 'don') && p.id !== myPlayerId)
                  .map((t) => (
                    <Text key={t.id} style={styles.teammateName}>
                      🕵️ {t.nickname} ({t.role === 'don' ? 'Don (Leader)' : 'Mafia Operative'})
                    </Text>
                  ))}
                {gameState.players.filter((p) => (p.role === 'mafia' || p.role === 'don') && p.id !== myPlayerId).length === 0 && (
                  <Text style={styles.teammateName}>👑 You are the lone Mafia Don!</Text>
                )}

                {/* SECRET MAFIA VOICE RADIO CALLOUT */}
                <View style={styles.mafiaVoiceCallout}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <Ionicons name="radio" size={16} color="#ef4444" />
                    <Text style={styles.mafiaVoiceCalloutTitle}>SECRET MAFIA VOICE RADIO</Text>
                  </View>
                  <Text style={styles.mafiaVoiceCalloutDesc}>
                    If you want to coordinate your night hits without anyone knowing, switch to the{' '}
                    <Text style={{ color: '#ef4444', fontWeight: '800' }}>TEAM</Text> voice channel. Innocent town members will NEVER hear your conversations!
                  </Text>
                  {voiceState.channel !== 'team' ? (
                    <TouchableOpacity
                      style={styles.switchTeamBtn}
                      onPress={() => {
                        try {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                        } catch (e) {}
                        voiceService.setChannel('team');
                      }}
                    >
                      <Ionicons name="radio-outline" size={14} color="#ffffff" />
                      <Text style={styles.switchTeamBtnText}>SWITCH TO TEAM VOICE NOW</Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={styles.teamActiveBadge}>
                      <Ionicons name="shield-checkmark" size={14} color="#10b981" />
                      <Text style={styles.teamActiveBadgeText}>SECURE MAFIA RADIO ACTIVE (TEAM)</Text>
                    </View>
                  )}
                </View>
              </View>
            )}
            <Text style={styles.autoAdvanceHint}>Game starts automatically in {gameState.time_left}s...</Text>
          </View>
        )}

        {/* ================= STEP 2: NIGHT PHASE (20s) ================= */}
        {gameState.phase === 'night' && (
          <View>
            <View style={styles.nightBanner}>
              <FontAwesome5 name="moon" size={26} color="#38bdf8" />
              <Text style={styles.nightBannerTitle}>NIGHT HAS FALLEN...</Text>
              <Text style={styles.nightBannerDesc}>
                Keep your phone screen close. Active roles make decisions simultaneously.
              </Text>
            </View>

            {/* If player is dead */}
            {!isAlive && (
              <View style={styles.graveyardCard}>
                <MaterialCommunityIcons name="ghost" size={28} color="#c084fc" />
                <Text style={styles.graveyardTitle}>You are in the Graveyard</Text>
                <Text style={styles.graveyardDesc}>
                  Living players cannot see your messages. Chat with fellow fallen spirits in Graveyard Chat!
                </Text>
              </View>
            )}

            {/* 1. MAFIA or DON: Choose kill target & Secret Voice Radio */}
            {isAlive && (gameState.my_role === 'mafia' || gameState.my_role === 'don') && (
              <View>
                {/* Secret Voice Callout */}
                <View style={styles.nightVoiceCallout}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons name="radio" size={16} color="#ef4444" />
                      <Text style={styles.nightVoiceCalloutTitle}>MAFIA SECRET FREQUENCY</Text>
                    </View>
                    <View style={[styles.channelStatusPill, voiceState.channel === 'team' ? styles.channelStatusTeam : styles.channelStatusAll]}>
                      <Text style={[styles.channelStatusText, voiceState.channel === 'team' ? styles.channelStatusTextTeam : styles.channelStatusTextAll]}>
                        {voiceState.channel === 'team' ? 'TEAM (PRIVATE)' : 'ALL (PUBLIC)'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.nightVoiceCalloutDesc}>
                    {voiceState.channel === 'team'
                      ? '🔒 Protected channel: Only living Mafia syndicate members hear your voice.'
                      : '⚠️ Warning: You are on ALL CHAT! Switch to TEAM so town members do not hear your plan.'}
                  </Text>
                  {voiceState.channel !== 'team' && (
                    <TouchableOpacity
                      style={styles.switchTeamSmallBtn}
                      onPress={() => {
                        try {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                        } catch (e) {}
                        voiceService.setChannel('team');
                      }}
                    >
                      <Ionicons name="radio-outline" size={14} color="#ffffff" />
                      <Text style={styles.switchTeamSmallBtnText}>SWITCH TO SECRET TEAM VOICE</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {/* Night Hit Action Card */}
                <View style={styles.actionCard}>
                  {gameState.my_role === 'don' ? (
                    <View style={{ marginBottom: 12, alignItems: 'center' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={styles.donCrown}>👑</Text>
                        <Text style={[styles.actionPrompt, { color: '#fbbf24', marginBottom: 0 }]}>
                          MAFIA NIGHT HIT (DON'S DECISIVE STRIKE)
                        </Text>
                      </View>
                      <Text style={styles.donSubtitle}>
                        You are the Mafia Don. Your victim selection determines tonight's kill!
                      </Text>
                    </View>
                  ) : (
                    <View style={{ marginBottom: 12, alignItems: 'center' }}>
                      <Text style={[styles.actionPrompt, { color: '#ef4444', marginBottom: 2 }]}>
                        MAFIA NIGHT HIT (SUGGEST TARGET)
                      </Text>
                      <Text style={styles.donSubtitle}>
                        {gameState.is_don_alive && gameState.don_nickname
                          ? `Don ${gameState.don_nickname} decides the kill. Suggest a victim or talk via TEAM voice!`
                          : 'Suggest an assassination target for the syndicate!'}
                      </Text>
                      {gameState.is_don_alive && gameState.don_victim_target && (
                        <View style={styles.donTargetIndicator}>
                          <Text style={styles.donTargetIndicatorText}>
                            👑 Don's Current Target:{' '}
                            {gameState.players.find((p) => p.id === gameState.don_victim_target)?.nickname || 'Selected'}
                          </Text>
                        </View>
                      )}
                    </View>
                  )}

                  <View style={styles.targetGrid}>
                    {alivePlayers
                      .filter((p) => p.role !== 'mafia' && p.role !== 'don')
                      .map((target) => {
                        const isSelected = selectedTarget === target.id;
                        const isDonTarget = gameState.don_victim_target === target.id;
                        return (
                          <TouchableOpacity
                            key={target.id}
                            style={[
                              styles.targetBtn,
                              isSelected && styles.targetBtnMafiaSelected,
                              isDonTarget && !isSelected && styles.targetBtnDonSelected,
                            ]}
                            onPress={() => {
                              setSelectedTarget(target.id);
                              sendAction('night_action', { action_type: 'kill', target_id: target.id });
                            }}
                          >
                            <Avatar
                              name={target.nickname}
                              color={target.avatar_color}
                              size={40}
                              isSpeaking={voiceState.speakingPlayerIds.includes(target.id)}
                              isMutedLocally={voiceState.localMutedPlayerIds.includes(target.id)}
                            />
                            <Text style={styles.targetName}>{target.nickname}</Text>
                            {isSelected && (
                              <Text style={styles.selectedTag}>
                                {gameState.my_role === 'don' ? '👑 TARGET LOCKED' : 'SUGGESTED'}
                              </Text>
                            )}
                            {isDonTarget && !isSelected && (
                              <Text style={styles.donTargetTag}>👑 DON'S CHOICE</Text>
                            )}
                          </TouchableOpacity>
                        );
                      })}
                  </View>

                  {/* DON SPECIAL ACTION: Search for Komissar (Sheriff) */}
                  {gameState.my_role === 'don' && (
                    <View style={{ marginTop: 16 }}>
                      <Text style={[styles.actionPrompt, { color: '#fbbf24' }]}>
                        DON ABILITY: SEARCH FOR KOMISSAR (SHERIFF)
                      </Text>
                      <View style={styles.targetGrid}>
                        {alivePlayers
                          .filter((p) => p.id !== myPlayerId)
                          .map((target) => {
                            const donRes = gameState.don_results?.[target.id];
                            return (
                              <TouchableOpacity
                                key={target.id}
                                style={styles.donSearchBtn}
                                onPress={() => {
                                  sendAction('night_action', {
                                    action_type: 'don_search',
                                    target_id: target.id,
                                  });
                                }}
                              >
                                <Text style={styles.donSearchName}>{target.nickname}</Text>
                                {donRes ? (
                                  <Text
                                    style={[
                                      styles.investigationResult,
                                      { color: donRes === 'SHERIFF' ? '#10b981' : '#94a3b8' },
                                    ]}
                                  >
                                    {donRes === 'SHERIFF' ? 'KOMISSAR!' : 'NOT KOMISSAR'}
                                  </Text>
                                ) : (
                                  <Text style={styles.donSearchAction}>Inspect</Text>
                                )}
                              </TouchableOpacity>
                            );
                          })}
                      </View>
                    </View>
                  )}
                </View>
              </View>
            )}

            {/* 2. KOMISSAR (SHERIFF) 2-STEP WORKFLOW */}
            {isAlive && gameState.my_role === 'sheriff' && (
              <View style={styles.actionCard}>
                {gameState.sheriff_action ? (
                  /* LOCKED STATE: Action already submitted for tonight */
                  <View style={styles.investigatorLockedBox}>
                    <Ionicons name="lock-closed" size={24} color="#10b981" />
                    <Text style={styles.investigatorLockedTitle}>NIGHT ACTION LOCKED</Text>
                    {gameState.sheriff_action.type === 'kill' ? (
                      <View style={{ alignItems: 'center', marginTop: 6 }}>
                        <Text style={styles.lockedTargetText}>
                          🎯 Target Marked for Lethal Strike:{' '}
                          <Text style={{ fontWeight: '800', color: '#ef4444' }}>
                            {gameState.sheriff_action.target_name || 'Suspect'}
                          </Text>
                        </Text>
                        <Text style={styles.lockedDetailDesc}>
                          Your lethal shot is locked in! This player will be eliminated at dawn, exactly like a Mafia hit.
                        </Text>
                      </View>
                    ) : (
                      <View style={{ alignItems: 'center', marginTop: 6 }}>
                        <Text style={styles.lockedTargetText}>
                          🔍 Investigated Suspect:{' '}
                          <Text style={{ fontWeight: '800', color: '#38bdf8' }}>
                            {gameState.sheriff_action.target_name || 'Suspect'}
                          </Text>
                        </Text>
                        <Text
                          style={[
                            styles.lockedResultBadge,
                            {
                              backgroundColor: gameState.sheriff_action.result?.includes('BLACK')
                                ? '#450a0a'
                                : '#064e3b',
                              color: gameState.sheriff_action.result?.includes('BLACK')
                                ? '#ef4444'
                                : '#10b981',
                            },
                          ]}
                        >
                          Alignment: {gameState.sheriff_action.result}
                        </Text>
                      </View>
                    )}
                    <Text style={styles.lockedFooterHint}>
                      Your choice is locked. You cannot select or act on anyone else tonight.
                    </Text>
                  </View>
                ) : (
                  /* ACTIVE SELECTION: Choose only 1 player */
                  <>
                    <Text style={styles.actionPrompt}>KOMISSAR ACTION (SELECT 1 SUSPECT):</Text>
                    <Text style={styles.docRules}>
                      Select only one player to either investigate their alignment or fire your lethal shot.
                    </Text>

                    <View style={styles.targetGrid}>
                      {alivePlayers
                        .filter((p) => p.id !== myPlayerId)
                        .map((target) => {
                          const isSelected = investigatorSelectedTarget?.id === target.id;
                          const checkResult = gameState.sheriff_results?.[target.id];

                          return (
                            <TouchableOpacity
                              key={target.id}
                              style={[styles.targetBtn, isSelected && styles.targetBtnSheriff]}
                              onPress={() => setInvestigatorSelectedTarget(target)}
                            >
                              <Avatar
                                name={target.nickname}
                                color={target.avatar_color}
                                size={38}
                                isSpeaking={voiceState.speakingPlayerIds.includes(target.id)}
                                isMutedLocally={voiceState.localMutedPlayerIds.includes(target.id)}
                              />
                              <Text style={styles.targetName}>{target.nickname}</Text>

                              {checkResult ? (
                                <Text
                                  style={[
                                    styles.investigationResult,
                                    { color: checkResult.includes('BLACK') ? '#ef4444' : '#10b981' },
                                  ]}
                                >
                                  {checkResult}
                                </Text>
                              ) : isSelected ? (
                                <Text style={styles.selectedTag}>SELECTED</Text>
                              ) : null}
                            </TouchableOpacity>
                          );
                        })}
                    </View>

                    {/* 2-STEP ACTION CARD: Appears only AFTER selecting a player */}
                    {investigatorSelectedTarget && (
                      <View style={styles.investigatorActionBox}>
                        <Text style={styles.actionPrompt}>
                          SUSPECT: {investigatorSelectedTarget.nickname}
                        </Text>
                        <Text style={styles.subtext}>CHOOSE ONLY ONE ACTION FOR TONIGHT:</Text>

                        <View style={styles.investigatorChoiceRow}>
                          {/* Option A: Investigate Alignment */}
                          <TouchableOpacity
                            style={styles.optionABtn}
                            onPress={() => {
                              sendAction('night_action', {
                                action_type: 'check',
                                target_id: investigatorSelectedTarget.id,
                              });
                              setInvestigatorSelectedTarget(null);
                            }}
                          >
                            <Ionicons name="search" size={16} color="#ffffff" />
                            <Text style={styles.optionBtnTitle}>OPTION A: INVESTIGATE</Text>
                            <Text style={styles.optionBtnDesc}>Check Red (Civilian) or Black (Mafia)</Text>
                          </TouchableOpacity>

                          {/* Option B: Execute Suspect */}
                          <TouchableOpacity
                            style={styles.optionBBtn}
                            onPress={() => {
                              Alert.alert(
                                "Komissar's Lethal Shot",
                                `Are you certain you want to shoot ${investigatorSelectedTarget.nickname}? This player will be eliminated at dawn, exactly like a Mafia hit!`,
                                [
                                  { text: 'Cancel', style: 'cancel' },
                                  {
                                    text: 'SHOOT & ELIMINATE',
                                    style: 'destructive',
                                    onPress: () => {
                                      sendAction('night_action', {
                                        action_type: 'kill',
                                        target_id: investigatorSelectedTarget.id,
                                      });
                                      setInvestigatorSelectedTarget(null);
                                    },
                                  },
                                ]
                              );
                            }}
                          >
                            <FontAwesome5 name="crosshairs" size={15} color="#ffffff" />
                            <Text style={styles.optionBtnTitle}>OPTION B: SHOOT</Text>
                            <Text style={styles.optionBtnDesc}>Eliminate suspect at dawn</Text>
                          </TouchableOpacity>
                        </View>

                        <TouchableOpacity
                          style={styles.cancelSelectionBtn}
                          onPress={() => setInvestigatorSelectedTarget(null)}
                        >
                          <Text style={styles.cancelSelectionText}>Cancel / Choose Another Player</Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </>
                )}
              </View>
            )}

            {/* 3. DOCTOR: Heals one player */}
            {isAlive && gameState.my_role === 'doctor' && (
              <View style={styles.actionCard}>
                <Text style={styles.actionPrompt}>DOCTOR'S PROTECTION:</Text>
                <Text style={styles.docRules}>
                  Self-heal limit: 1 time per game ({gameState.doctor_self_heals_used || 0}/1 used). Cannot heal the same player consecutive nights.
                </Text>
                <View style={styles.targetGrid}>
                  {alivePlayers.map((target) => {
                    const isSelected = selectedTarget === target.id;
                    const isSelf = target.id === myPlayerId;
                    const cannotHealSelf = isSelf && (gameState.doctor_self_heals_used || 0) >= 1;
                    const isLastTarget = target.id === gameState.last_doctor_target;

                    return (
                      <TouchableOpacity
                        key={target.id}
                        disabled={cannotHealSelf || isLastTarget}
                        style={[
                          styles.targetBtn,
                          isSelected && styles.targetBtnDoctorSelected,
                          (cannotHealSelf || isLastTarget) && { opacity: 0.35 },
                        ]}
                        onPress={() => {
                          setSelectedTarget(target.id);
                          sendAction('night_action', { action_type: 'heal', target_id: target.id });
                        }}
                      >
                        <Avatar
                          name={target.nickname}
                          color={target.avatar_color}
                          size={40}
                          isSpeaking={voiceState.speakingPlayerIds.includes(target.id)}
                          isMutedLocally={voiceState.localMutedPlayerIds.includes(target.id)}
                        />
                        <Text style={styles.targetName}>
                          {target.nickname} {isSelf && '(You)'}
                        </Text>
                        {isLastTarget ? (
                          <Text style={styles.disabledReason}>Protected last night</Text>
                        ) : cannotHealSelf ? (
                          <Text style={styles.disabledReason}>Self-heal limit reached</Text>
                        ) : isSelected ? (
                          <Text style={styles.selectedTag}>SHIELDED</Text>
                        ) : null}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* 4. CIVILIAN OR JESTER DURING NIGHT */}
            {isAlive && (gameState.my_role === 'civilian' || gameState.my_role === 'jester') && (
              <View style={styles.actionCard}>
                <FontAwesome5 name="bed" size={32} color="#64748b" style={{ alignSelf: 'center', marginBottom: 12 }} />
                <Text style={styles.sleepingTitle}>You are sleeping peacefully...</Text>
                <Text style={styles.sleepingDesc}>
                  Undercover operations are underway. Listen closely for any whispers and prepare your arguments for morning debates!
                </Text>
              </View>
            )}
          </View>
        )}

        {/* ================= STEP 3: DAY ANNOUNCEMENT (15s) ================= */}
        {gameState.phase === 'day_announcement' && (
          <View style={styles.centerCard}>
            <FontAwesome5 name="newspaper" size={48} color="#ef4444" style={{ marginBottom: 16 }} />
            <Text style={styles.headlineLabel}>MORNING REPORT</Text>
            <Text style={styles.headlineText}>{gameState.announcement}</Text>
          </View>
        )}

        {/* ================= STEP 4 & 9: LAST WORDS FEATURE (60s) (Requirement 1) ================= */}
        {(gameState.phase === 'last_word_night' || gameState.phase === 'last_word_day') && (
          <View style={styles.centerCard}>
            <MaterialCommunityIcons name="microphone-message" size={48} color="#f87171" style={{ marginBottom: 12 }} />
            <Text style={styles.headlineLabel}>FINAL WORDS WINDOW (60 SECONDS)</Text>

            {/* IF YOU ARE THE CASUALTY: TYPE YOUR HIDDEN LAST WORDS */}
            {gameState.is_last_words_author ? (
              <View style={styles.lastWordsAuthorBox}>
                <Text style={styles.lastWordsPrompt}>
                  Draft your final message to the players. Other players cannot see this until the countdown ends or you tap 'Submit & Reveal'.
                </Text>

                <TextInput
                  style={styles.lastWordsInput}
                  value={lastWordsDraft}
                  onChangeText={setLastWordsDraft}
                  placeholder="Leave your final suspicions, clues, or farewell..."
                  placeholderTextColor="#64748b"
                  multiline={true}
                  numberOfLines={4}
                  maxLength={250}
                />

                <View style={styles.lastWordsBtnRow}>
                  <TouchableOpacity
                    style={styles.saveDraftBtn}
                    onPress={() => handleSaveLastWords(false)}
                  >
                    <Ionicons name="save-outline" size={16} color="#38bdf8" />
                    <Text style={styles.saveDraftText}>Save Draft</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.revealNowBtn}
                    onPress={() => handleSaveLastWords(true)}
                  >
                    <Ionicons name="send" size={16} color="#ffffff" />
                    <Text style={styles.revealNowText}>SUBMIT & REVEAL NOW</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              /* IF YOU ARE ANOTHER LIVING PLAYER: MESSAGE IS CONFIDENTIAL UNTIL TIME EXPIRES */
              <View style={styles.lastWordsWaitingBox}>
                <Ionicons name="lock-closed" size={32} color="#fbbf24" style={{ marginBottom: 8 }} />
                <Text style={styles.lastWordsWaitingTitle}>
                  {gameState.last_words_author_name || 'The casualty'} is writing their final message...
                </Text>
                <Text style={styles.lastWordsWaitingDesc}>
                  Their message is confidential and will be revealed to the room when the 60-second timer expires.
                </Text>
              </View>
            )}
          </View>
        )}

        {/* ================= STEP 5: DAY DISCUSSION (20s) ================= */}
        {gameState.phase === 'day_discussion' && (
          <View>
            <View style={styles.discussionCard}>
              <FontAwesome5 name="comments" size={26} color="#f59e0b" />
              <Text style={styles.discussionTitle}>DAY DEBATES (20 SECONDS)</Text>
              <Text style={styles.discussionDesc}>
                Discuss suspicions with players in voice & text chat. Prepare your nominations!
              </Text>
            </View>

            <Text style={styles.rosterTitle}>LIVING PLAYERS ({alivePlayers.length})</Text>
            <View style={styles.targetGrid}>
              {alivePlayers.map((player) => (
                <View key={player.id} style={styles.playerCardStatic}>
                  <Avatar
                    name={player.nickname}
                    color={player.avatar_color}
                    size={44}
                    isSpeaking={voiceState.speakingPlayerIds.includes(player.id)}
                    isMutedLocally={voiceState.localMutedPlayerIds.includes(player.id)}
                  />
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Text style={styles.targetName}>{player.nickname}</Text>
                    <VoiceSpeakingWaves
                      isSpeaking={voiceState.speakingPlayerIds.includes(player.id)}
                      size="small"
                    />
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* ================= STEP 6: DAY VOTING (20s) ================= */}
        {gameState.phase === 'day_voting' && (
          <View>
            <Text style={styles.voteHeading}>VOTING: NOMINATE A SUSPECT</Text>
            <Text style={styles.voteSubheading}>
              Tap a candidate to nominate them for court (20s)
            </Text>

            {isAlive ? (
              <View style={styles.targetGrid}>
                {alivePlayers.map((target) => {
                  const isSelected = selectedTarget === target.id;
                  const votesCount = Object.values(gameState.day_votes || {}).filter(
                    (tid) => tid === target.id
                  ).length;

                  return (
                    <TouchableOpacity
                      key={target.id}
                      style={[styles.voteTargetBtn, isSelected && styles.voteTargetSelected]}
                      onPress={() => {
                        setSelectedTarget(target.id);
                        sendAction('day_vote', { target_id: target.id });
                      }}
                    >
                      <Avatar
                        name={target.nickname}
                        color={target.avatar_color}
                        size={42}
                        isSpeaking={voiceState.speakingPlayerIds.includes(target.id)}
                        isMutedLocally={voiceState.localMutedPlayerIds.includes(target.id)}
                      />
                      <Text style={styles.targetName}>{target.nickname}</Text>
                      {votesCount > 0 && (
                        <View style={styles.voteBadge}>
                          <Text style={styles.voteBadgeText}>{votesCount} votes</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}

                {/* Skip vote */}
                <TouchableOpacity
                  style={[
                    styles.voteTargetBtn,
                    selectedTarget === 'skip' && styles.voteTargetSelected,
                  ]}
                  onPress={() => {
                    setSelectedTarget('skip');
                    sendAction('day_vote', { target_id: 'skip' });
                  }}
                >
                  <FontAwesome5 name="ban" size={22} color="#94a3b8" />
                  <Text style={styles.targetName}>Abstain / Skip</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.graveyardCard}>
                <Text style={styles.graveyardDesc}>
                  You have been eliminated and cannot vote in tribunal proceedings.
                </Text>
              </View>
            )}
          </View>
        )}

        {/* ================= STEP 7: DEFENSE (20s) ================= */}
        {gameState.phase === 'day_defense' && (
          <View style={styles.centerCard}>
            <FontAwesome5 name="shield-alt" size={44} color="#eab308" style={{ marginBottom: 12 }} />
            <Text style={styles.headlineLabel}>CANDIDATE DEFENSE (20 SECONDS)</Text>
            {gameState.current_defense_player_id && (
              <View style={{ alignItems: 'center', marginVertical: 10 }}>
                {(() => {
                  const defCandidate = gameState.players.find(
                    (p) => p.id === gameState.current_defense_player_id
                  );
                  return (
                    <>
                        <Avatar
                          name={defCandidate?.nickname || '?'}
                          color={defCandidate?.avatar_color || '#fbbf24'}
                          size={60}
                          isSpeaking={defCandidate ? voiceState.speakingPlayerIds.includes(defCandidate.id) : false}
                          isMutedLocally={defCandidate ? voiceState.localMutedPlayerIds.includes(defCandidate.id) : false}
                        />
                      <Text style={styles.defenseCandidateText}>
                        Accused Player: {defCandidate?.nickname}
                      </Text>
                    </>
                  );
                })()}
              </View>
            )}
            <Text style={styles.sleepingDesc}>
              The nominated player delivers their defense to persuade the city of their innocence.
            </Text>
          </View>
        )}

        {/* ================= STEP 8: REVOTE / VERDICT (10s) ================= */}
        {gameState.phase === 'day_revote' && (
          <View>
            <Text style={styles.voteHeading}>FINAL VERDICT: CONFIRM EXECUTION</Text>
            <Text style={styles.voteSubheading}>
              Cast your decisive vote on the candidate (10 seconds)
            </Text>

            {isAlive && (
              <View style={styles.targetGrid}>
                {alivePlayers.map((target) => {
                  const isSelected = selectedTarget === target.id;
                  const votesCount = Object.values(gameState.day_votes || {}).filter(
                    (tid) => tid === target.id
                  ).length;

                  return (
                    <TouchableOpacity
                      key={target.id}
                      style={[styles.voteTargetBtn, isSelected && styles.voteTargetSelected]}
                      onPress={() => {
                        setSelectedTarget(target.id);
                        sendAction('day_vote', { target_id: target.id });
                      }}
                    >
                      <Avatar name={target.nickname} color={target.avatar_color} size={42} />
                      <Text style={styles.targetName}>{target.nickname}</Text>
                      {votesCount > 0 && (
                        <View style={styles.voteBadge}>
                          <Text style={styles.voteBadgeText}>{votesCount} votes</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        )}

        {/* ================= STEP 10: GAME OVER (20s) ================= */}
        {gameState.phase === 'game_over' && (
          <View style={styles.centerCard}>
            {/* Rule 5: Personalized Win/Loss outcome for dead players */}
            {gameState.personal_outcome === 'lost_early' ? (
              <View style={styles.lostEarlyBanner}>
                <FontAwesome5 name="skull-crossbones" size={44} color="#f87171" style={{ marginBottom: 10 }} />
                <Text style={styles.lostEarlyTitle}>YOU LOST / ELIMINATED EARLY</Text>
                <Text style={styles.lostEarlyDesc}>
                  You were eliminated during the match and did not survive until the finale. Victory is only awarded to surviving players!
                </Text>
              </View>
            ) : gameState.personal_outcome === 'won' ? (
              <View style={styles.wonBanner}>
                <FontAwesome5 name="trophy" size={48} color="#fbbf24" style={{ marginBottom: 10 }} />
                <Text style={styles.wonTitle}>VICTORY!</Text>
                <Text style={styles.wonDesc}>
                  You survived until the finale and led your team to triumph!
                </Text>
              </View>
            ) : (
              <View style={styles.lostBanner}>
                <FontAwesome5 name="times-circle" size={48} color="#ef4444" style={{ marginBottom: 10 }} />
                <Text style={styles.lostTitle}>DEFEAT</Text>
                <Text style={styles.lostDesc}>Your team suffered defeat in this match.</Text>
              </View>
            )}

            <Text style={styles.teamWinnerLabel}>
              {gameState.winner === 'mafia'
                ? 'Black Team (Mafia) Victory'
                : gameState.winner === 'jester'
                ? 'The Jester Won Alone'
                : 'Red Team (Civilians) Victory'}
            </Text>

            {/* Complete Role Roster Reveal */}
            <Text style={[styles.rosterTitle, { marginTop: 18 }]}>ALL ROLES REVEALED:</Text>
            <View style={{ width: '100%', marginVertical: 8 }}>
              {gameState.players.map((p) => (
                <View key={p.id} style={styles.roleRevealRow}>
                  <Avatar name={p.nickname} color={p.avatar_color} size={36} isDead={!p.is_alive} />
                  <Text style={styles.revealName}>{p.nickname}</Text>
                  <RoleBadge role={p.role || 'civilian'} size="small" />
                </View>
              ))}
            </View>

            {isHost && (
              <TouchableOpacity style={styles.playAgainBtn} onPress={handleReturnToLobby}>
                <Text style={styles.playAgainText}>RETURN TO LOBBY</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>

      {/* In-Game Voice HUD */}
      <View style={styles.voiceBarWrapper}>
        <InGameVoiceHUD
          myRole={gameState.my_role}
          onOpenModeration={() => setShowModerationModal(true)}
        />
      </View>

      {/* Voice Moderation & Player List Modal */}
      <VoiceModerationModal
        visible={showModerationModal}
        onClose={() => setShowModerationModal(false)}
        players={gameState.players}
        myPlayerId={myPlayerId}
        myRole={gameState.my_role}
      />

      {/* ================= CHAT MODAL (MAIN vs GRAVEYARD) ================= */}
      <Modal visible={showChatModal} animationType="slide" transparent={false}>
        <View style={styles.chatModal}>
          <View style={styles.chatHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <MaterialCommunityIcons
                name={isAlive ? 'chat-processing' : 'ghost'}
                size={22}
                color={isAlive ? '#38bdf8' : '#c084fc'}
              />
              <Text style={styles.chatTitle}>
                {isAlive ? 'MAIN CHAT (LIVING PLAYERS)' : 'GRAVEYARD CHAT (DEAD ONLY)'}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setShowChatModal(false)}>
              <Ionicons name="close" size={24} color="#ffffff" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.chatMessages}>
            {gameState.chat_messages?.map((msg, index) => (
              <View
                key={index}
                style={[
                  styles.chatMsgItem,
                  msg.is_last_words && styles.lastWordsMsgItem,
                ]}
              >
                <Text
                  style={[
                    styles.chatSender,
                    {
                      color: msg.is_last_words
                        ? '#fbbf24'
                        : msg.is_ghost
                        ? '#c084fc'
                        : '#38bdf8',
                    },
                  ]}
                >
                  {msg.sender_name}:
                </Text>
                <Text style={styles.chatMsgText}>{msg.text}</Text>
              </View>
            ))}
            {(!gameState.chat_messages || gameState.chat_messages.length === 0) && (
              <Text style={styles.noChatMsg}>
                {isAlive
                  ? 'No messages yet. Send a message to discuss suspects!'
                  : 'Fallen spirits gather here.'}
              </Text>
            )}
          </ScrollView>

          <View style={styles.chatInputRow}>
            <TextInput
              style={styles.chatTextInput}
              value={chatInput}
              onChangeText={setChatInput}
              placeholder={isAlive ? 'Message living players...' : 'Message fellow spirits...'}
              placeholderTextColor="#64748b"
            />
            <TouchableOpacity style={styles.chatSendBtn} onPress={handleSendChat}>
              <Ionicons name="send" size={17} color="#ffffff" />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#050811',
    paddingTop: 45,
  },
  topHud: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#0a0f1d',
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  phaseInfo: {
    flex: 1,
  },
  phaseStep: {
    color: '#94a3b8',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
  },
  phaseTitle: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#1e293b',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    marginHorizontal: 8,
  },
  timerText: {
    color: '#fbbf24',
    fontSize: 13,
    fontWeight: '800',
  },
  chatToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(192, 132, 252, 0.15)',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#c084fc',
  },
  chatToggleText: {
    color: '#c084fc',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 60,
  },
  centerCard: {
    backgroundColor: '#0d1527',
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  subtext: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  autoAdvanceHint: {
    color: '#64748b',
    fontSize: 12,
    marginTop: 12,
  },
  teammatesBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderRadius: 12,
    padding: 14,
    width: '100%',
    marginVertical: 12,
    borderWidth: 1,
    borderColor: '#ef4444',
  },
  teammatesTitle: {
    color: '#ef4444',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 4,
  },
  teammateName: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  mafiaVoiceCallout: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  mafiaVoiceCalloutTitle: {
    color: '#ef4444',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  mafiaVoiceCalloutDesc: {
    color: '#cbd5e1',
    fontSize: 11,
    lineHeight: 15,
    marginBottom: 8,
  },
  switchTeamBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ef4444',
    paddingVertical: 8,
    borderRadius: 8,
    gap: 6,
  },
  switchTeamBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  teamActiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#10b981',
    gap: 6,
  },
  teamActiveBadgeText: {
    color: '#10b981',
    fontSize: 11,
    fontWeight: '800',
  },
  nightVoiceCallout: {
    backgroundColor: '#0d1527',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#ef4444',
  },
  nightVoiceCalloutTitle: {
    color: '#ef4444',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  nightVoiceCalloutDesc: {
    color: '#94a3b8',
    fontSize: 11,
    lineHeight: 15,
  },
  channelStatusPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  channelStatusTeam: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderColor: '#ef4444',
  },
  channelStatusAll: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderColor: '#10b981',
  },
  channelStatusText: {
    fontSize: 9,
    fontWeight: '800',
  },
  channelStatusTextTeam: {
    color: '#ef4444',
  },
  channelStatusTextAll: {
    color: '#10b981',
  },
  switchTeamSmallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ef4444',
    paddingVertical: 7,
    borderRadius: 8,
    marginTop: 8,
    gap: 6,
  },
  switchTeamSmallBtnText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
  },
  donCrown: {
    fontSize: 16,
  },
  donSubtitle: {
    color: '#94a3b8',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 2,
    lineHeight: 15,
  },
  donTargetIndicator: {
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
    borderWidth: 1,
    borderColor: '#fbbf24',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginTop: 6,
  },
  donTargetIndicatorText: {
    color: '#fbbf24',
    fontSize: 11,
    fontWeight: '800',
  },
  targetBtnDonSelected: {
    borderColor: '#fbbf24',
    backgroundColor: 'rgba(251, 191, 36, 0.15)',
  },
  donTargetTag: {
    color: '#fbbf24',
    fontSize: 9,
    fontWeight: '800',
    marginTop: 4,
  },
  nightBanner: {
    backgroundColor: '#0d1527',
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#38bdf8',
    marginBottom: 16,
  },
  nightBannerTitle: {
    color: '#38bdf8',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1,
    marginTop: 6,
  },
  nightBannerDesc: {
    color: '#cbd5e1',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 16,
  },
  actionCard: {
    backgroundColor: '#0d1527',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  actionPrompt: {
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 12,
    textAlign: 'center',
  },
  docRules: {
    color: '#94a3b8',
    fontSize: 11,
    textAlign: 'center',
    marginBottom: 12,
  },
  targetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'space-between',
  },
  targetBtn: {
    width: '48%',
    backgroundColor: '#131e36',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  targetBtnMafiaSelected: {
    borderColor: '#ef4444',
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
  },
  targetBtnDoctorSelected: {
    borderColor: '#10b981',
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
  },
  targetBtnSheriff: {
    borderColor: '#3b82f6',
    backgroundColor: 'rgba(59, 130, 246, 0.15)',
  },
  targetName: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 6,
  },
  selectedTag: {
    color: '#fbbf24',
    fontSize: 10,
    fontWeight: '900',
    marginTop: 4,
  },
  disabledReason: {
    color: '#f87171',
    fontSize: 9,
    fontWeight: '700',
    marginTop: 4,
    textAlign: 'center',
  },
  investigatorActionBox: {
    backgroundColor: '#101a33',
    borderRadius: 14,
    padding: 14,
    marginTop: 16,
    borderWidth: 1.5,
    borderColor: '#3b82f6',
    alignItems: 'center',
  },
  investigatorChoiceRow: {
    width: '100%',
    gap: 10,
    marginVertical: 12,
  },
  optionABtn: {
    backgroundColor: '#1d4ed8',
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
  },
  optionBBtn: {
    backgroundColor: '#b91c1c',
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
  },
  optionBtnTitle: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  optionBtnDesc: {
    color: '#e2e8f0',
    fontSize: 11,
    marginTop: 2,
  },
  cancelSelectionBtn: {
    padding: 8,
  },
  cancelSelectionText: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '600',
  },
  donSearchBtn: {
    width: '48%',
    backgroundColor: '#1e293b',
    borderRadius: 10,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#fbbf24',
  },
  donSearchName: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  donSearchAction: {
    color: '#fbbf24',
    fontSize: 10,
    fontWeight: '800',
    marginTop: 4,
  },
  investigationResult: {
    fontSize: 11,
    fontWeight: '900',
    marginTop: 4,
    textAlign: 'center',
  },
  graveyardCard: {
    backgroundColor: 'rgba(192, 132, 252, 0.1)',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#c084fc',
    marginVertical: 10,
  },
  graveyardTitle: {
    color: '#c084fc',
    fontSize: 16,
    fontWeight: '800',
    marginTop: 4,
  },
  graveyardDesc: {
    color: '#e2e8f0',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 16,
  },
  sleepingTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  sleepingDesc: {
    color: '#94a3b8',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 16,
  },
  headlineLabel: {
    color: '#ef4444',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.5,
    marginBottom: 8,
  },
  headlineText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 24,
  },
  lastWordsAuthorBox: {
    width: '100%',
    marginTop: 10,
  },
  lastWordsPrompt: {
    color: '#e2e8f0',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 10,
    lineHeight: 16,
  },
  lastWordsInput: {
    backgroundColor: '#131b2e',
    borderRadius: 12,
    padding: 12,
    color: '#ffffff',
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#475569',
    textAlignVertical: 'top',
    minHeight: 80,
  },
  lastWordsBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  saveDraftBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#1e293b',
    borderRadius: 10,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#38bdf8',
  },
  saveDraftText: {
    color: '#38bdf8',
    fontSize: 12,
    fontWeight: '800',
  },
  revealNowBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#dc2626',
    borderRadius: 10,
    paddingVertical: 12,
  },
  revealNowText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '900',
  },
  lastWordsWaitingBox: {
    backgroundColor: 'rgba(251, 191, 36, 0.1)',
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#fbbf24',
    marginTop: 12,
    width: '100%',
  },
  lastWordsWaitingTitle: {
    color: '#fbbf24',
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
  },
  lastWordsWaitingDesc: {
    color: '#cbd5e1',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 16,
  },
  discussionCard: {
    backgroundColor: '#0d1527',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#f59e0b',
    marginBottom: 16,
  },
  discussionTitle: {
    color: '#f59e0b',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.5,
    marginTop: 6,
  },
  discussionDesc: {
    color: '#cbd5e1',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 16,
  },
  defenseCandidateText: {
    color: '#fbbf24',
    fontSize: 18,
    fontWeight: '900',
    marginVertical: 8,
  },
  rosterTitle: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 10,
  },
  playerCardStatic: {
    width: '48%',
    backgroundColor: '#0d1527',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  voteHeading: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  voteSubheading: {
    color: '#94a3b8',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 16,
  },
  voteTargetBtn: {
    width: '48%',
    backgroundColor: '#0d1527',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  voteTargetSelected: {
    borderColor: '#ec4899',
    backgroundColor: 'rgba(236, 72, 153, 0.15)',
  },
  voteBadge: {
    backgroundColor: '#ec4899',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 6,
  },
  voteBadgeText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  lostEarlyBanner: {
    backgroundColor: 'rgba(248, 113, 113, 0.15)',
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#f87171',
    width: '100%',
  },
  lostEarlyTitle: {
    color: '#f87171',
    fontSize: 18,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 1,
  },
  lostEarlyDesc: {
    color: '#cbd5e1',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  wonBanner: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#10b981',
    width: '100%',
  },
  wonTitle: {
    color: '#10b981',
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: 1,
  },
  wonDesc: {
    color: '#cbd5e1',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
  },
  lostBanner: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#ef4444',
    width: '100%',
  },
  lostTitle: {
    color: '#ef4444',
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: 1,
  },
  lostDesc: {
    color: '#cbd5e1',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
  },
  teamWinnerLabel: {
    color: '#fbbf24',
    fontSize: 16,
    fontWeight: '800',
    marginTop: 14,
  },
  roleRevealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#131e36',
    borderRadius: 12,
    padding: 10,
    marginVertical: 4,
  },
  revealName: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
    marginLeft: 10,
  },
  playAgainBtn: {
    backgroundColor: '#10b981',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 24,
    marginTop: 16,
  },
  playAgainText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1,
  },
  chatModal: {
    flex: 1,
    backgroundColor: '#090d16',
    paddingTop: 50,
  },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  chatTitle: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  chatMessages: {
    flex: 1,
    padding: 16,
  },
  chatMsgItem: {
    backgroundColor: '#131b2e',
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  lastWordsMsgItem: {
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
    borderLeftWidth: 3,
    borderLeftColor: '#fbbf24',
  },
  chatSender: {
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 2,
  },
  chatMsgText: {
    color: '#ffffff',
    fontSize: 13,
  },
  noChatMsg: {
    color: '#64748b',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 40,
  },
  chatInputRow: {
    flexDirection: 'row',
    padding: 14,
    backgroundColor: '#0f172a',
    gap: 10,
  },
  chatTextInput: {
    flex: 1,
    backgroundColor: '#1e293b',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: '#ffffff',
    fontSize: 14,
  },
  chatSendBtn: {
    backgroundColor: '#0284c7',
    borderRadius: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  voiceBarWrapper: {
    paddingHorizontal: 14,
    paddingBottom: 8,
    backgroundColor: '#090d16',
  },
  investigatorLockedBox: {
    backgroundColor: '#0f172a',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#10b981',
    marginVertical: 4,
  },
  investigatorLockedTitle: {
    color: '#10b981',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1,
    marginTop: 4,
  },
  lockedTargetText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 4,
  },
  lockedDetailDesc: {
    color: '#fca5a5',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 15,
  },
  lockedResultBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 8,
    fontWeight: '900',
    fontSize: 12,
    marginTop: 6,
    overflow: 'hidden',
  },
  lockedFooterHint: {
    color: '#64748b',
    fontSize: 11,
    fontStyle: 'italic',
    marginTop: 10,
  },
});
