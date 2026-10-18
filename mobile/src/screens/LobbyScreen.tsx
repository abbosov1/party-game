import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Share,
  Alert,
  Modal,
  Platform,
} from 'react-native';
import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { LobbyState, Player, UserProfile } from '../types';
import { Avatar } from '../components/Avatar';
import { InGameVoiceHUD } from '../components/InGameVoiceHUD';
import { VoiceModerationModal } from '../components/VoiceModerationModal';
import { VoiceSpeakingWaves } from '../components/VoiceSpeakingWaves';
import { InviteFriendsModal } from '../components/InviteFriendsModal';
import { wsService } from '../services/websocket';
import { voiceService, VoiceState } from '../services/voice';
import { buildHttpUrl } from '../constants';
import { useLanguage } from '../i18n/LanguageContext';
import { formatCourse } from '../i18n/formatters';
import { getRolesGuide } from '../data/rolesGuide';

interface LobbyScreenProps {
  lobbyState: LobbyState | null;
  myPlayerId: string;
  currentUser: UserProfile;
  serverHost: string;
  serverPort: string;
  onLeaveRoom: () => void;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  lobbyState,
  myPlayerId,
  currentUser,
  serverHost,
  serverPort,
  onLeaveRoom,
}) => {
  const { language, t } = useLanguage();
  const [voiceState, setVoiceState] = useState<VoiceState>(voiceService.getState());
  const [showModerationModal, setShowModerationModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [rulesTab, setRulesTab] = useState<'rules' | 'roles'>('rules');

  useEffect(() => {
    // Reset mic and speaker to default MUTED/OFF when entering lobby
    voiceService.resetRoomState();
    return voiceService.subscribe(setVoiceState);
  }, []);

  if (!lobbyState) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>{t('loading')}</Text>
      </View>
    );
  }

  const isHost = lobbyState.host_id === myPlayerId;
  const playersCount = lobbyState.players.length;
  const canStart = playersCount >= 3;
  const me = lobbyState.players.find((p) => p.id === myPlayerId);
  const myNickname = me?.nickname || currentUser.username || 'Player';

  const handleShareCode = async () => {
    try {
      await Share.share({
        message: t('share_room_code_msg', { code: lobbyState.room_code }),
      });
    } catch (err: any) {
      console.log('Error sharing:', err.message);
    }
  };

  const handleLeaveLobby = async () => {
    try {
      wsService.send({ type: 'leave_room' });
      await fetch(buildHttpUrl(serverHost, serverPort, '/api/rooms/leave'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': '1',
        },
        body: JSON.stringify({
          code: lobbyState.room_code,
          player_id: myPlayerId,
        }),
      });
    } catch (e) {}
    onLeaveRoom();
  };

  const handleStartGame = () => {
    if (!canStart) {
      Alert.alert(
        t('need_more_players_title'),
        t('need_more_players_msg', { count: playersCount, code: lobbyState.room_code })
      );
      return;
    }
    wsService.send({ type: 'start_game' });
  };

  return (
    <View style={styles.container}>
      {/* Ambient Top Glow */}
      <LinearGradient
        colors={['rgba(220, 38, 38, 0.18)', 'rgba(99, 102, 241, 0.08)', 'transparent']}
        style={styles.ambientTopGlow}
        pointerEvents="none"
      />

      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.leaveBtn} onPress={handleLeaveLobby}>
          <Ionicons name="log-out-outline" size={18} color="#f87171" />
          <Text style={styles.leaveText}>{t('leave')}</Text>
        </TouchableOpacity>

        <View style={styles.statusPill}>
          <View style={styles.greenDot} />
          <Text style={styles.statusText}>{t('lobby')}</Text>
        </View>

        <TouchableOpacity style={styles.rulesBtn} onPress={() => setShowRulesModal(true)}>
          <Ionicons name="information-circle-outline" size={17} color="#38bdf8" />
          <Text style={styles.rulesBtnText}>{t('rules')}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Room Code Card */}
        <View style={styles.codeCard}>
          <LinearGradient
            colors={['rgba(30, 27, 75, 0.65)', 'rgba(13, 21, 39, 0.95)']}
            style={styles.codeCardGrad}
          >
            <View style={styles.hostHeaderTag}>
              <FontAwesome5
                name={isHost ? 'crown' : 'shield-alt'}
                size={11}
                color={isHost ? '#f59e0b' : '#38bdf8'}
              />
              <Text style={styles.hostHeaderTagText}>
                {isHost ? t('you_are_host') : t('private_room')}
              </Text>
            </View>

            <Text style={styles.codeLabel}>{t('room_code_label')}</Text>
            <Text style={styles.codeText}>{lobbyState.room_code}</Text>

            <View style={styles.codeActionRow}>
              <TouchableOpacity style={styles.shareBtn} onPress={handleShareCode}>
                <FontAwesome5 name="share-alt" size={13} color="#38bdf8" />
                <Text style={styles.shareText}>{t('share')}</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.inviteFriendsBtn}
                onPress={() => setShowInviteModal(true)}
              >
                <FontAwesome5 name="user-friends" size={13} color="#ffffff" />
                <Text style={styles.inviteFriendsText}>{t('invite_friends')}</Text>
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>

        {/* Game Mode Info & 25 Roles Pool (Clickable to open Rules) */}
        <TouchableOpacity
          style={styles.gameCard}
          onPress={() => setShowRulesModal(true)}
          activeOpacity={0.85}
        >
          <View style={styles.gameIconCircle}>
            <FontAwesome5 name="user-secret" size={24} color="#ef4444" />
          </View>
          <View style={{ flex: 1, marginLeft: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.gameTitle}>{t('mafia_online_title')}</Text>
              <View style={styles.rolesCountBadge}>
                <Text style={styles.rolesCountText}>{t('mafia_roles_badge')}</Text>
              </View>
            </View>
            <Text style={styles.gameSubtitle}>
              {t('mafia_roles_desc')}
            </Text>
            <Text style={styles.gameRulesHint}>{t('mafia_rules_tap_hint')}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#64748b" />
        </TouchableOpacity>

        {/* Roles Quick Pill Preview */}
        <View style={styles.rolesPillRow}>
          <Text style={styles.rolesPillTag}>👑 {t('role_don')}</Text>
          <Text style={styles.rolesPillTag}>⭐ {t('role_sheriff')}</Text>
          <Text style={styles.rolesPillTag}>🩺 {t('role_doctor')}</Text>
          <Text style={styles.rolesPillTag}>💋 {t('role_escort')}</Text>
          <Text style={styles.rolesPillTag}>🔪 {t('role_maniac')}</Text>
          <Text style={styles.rolesPillTag}>⚖️ {t('role_lawyer')}</Text>
          <Text style={styles.rolesPillTag}>👁️ {t('role_hobo')}</Text>
        </View>

        {/* Player List */}
        <View style={styles.playersSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              {t('players_in_room', { count: playersCount })}
            </Text>
          </View>

          <View style={styles.playerGrid}>
            {lobbyState.players.map((p: Player) => {
              const isMe = p.id === myPlayerId;
              const formattedCourse = p.course ? formatCourse(p.course, language) : null;
              return (
                <View key={p.id} style={[styles.playerCard, isMe && styles.myPlayerCard]}>
                  <Avatar
                    name={p.nickname}
                    color={p.avatar_color}
                    size={46}
                    isHost={p.is_host}
                    isSpeaking={voiceState.speakingPlayerIds.includes(p.id)}
                    isMutedLocally={voiceState.localMutedPlayerIds.includes(p.id)}
                  />
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Text style={styles.playerName} numberOfLines={1}>
                      @{p.nickname} {isMe && t('you')}
                    </Text>
                    <VoiceSpeakingWaves
                      isSpeaking={voiceState.speakingPlayerIds.includes(p.id)}
                      size="small"
                    />
                  </View>

                  {(Boolean(p.university) || Boolean(formattedCourse)) && (
                    <Text style={styles.playerUniText} numberOfLines={1}>
                      🎓 {p.university || ''}{p.university && formattedCourse ? ` • ${formattedCourse}` : formattedCourse || ''}
                    </Text>
                  )}

                  {p.is_host && <Text style={styles.hostBadge}>{t('host_badge')}</Text>}
                </View>
              );
            })}
          </View>
        </View>
      </ScrollView>

      {/* Fixed Bottom Action & Voice Bar */}
      <View style={styles.fixedFooter}>
        <InGameVoiceHUD onOpenModeration={() => setShowModerationModal(true)} />

        <View style={styles.actionRow}>
          {isHost ? (
            <TouchableOpacity
              style={[styles.startBtnWrapper, !canStart && styles.startBtnDisabled]}
              onPress={handleStartGame}
              disabled={!canStart}
            >
              <LinearGradient
                colors={canStart ? ['#ef4444', '#dc2626', '#991b1b'] : ['#334155', '#1e293b']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.startBtnGrad}
              >
                <FontAwesome5 name="play" size={15} color="#ffffff" />
                <Text style={styles.startBtnText}>
                  {canStart ? t('start_game') : t('waiting_for_players', { count: playersCount })}
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          ) : (
            <View style={styles.waitingNotice}>
              <Ionicons name="time-outline" size={20} color="#38bdf8" />
              <Text style={styles.waitingText}>{t('waiting_for_host')}</Text>
            </View>
          )}
        </View>
      </View>

      {/* Voice Moderation & Scoreboard Sheet */}
      <VoiceModerationModal
        visible={showModerationModal}
        onClose={() => setShowModerationModal(false)}
        players={lobbyState.players}
        myPlayerId={myPlayerId}
      />

      {/* Invite Friends Modal */}
      <InviteFriendsModal
        visible={showInviteModal}
        onClose={() => setShowInviteModal(false)}
        roomCode={lobbyState.room_code}
        currentUser={currentUser}
        serverHost={serverHost}
        serverPort={serverPort}
      />

      {/* Game Rules & 25 Roles Modal */}
      <Modal
        visible={showRulesModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowRulesModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.rulesModalContent}>
            {/* Header */}
            <View style={styles.rulesModalHeader}>
              <View>
                <Text style={styles.rulesModalTitle}>{t('rules_modal_title')}</Text>
                <Text style={styles.rulesModalSub}>{t('rules_modal_sub')}</Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setShowRulesModal(false)}
              >
                <Ionicons name="close" size={20} color="#94a3b8" />
              </TouchableOpacity>
            </View>

            {/* Segmented Tabs */}
            <View style={styles.rulesTabRow}>
              <TouchableOpacity
                style={[styles.rulesTabBtn, rulesTab === 'rules' && styles.rulesTabBtnActive]}
                onPress={() => setRulesTab('rules')}
              >
                <Text style={[styles.rulesTabText, rulesTab === 'rules' && styles.rulesTabTextActive]}>
                  {t('how_to_play')}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.rulesTabBtn, rulesTab === 'roles' && styles.rulesTabBtnActive]}
                onPress={() => setRulesTab('roles')}
              >
                <Text style={[styles.rulesTabText, rulesTab === 'roles' && styles.rulesTabTextActive]}>
                  {t('roles_tab_title')}
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.rulesScroll} showsVerticalScrollIndicator={false}>
              {rulesTab === 'rules' ? (
                <View style={styles.guideContainer}>
                  {/* Phase 1 */}
                  <View style={styles.guideStepCard}>
                    <View style={styles.guideStepHeader}>
                      <View style={[styles.stepNumBadge, { backgroundColor: '#6366f1' }]}>
                        <Text style={styles.stepNumText}>1</Text>
                      </View>
                      <Text style={styles.guideStepTitle}>{t('phase_1_title')}</Text>
                    </View>
                    <Text style={styles.guideStepDesc}>
                      {t('phase_1_desc')}
                    </Text>
                  </View>

                  {/* Phase 2 */}
                  <View style={styles.guideStepCard}>
                    <View style={styles.guideStepHeader}>
                      <View style={[styles.stepNumBadge, { backgroundColor: '#0284c7' }]}>
                        <Text style={styles.stepNumText}>2</Text>
                      </View>
                      <Text style={styles.guideStepTitle}>{t('phase_2_title')}</Text>
                    </View>
                    <Text style={styles.guideStepDesc}>
                      {t('phase_2_desc')}
                    </Text>
                  </View>

                  {/* Phase 3 */}
                  <View style={styles.guideStepCard}>
                    <View style={styles.guideStepHeader}>
                      <View style={[styles.stepNumBadge, { backgroundColor: '#ef4444' }]}>
                        <Text style={styles.stepNumText}>3</Text>
                      </View>
                      <Text style={styles.guideStepTitle}>{t('phase_3_title')}</Text>
                    </View>
                    <Text style={styles.guideStepDesc}>
                      {t('phase_3_desc')}
                    </Text>
                  </View>

                  {/* Phase 4 */}
                  <View style={styles.guideStepCard}>
                    <View style={styles.guideStepHeader}>
                      <View style={[styles.stepNumBadge, { backgroundColor: '#f59e0b' }]}>
                        <Text style={styles.stepNumText}>4</Text>
                      </View>
                      <Text style={styles.guideStepTitle}>{t('phase_4_title')}</Text>
                    </View>
                    <Text style={styles.guideStepDesc}>
                      {t('phase_4_desc')}
                    </Text>
                  </View>

                  {/* Victory Conditions */}
                  <View style={styles.victoryCard}>
                    <Text style={styles.victoryTitle}>{t('victory_title')}</Text>
                    <Text style={styles.victoryLine}>
                      • <Text style={{ color: '#38bdf8', fontWeight: '800' }}>{t('civilians_label')} </Text>{t('civilians_win')}
                    </Text>
                    <Text style={styles.victoryLine}>
                      • <Text style={{ color: '#ef4444', fontWeight: '800' }}>{t('mafia_label')} </Text>{t('mafia_win')}
                    </Text>
                    <Text style={styles.victoryLine}>
                      • <Text style={{ color: '#f59e0b', fontWeight: '800' }}>{t('maniac_label')} </Text>{t('maniac_win')}
                    </Text>
                    <Text style={styles.victoryLine}>
                      • <Text style={{ color: '#c084fc', fontWeight: '800' }}>{t('suicide_label')} </Text>{t('suicide_win')}
                    </Text>
                  </View>
                </View>
              ) : (
                <View style={styles.rolesListContainer}>
                  {getRolesGuide(language).map((faction, fIdx) => (
                    <View
                      key={fIdx}
                      style={[
                        styles.factionBlock,
                        fIdx === 0
                          ? styles.factionBlockMafia
                          : fIdx === 1
                          ? styles.factionBlockPeace
                          : fIdx === 2
                          ? styles.factionBlockNeutrals
                          : styles.factionBlockSpecials,
                      ]}
                    >
                      <View style={styles.factionBlockHeader}>
                        <FontAwesome5
                          name={
                            fIdx === 0
                              ? 'user-secret'
                              : fIdx === 1
                              ? 'shield-alt'
                              : fIdx === 2
                              ? 'skull'
                              : 'mask'
                          }
                          size={16}
                          color={faction.color}
                        />
                        <Text style={[styles.factionBlockTitle, { color: faction.color }]}>
                          {faction.title}
                        </Text>
                      </View>

                      {faction.roles.map((role, rIdx) => (
                        <View key={rIdx} style={styles.roleDetailRow}>
                          <Text style={styles.roleDetailName}>{role.name}</Text>
                          <Text style={styles.roleDetailDesc}>{role.desc}</Text>
                        </View>
                      ))}
                    </View>
                  ))}
                </View>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#060b14',
    paddingTop: 50,
  },
  ambientTopGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 260,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#060b14',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    color: '#94a3b8',
    fontSize: 15,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  leaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.25)',
  },
  leaveText: {
    color: '#ef4444',
    fontSize: 13,
    fontWeight: '700',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0d1527',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 6,
  },
  greenDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10b981',
    shadowColor: '#10b981',
    shadowRadius: 6,
    shadowOpacity: 0.8,
  },
  statusText: {
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  codeCard: {
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    marginBottom: 16,
    shadowColor: '#38bdf8',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.25,
    shadowRadius: 14,
    elevation: 6,
  },
  codeCardGrad: {
    padding: 20,
    alignItems: 'center',
  },
  hostHeaderTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 8,
  },
  hostHeaderTagText: {
    color: '#fbbf24',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  codeLabel: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 2,
  },
  codeText: {
    color: '#38bdf8',
    fontSize: 42,
    fontWeight: '900',
    letterSpacing: 8,
    marginVertical: 4,
  },
  codeActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 16,
  },
  shareText: {
    color: '#38bdf8',
    fontSize: 13,
    fontWeight: '700',
  },
  inviteFriendsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#6366f1',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 16,
    shadowColor: '#6366f1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  inviteFriendsText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  gameCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0d1527',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(239, 68, 68, 0.25)',
    marginBottom: 14,
  },
  gameIconCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gameTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  rolesCountBadge: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.4)',
  },
  rolesCountText: {
    color: '#f87171',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  gameSubtitle: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 4,
    lineHeight: 17,
  },
  rolesPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 20,
  },
  rolesPillTag: {
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    color: '#cbd5e1',
    fontSize: 11,
    fontWeight: '700',
  },
  playersSection: {
    marginBottom: 24,
  },
  sectionHeader: {
    marginBottom: 12,
  },
  sectionTitle: {
    color: '#64748b',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  playerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  playerCard: {
    width: '48%',
    backgroundColor: '#0d1527',
    borderRadius: 18,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  myPlayerCard: {
    borderColor: 'rgba(99, 102, 241, 0.6)',
    backgroundColor: 'rgba(99, 102, 241, 0.1)',
  },
  playerName: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    marginTop: 8,
  },
  playerUniText: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 3,
  },
  hostBadge: {
    color: '#fbbf24',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
    marginTop: 4,
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  fixedFooter: {
    backgroundColor: '#060b14',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.07)',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 24,
    gap: 10,
  },
  actionRow: {
    width: '100%',
  },
  startBtnWrapper: {
    borderRadius: 18,
    overflow: 'hidden',
    shadowColor: '#ef4444',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 14,
    elevation: 8,
  },
  startBtnGrad: {
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  startBtnDisabled: {
    opacity: 0.6,
    shadowOpacity: 0,
    elevation: 0,
  },
  startBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  waitingNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0d1527',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(56, 189, 248, 0.2)',
    gap: 8,
    paddingVertical: 14,
  },
  waitingText: {
    color: '#94a3b8',
    fontSize: 14,
    fontWeight: '600',
  },
  rulesBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.35)',
  },
  rulesBtnText: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  gameRulesHint: {
    color: '#38bdf8',
    fontSize: 10,
    fontWeight: '700',
    marginTop: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'flex-end',
  },
  rulesModalContent: {
    backgroundColor: '#090e1a',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    borderTopWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    maxHeight: '88%',
  },
  rulesModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  rulesModalTitle: {
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 1,
  },
  rulesModalSub: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 2,
    fontWeight: '500',
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rulesTabRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 14,
    padding: 4,
    marginBottom: 14,
    gap: 4,
  },
  rulesTabBtn: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    borderRadius: 11,
  },
  rulesTabBtnActive: {
    backgroundColor: '#1e293b',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  rulesTabText: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  rulesTabTextActive: {
    color: '#ffffff',
    fontWeight: '900',
  },
  rulesScroll: {
    marginVertical: 4,
  },
  guideContainer: {
    gap: 12,
    paddingBottom: 20,
  },
  guideStepCard: {
    backgroundColor: 'rgba(15, 23, 42, 0.6)',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  guideStepHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 6,
  },
  stepNumBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
  },
  guideStepTitle: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
  },
  guideStepDesc: {
    color: '#94a3b8',
    fontSize: 11,
    lineHeight: 16,
  },
  victoryCard: {
    backgroundColor: 'rgba(30, 27, 75, 0.5)',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.3)',
    marginTop: 4,
  },
  victoryTitle: {
    color: '#fbbf24',
    fontSize: 13,
    fontWeight: '900',
    marginBottom: 8,
    letterSpacing: 0.8,
  },
  victoryLine: {
    color: '#cbd5e1',
    fontSize: 11,
    lineHeight: 18,
    marginBottom: 4,
  },
  rolesListContainer: {
    gap: 12,
    paddingBottom: 24,
  },
  factionBlock: {
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  factionBlockMafia: {
    backgroundColor: 'rgba(239, 68, 68, 0.06)',
    borderLeftWidth: 4,
    borderLeftColor: '#ef4444',
  },
  factionBlockPeace: {
    backgroundColor: 'rgba(56, 189, 248, 0.06)',
    borderLeftWidth: 4,
    borderLeftColor: '#38bdf8',
  },
  factionBlockNeutrals: {
    backgroundColor: 'rgba(245, 158, 11, 0.06)',
    borderLeftWidth: 4,
    borderLeftColor: '#f59e0b',
  },
  factionBlockSpecials: {
    backgroundColor: 'rgba(192, 132, 252, 0.06)',
    borderLeftWidth: 4,
    borderLeftColor: '#c084fc',
  },
  factionBlockHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
    paddingBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  factionBlockTitle: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  roleDetailRow: {
    marginBottom: 8,
  },
  roleDetailName: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 2,
  },
  roleDetailDesc: {
    color: '#94a3b8',
    fontSize: 11,
    lineHeight: 15,
  },
});
