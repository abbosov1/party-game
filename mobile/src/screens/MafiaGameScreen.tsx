import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  Modal,
  Platform,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { FontAwesome5, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { MafiaGameState, Player, MafiaRole } from '../types';
import { Avatar } from '../components/Avatar';
import { RoleBadge } from '../components/RoleBadge';
import { wsService } from '../services/websocket';

interface MafiaGameScreenProps {
  gameState: MafiaGameState;
  myPlayerId: string;
  isHost: boolean;
}

export const MafiaGameScreen: React.FC<MafiaGameScreenProps> = ({
  gameState,
  myPlayerId,
  isHost,
}) => {
  const [selectedTarget, setSelectedTarget] = useState<string | null>(null);
  const [ghostInput, setGhostInput] = useState('');
  const [showGhostChat, setShowGhostChat] = useState(false);
  const [lastPhase, setLastPhase] = useState<string>('');

  // Haptic feedback on phase changes!
  useEffect(() => {
    if (gameState.phase !== lastPhase) {
      setLastPhase(gameState.phase);
      setSelectedTarget(null); // Reset selection on new phase

      try {
        if (gameState.phase === 'night') {
          // Double buzz for night
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        } else if (gameState.phase === 'day_announcement') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        } else {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        }
      } catch (e) {
        // Haptics might not be supported on web
      }
    }
  }, [gameState.phase]);

  const sendAction = (action: string, payload: Record<string, any> = {}) => {
    wsService.send({
      type: 'game_action',
      action,
      payload,
    });
  };

  const handleRoleReady = () => {
    sendAction('role_ready');
  };

  const handleNightAction = (targetId: string) => {
    setSelectedTarget(targetId);
    sendAction('night_action', { target_id: targetId });
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    } catch (e) {}
  };

  const handleDayVote = (targetId: string) => {
    setSelectedTarget(targetId);
    sendAction('day_vote', { target_id: targetId });
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (e) {}
  };

  const handleSendGhostMessage = () => {
    if (!ghostInput.trim()) return;
    sendAction('ghost_chat', { message: ghostInput.trim() });
    setGhostInput('');
  };

  const handleReturnToLobby = () => {
    wsService.send({ type: 'reset_game' });
  };

  const alivePlayers = gameState.players.filter((p) => p.is_alive);
  const me = gameState.players.find((p) => p.id === myPlayerId);
  const isAlive = gameState.is_alive;

  // Phase Title Helper
  const getPhaseHeader = () => {
    switch (gameState.phase) {
      case 'role_reveal':
        return { title: 'SECRET ROLE REVEAL', icon: 'eye', color: '#6366f1' };
      case 'night':
        return { title: 'CAMPUS NIGHT FALLS', icon: 'moon', color: '#38bdf8' };
      case 'day_announcement':
        return { title: 'MORNING HEADLINE', icon: 'newspaper', color: '#ef4444' };
      case 'day_discussion':
        return { title: 'CAMPUS DEBATE', icon: 'comments', color: '#f59e0b' };
      case 'day_voting':
        return { title: 'TRIAL & VOTING', icon: 'gavel', color: '#ec4899' };
      case 'day_execution':
        return { title: 'VERDICT ANNOUNCED', icon: 'skull', color: '#dc2626' };
      case 'game_over':
        return { title: 'MATCH OVER', icon: 'trophy', color: '#fbbf24' };
      default:
        return { title: 'CAMPUS MAFIA', icon: 'gamepad', color: '#ffffff' };
    }
  };

  const phaseHeader = getPhaseHeader();

  return (
    <View style={styles.container}>
      {/* Top HUD */}
      <View style={styles.topHud}>
        <View style={styles.phaseInfo}>
          <FontAwesome5 name={phaseHeader.icon as any} size={16} color={phaseHeader.color} />
          <Text style={[styles.phaseTitle, { color: phaseHeader.color }]}>
            {phaseHeader.title}
          </Text>
        </View>

        <View style={styles.timerPill}>
          <Ionicons name="timer-outline" size={16} color="#fbbf24" />
          <Text style={styles.timerText}>{gameState.time_left}s</Text>
        </View>

        {/* Ghost Mode Button for dead players */}
        {!isAlive && (
          <TouchableOpacity
            style={styles.ghostBtn}
            onPress={() => setShowGhostChat(true)}
          >
            <MaterialCommunityIcons name="ghost" size={18} color="#c084fc" />
            <Text style={styles.ghostBtnText}>GHOST CHAT</Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* ================= PHASE 1: ROLE REVEAL ================= */}
        {gameState.phase === 'role_reveal' && (
          <View style={styles.centerCard}>
            <Text style={styles.subtext}>MEMORIZE YOUR IDENTITY</Text>
            <RoleBadge role={gameState.my_role} size="large" showDescription={true} />

            {/* If Mafia, show teammates */}
            {gameState.my_role === 'mafia' && (
              <View style={styles.teammatesBox}>
                <Text style={styles.teammatesTitle}>YOUR MAFIA PARTNERS:</Text>
                {gameState.players
                  .filter((p) => p.role === 'mafia' && p.id !== myPlayerId)
                  .map((teammate) => (
                    <Text key={teammate.id} style={styles.teammateName}>
                      🕵️ {teammate.nickname}
                    </Text>
                  ))}
                {gameState.players.filter((p) => p.role === 'mafia' && p.id !== myPlayerId)
                  .length === 0 && (
                  <Text style={styles.teammateName}>You are the lone Mafia operative!</Text>
                )}
              </View>
            )}

            <TouchableOpacity style={styles.readyBtn} onPress={handleRoleReady}>
              <Text style={styles.readyBtnText}>I AM READY TO PLAY</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ================= PHASE 2: NIGHT ================= */}
        {gameState.phase === 'night' && (
          <View>
            <View style={styles.nightBanner}>
              <FontAwesome5 name="moon" size={28} color="#38bdf8" />
              <Text style={styles.nightBannerTitle}>SILENT NIGHT</Text>
              <Text style={styles.nightBannerDesc}>
                Keep your phone facedown or look discreetly. Night operatives are acting now.
              </Text>
            </View>

            {/* If Dead */}
            {!isAlive && (
              <View style={styles.deadNoticeCard}>
                <MaterialCommunityIcons name="ghost" size={32} color="#c084fc" />
                <Text style={styles.deadNoticeTitle}>You are a Ghost</Text>
                <Text style={styles.deadNoticeDesc}>
                  Watch the night unfold and use Ghost Chat to discuss with fellow spirits!
                </Text>
              </View>
            )}

            {/* MAFIA ACTION */}
            {isAlive && gameState.my_role === 'mafia' && (
              <View style={styles.actionCard}>
                <Text style={styles.actionPrompt}>SELECT TARGET TO ELIMINATE</Text>
                <View style={styles.targetGrid}>
                  {alivePlayers
                    .filter((p) => p.role !== 'mafia')
                    .map((target) => {
                      const isSelected = selectedTarget === target.id;
                      return (
                        <TouchableOpacity
                          key={target.id}
                          style={[styles.targetBtn, isSelected && styles.targetBtnMafiaSelected]}
                          onPress={() => handleNightAction(target.id)}
                        >
                          <Avatar name={target.nickname} color={target.avatar_color} size={40} />
                          <Text style={styles.targetName}>{target.nickname}</Text>
                          {isSelected && <Text style={styles.selectedTag}>TARGET</Text>}
                        </TouchableOpacity>
                      );
                    })}
                </View>
              </View>
            )}

            {/* DOCTOR ACTION */}
            {isAlive && gameState.my_role === 'doctor' && (
              <View style={styles.actionCard}>
                <Text style={styles.actionPrompt}>SELECT STUDENT TO HEAL & PROTECT</Text>
                <View style={styles.targetGrid}>
                  {alivePlayers.map((target) => {
                    const isSelected = selectedTarget === target.id;
                    return (
                      <TouchableOpacity
                        key={target.id}
                        style={[styles.targetBtn, isSelected && styles.targetBtnDoctorSelected]}
                        onPress={() => handleNightAction(target.id)}
                      >
                        <Avatar name={target.nickname} color={target.avatar_color} size={40} />
                        <Text style={styles.targetName}>{target.nickname}</Text>
                        {isSelected && <Text style={styles.selectedTag}>SHIELDED</Text>}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* DETECTIVE ACTION */}
            {isAlive && gameState.my_role === 'detective' && (
              <View style={styles.actionCard}>
                <Text style={styles.actionPrompt}>SELECT STUDENT TO INVESTIGATE</Text>
                <View style={styles.targetGrid}>
                  {alivePlayers
                    .filter((p) => p.id !== myPlayerId)
                    .map((target) => {
                      const isSelected = selectedTarget === target.id;
                      const result = gameState.investigations?.[target.id];
                      return (
                        <TouchableOpacity
                          key={target.id}
                          style={[styles.targetBtn, isSelected && styles.targetBtnDetectiveSelected]}
                          onPress={() => handleNightAction(target.id)}
                        >
                          <Avatar name={target.nickname} color={target.avatar_color} size={40} />
                          <Text style={styles.targetName}>{target.nickname}</Text>
                          {result ? (
                            <Text
                              style={[
                                styles.investigationResult,
                                { color: result === 'MAFIA' ? '#ef4444' : '#10b981' },
                              ]}
                            >
                              {result}
                            </Text>
                          ) : (
                            isSelected && <Text style={styles.selectedTag}>CHECKING...</Text>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                </View>
              </View>
            )}

            {/* CIVILIAN OR JESTER DURING NIGHT */}
            {isAlive && (gameState.my_role === 'civilian' || gameState.my_role === 'jester') && (
              <View style={styles.actionCard}>
                <FontAwesome5 name="bed" size={32} color="#64748b" style={{ alignSelf: 'center', marginBottom: 12 }} />
                <Text style={styles.sleepingTitle}>You are sleeping soundly...</Text>
                <Text style={styles.sleepingDesc}>
                  Wait for sunrise. Keep an ear out for suspicious whispers or movement!
                </Text>
              </View>
            )}
          </View>
        )}

        {/* ================= PHASE 3: DAY ANNOUNCEMENT ================= */}
        {gameState.phase === 'day_announcement' && (
          <View style={styles.centerCard}>
            <FontAwesome5 name="newspaper" size={48} color="#ef4444" style={{ marginBottom: 16 }} />
            <Text style={styles.headlineLabel}>THE CAMPUS TRIBUNE</Text>
            <Text style={styles.headlineText}>{gameState.announcement}</Text>
          </View>
        )}

        {/* ================= PHASE 4: DAY DISCUSSION ================= */}
        {gameState.phase === 'day_discussion' && (
          <View>
            <View style={styles.discussionCard}>
              <FontAwesome5 name="comments" size={28} color="#f59e0b" />
              <Text style={styles.discussionTitle}>DEBATE & ACCUSATIONS</Text>
              <Text style={styles.discussionDesc}>
                Question your classmates! Detective, share your findings carefully without exposing yourself.
              </Text>
            </View>

            <Text style={styles.rosterTitle}>LIVING STUDENTS ({alivePlayers.length})</Text>
            <View style={styles.targetGrid}>
              {alivePlayers.map((player) => (
                <View key={player.id} style={styles.playerCardStatic}>
                  <Avatar name={player.nickname} color={player.avatar_color} size={44} />
                  <Text style={styles.targetName}>{player.nickname}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* ================= PHASE 5: DAY VOTING ================= */}
        {gameState.phase === 'day_voting' && (
          <View>
            <Text style={styles.voteHeading}>CAST YOUR VOTE FOR EXPULSION</Text>
            <Text style={styles.voteSubheading}>
              Choose who you suspect is Mafia. Most votes gets expelled!
            </Text>

            {isAlive ? (
              <View style={styles.targetGrid}>
                {alivePlayers.map((target) => {
                  const isSelected = selectedTarget === target.id;
                  // Count current votes for this target
                  const votesForTarget = Object.values(gameState.day_votes || {}).filter(
                    (tid) => tid === target.id
                  ).length;

                  return (
                    <TouchableOpacity
                      key={target.id}
                      style={[styles.voteTargetBtn, isSelected && styles.voteTargetSelected]}
                      onPress={() => handleDayVote(target.id)}
                    >
                      <Avatar name={target.nickname} color={target.avatar_color} size={42} />
                      <Text style={styles.targetName}>{target.nickname}</Text>
                      {votesForTarget > 0 && (
                        <View style={styles.voteBadge}>
                          <Text style={styles.voteBadgeText}>{votesForTarget} votes</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}

                {/* Abstain / Skip Option */}
                <TouchableOpacity
                  style={[
                    styles.voteTargetBtn,
                    selectedTarget === 'skip' && styles.voteTargetSelected,
                  ]}
                  onPress={() => handleDayVote('skip')}
                >
                  <FontAwesome5 name="ban" size={24} color="#94a3b8" />
                  <Text style={styles.targetName}>Abstain / Skip</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.deadNoticeCard}>
                <Text style={styles.deadNoticeDesc}>
                  Only living students can vote. Ghost commentary is active in Ghost Chat!
                </Text>
              </View>
            )}
          </View>
        )}

        {/* ================= PHASE 6: DAY EXECUTION ================= */}
        {gameState.phase === 'day_execution' && (
          <View style={styles.centerCard}>
            <FontAwesome5 name="gavel" size={48} color="#ec4899" style={{ marginBottom: 16 }} />
            <Text style={styles.headlineLabel}>VERDICT OF THE STUDENTS</Text>
            <Text style={styles.headlineText}>{gameState.announcement}</Text>
          </View>
        )}

        {/* ================= PHASE 7: GAME OVER ================= */}
        {gameState.phase === 'game_over' && (
          <View style={styles.centerCard}>
            <FontAwesome5 name="trophy" size={54} color="#fbbf24" style={{ marginBottom: 16 }} />
            <Text style={styles.winnerTitle}>
              {gameState.winner === 'mafia'
                ? 'MAFIA WON!'
                : gameState.winner === 'jester'
                ? 'JESTER WON ALONE!'
                : 'CIVILIANS WON!'}
            </Text>
            <Text style={styles.winnerSubtitle}>
              {gameState.winner === 'mafia'
                ? 'The syndicate has taken full control of the university.'
                : gameState.winner === 'jester'
                ? 'The clown tricked everyone into expelling them!'
                : 'The honest students successfully eliminated the Mafia threat!'}
            </Text>

            {/* Reveal all roles */}
            <Text style={[styles.rosterTitle, { marginTop: 20 }]}>ALL ROLES REVEALED</Text>
            <View style={{ width: '100%', marginVertical: 10 }}>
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
                <Text style={styles.playAgainText}>RETURN TO LOBBY / PLAY AGAIN</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>

      {/* ================= GHOST CHAT MODAL ================= */}
      <Modal visible={showGhostChat} animationType="slide" transparent={false}>
        <View style={styles.ghostModal}>
          <View style={styles.ghostHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <MaterialCommunityIcons name="ghost" size={24} color="#c084fc" />
              <Text style={styles.ghostTitle}>GHOST REALM CHAT</Text>
            </View>
            <TouchableOpacity onPress={() => setShowGhostChat(false)}>
              <Ionicons name="close" size={26} color="#ffffff" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.ghostMessages}>
            {gameState.ghost_messages?.map((msg, index) => (
              <View key={index} style={styles.ghostMsgItem}>
                <Text style={styles.ghostSender}>{msg.sender_name}:</Text>
                <Text style={styles.ghostMsgText}>{msg.text}</Text>
              </View>
            ))}
            {(!gameState.ghost_messages || gameState.ghost_messages.length === 0) && (
              <Text style={styles.noGhostMsg}>No ghost messages yet. Be the first spirit to speak!</Text>
            )}
          </ScrollView>

          <View style={styles.ghostInputRow}>
            <TextInput
              style={styles.ghostTextInput}
              value={ghostInput}
              onChangeText={setGhostInput}
              placeholder="Send anonymous message to spirits..."
              placeholderTextColor="#64748b"
            />
            <TouchableOpacity style={styles.ghostSendBtn} onPress={handleSendGhostMessage}>
              <Ionicons name="send" size={18} color="#ffffff" />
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
    paddingTop: 50,
  },
  topHud: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  phaseInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  phaseTitle: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 1,
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#1e293b',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  timerText: {
    color: '#fbbf24',
    fontSize: 14,
    fontWeight: '800',
  },
  ghostBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(192, 132, 252, 0.15)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#c084fc',
  },
  ghostBtnText: {
    color: '#c084fc',
    fontSize: 11,
    fontWeight: '800',
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 60,
  },
  centerCard: {
    backgroundColor: '#0d1527',
    borderRadius: 20,
    padding: 24,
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
  teammatesBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderRadius: 12,
    padding: 14,
    width: '100%',
    marginVertical: 14,
    borderWidth: 1,
    borderColor: '#ef4444',
  },
  teammatesTitle: {
    color: '#ef4444',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 6,
  },
  teammateName: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
    marginTop: 4,
  },
  readyBtn: {
    backgroundColor: '#6366f1',
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 32,
    marginTop: 18,
    shadowColor: '#6366f1',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
  },
  readyBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 1,
  },
  nightBanner: {
    backgroundColor: '#0d1527',
    borderRadius: 18,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#38bdf8',
    marginBottom: 20,
  },
  nightBannerTitle: {
    color: '#38bdf8',
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 1.5,
    marginTop: 8,
  },
  nightBannerDesc: {
    color: '#cbd5e1',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  actionCard: {
    backgroundColor: '#0d1527',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  actionPrompt: {
    color: '#e2e8f0',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 14,
    textAlign: 'center',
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
  targetBtnDetectiveSelected: {
    borderColor: '#3b82f6',
    backgroundColor: 'rgba(59, 130, 246, 0.2)',
  },
  targetName: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 6,
  },
  selectedTag: {
    color: '#fbbf24',
    fontSize: 10,
    fontWeight: '900',
    marginTop: 4,
    letterSpacing: 0.5,
  },
  investigationResult: {
    fontSize: 12,
    fontWeight: '900',
    marginTop: 4,
  },
  sleepingTitle: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '700',
    textAlign: 'center',
  },
  sleepingDesc: {
    color: '#94a3b8',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  headlineLabel: {
    color: '#ef4444',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 2,
    marginBottom: 10,
  },
  headlineText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 26,
  },
  discussionCard: {
    backgroundColor: '#0d1527',
    borderRadius: 18,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#f59e0b',
    marginBottom: 20,
  },
  discussionTitle: {
    color: '#f59e0b',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1,
    marginTop: 6,
  },
  discussionDesc: {
    color: '#cbd5e1',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  rosterTitle: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 12,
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
    fontSize: 18,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 1,
  },
  voteSubheading: {
    color: '#94a3b8',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 18,
  },
  voteTargetBtn: {
    width: '48%',
    backgroundColor: '#0d1527',
    borderRadius: 14,
    padding: 14,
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
  deadNoticeCard: {
    backgroundColor: 'rgba(192, 132, 252, 0.1)',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#c084fc',
    marginVertical: 14,
  },
  deadNoticeTitle: {
    color: '#c084fc',
    fontSize: 17,
    fontWeight: '800',
    marginTop: 6,
  },
  deadNoticeDesc: {
    color: '#e2e8f0',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  winnerTitle: {
    color: '#fbbf24',
    fontSize: 28,
    fontWeight: '900',
    letterSpacing: 2,
  },
  winnerSubtitle: {
    color: '#cbd5e1',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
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
    fontSize: 15,
    fontWeight: '700',
    flex: 1,
    marginLeft: 12,
  },
  playAgainBtn: {
    backgroundColor: '#10b981',
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 24,
    marginTop: 20,
    shadowColor: '#10b981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
  },
  playAgainText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1,
  },
  ghostModal: {
    flex: 1,
    backgroundColor: '#090d16',
    paddingTop: 50,
  },
  ghostHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  ghostTitle: {
    color: '#c084fc',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1,
  },
  ghostMessages: {
    flex: 1,
    padding: 20,
  },
  ghostMsgItem: {
    backgroundColor: '#131b2e',
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  ghostSender: {
    color: '#c084fc',
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 2,
  },
  ghostMsgText: {
    color: '#ffffff',
    fontSize: 14,
  },
  noGhostMsg: {
    color: '#64748b',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 40,
  },
  ghostInputRow: {
    flexDirection: 'row',
    padding: 16,
    backgroundColor: '#0f172a',
    gap: 10,
  },
  ghostTextInput: {
    flex: 1,
    backgroundColor: '#1e293b',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: '#ffffff',
    fontSize: 14,
  },
  ghostSendBtn: {
    backgroundColor: '#9333ea',
    borderRadius: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
