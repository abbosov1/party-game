import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Share,
  Alert,
} from 'react-native';
import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import { LobbyState, Player, UserProfile } from '../types';
import { Avatar } from '../components/Avatar';
import { InGameVoiceHUD } from '../components/InGameVoiceHUD';
import { VoiceModerationModal } from '../components/VoiceModerationModal';
import { VoiceSpeakingWaves } from '../components/VoiceSpeakingWaves';
import { InviteFriendsModal } from '../components/InviteFriendsModal';
import { wsService } from '../services/websocket';
import { voiceService, VoiceState } from '../services/voice';
import { buildHttpUrl } from '../constants';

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
  const [voiceState, setVoiceState] = useState<VoiceState>(voiceService.getState());
  const [showModerationModal, setShowModerationModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);

  useEffect(() => {
    // Reset mic and speaker to default MUTED/OFF when entering lobby
    voiceService.resetRoomState();
    return voiceService.subscribe(setVoiceState);
  }, []);

  if (!lobbyState) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Подключение к комнате...</Text>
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
        message: `Присоединяйся к игре в Мафию! Открой Mafia Online и введи код комнаты: ${lobbyState.room_code}`,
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
        'Нужно больше игроков',
        `Для начала игры в Мафию требуется минимум 3 игрока. Сейчас в комнате: ${playersCount}. Пригласите друзей по коду: ${lobbyState.room_code}`
      );
      return;
    }
    wsService.send({ type: 'start_game' });
  };

  return (
    <View style={styles.container}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.leaveBtn} onPress={handleLeaveLobby}>
          <Ionicons name="log-out-outline" size={20} color="#f87171" />
          <Text style={styles.leaveText}>Выйти</Text>
        </TouchableOpacity>

        <View style={styles.statusPill}>
          <View style={styles.greenDot} />
          <Text style={styles.statusText}>ЛОББИ</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Room Code Card */}
        <View style={styles.codeCard}>
          <Text style={styles.codeLabel}>КОД ВАШЕЙ КОМНАТЫ</Text>
          <Text style={styles.codeText}>{lobbyState.room_code}</Text>

          <View style={styles.codeActionRow}>
            <TouchableOpacity style={styles.shareBtn} onPress={handleShareCode}>
              <FontAwesome5 name="share-alt" size={13} color="#38bdf8" />
              <Text style={styles.shareText}>Поделиться</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.inviteFriendsBtn}
              onPress={() => setShowInviteModal(true)}
            >
              <FontAwesome5 name="user-friends" size={13} color="#ffffff" />
              <Text style={styles.inviteFriendsText}>Пригласить друзей</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Game Mode Info */}
        <View style={styles.gameCard}>
          <View style={styles.gameIconCircle}>
            <FontAwesome5 name="user-secret" size={26} color="#ef4444" />
          </View>
          <View style={{ flex: 1, marginLeft: 14 }}>
            <Text style={styles.gameTitle}>МАФИЯ</Text>
            <Text style={styles.gameSubtitle}>
              Комиссар (проверка/выстрел), Дон, Доктор, Джэстер и голосовой чат
            </Text>
          </View>
        </View>

        {/* Player List */}
        <View style={styles.playersSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              ИГРОКИ В КОМНАТЕ ({playersCount}/30)
            </Text>
          </View>

          <View style={styles.playerGrid}>
            {lobbyState.players.map((p: Player) => {
              const isMe = p.id === myPlayerId;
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
                      @{p.nickname} {isMe && '(Вы)'}
                    </Text>
                    <VoiceSpeakingWaves
                      isSpeaking={voiceState.speakingPlayerIds.includes(p.id)}
                      size="small"
                    />
                  </View>

                  {Boolean(p.university) && (
                    <Text style={styles.playerUniText} numberOfLines={1}>
                      🎓 {p.university}
                    </Text>
                  )}

                  {p.is_host && <Text style={styles.hostBadge}>ВЕДУЩИЙ (HOST)</Text>}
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
              style={[styles.startBtn, !canStart && styles.startBtnDisabled]}
              onPress={handleStartGame}
            >
              <FontAwesome5 name="play" size={15} color="#ffffff" />
              <Text style={styles.startBtnText}>
                {canStart ? 'НАЧАТЬ ИГРУ' : `ОЖИДАНИЕ ИГРОКОВ (${playersCount}/3)`}
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.waitingNotice}>
              <Ionicons name="time-outline" size={20} color="#38bdf8" />
              <Text style={styles.waitingText}>Ожидание запуска ведущим...</Text>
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
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#090d16',
    paddingTop: 50,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#090d16',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    color: '#94a3b8',
    fontSize: 16,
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
    padding: 6,
  },
  leaveText: {
    color: '#f87171',
    fontSize: 14,
    fontWeight: '700',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1e293b',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 6,
  },
  greenDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10b981',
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
    backgroundColor: '#131b2e',
    borderRadius: 18,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1e293b',
    marginBottom: 16,
  },
  codeLabel: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  codeText: {
    color: '#38bdf8',
    fontSize: 40,
    fontWeight: '900',
    letterSpacing: 6,
    marginVertical: 4,
  },
  codeActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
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
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
  },
  inviteFriendsText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  gameCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#131b2e',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 20,
  },
  gameIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gameTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  gameSubtitle: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
  playersSection: {
    marginBottom: 20,
  },
  sectionHeader: {
    marginBottom: 12,
  },
  sectionTitle: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  playerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  playerCard: {
    width: '48%',
    backgroundColor: '#131b2e',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  myPlayerCard: {
    borderColor: '#6366f1',
    backgroundColor: 'rgba(99, 102, 241, 0.08)',
  },
  playerName: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 8,
  },
  playerUniText: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  hostBadge: {
    color: '#fbbf24',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginTop: 3,
  },
  fixedFooter: {
    backgroundColor: '#0d1322',
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 24,
    gap: 10,
  },
  actionRow: {
    width: '100%',
  },
  startBtn: {
    backgroundColor: '#ef4444',
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: '#ef4444',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 6,
  },
  startBtnDisabled: {
    backgroundColor: '#374151',
    shadowOpacity: 0,
    elevation: 0,
  },
  startBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1,
  },
  waitingNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#131b2e',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    gap: 8,
    paddingVertical: 12,
  },
  waitingText: {
    color: '#94a3b8',
    fontSize: 14,
    fontWeight: '600',
  },
});
