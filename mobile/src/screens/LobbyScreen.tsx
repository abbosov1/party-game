import React from 'react';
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
import { LobbyState, Player } from '../types';
import { Avatar } from '../components/Avatar';
import { wsService } from '../services/websocket';

interface LobbyScreenProps {
  lobbyState: LobbyState | null;
  myPlayerId: string;
  serverHost: string;
  serverPort: string;
  onLeaveRoom: () => void;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  lobbyState,
  myPlayerId,
  serverHost,
  serverPort,
  onLeaveRoom,
}) => {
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

  const handleShareCode = async () => {
    try {
      await Share.share({
        message: `Заходи в нашу игру «Мафия»! Открой приложение и введи код комнаты: ${lobbyState.room_code}`,
      });
    } catch (err: any) {
      console.log('Error sharing:', err.message);
    }
  };

  const handleLeaveLobby = async () => {
    try {
      wsService.send({ type: 'leave_room' });
      await fetch(`http://${serverHost}:${serverPort}/api/rooms/leave`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: lobbyState.room_code,
          player_id: myPlayerId,
        }),
      });
    } catch (e) {
      // ignore
    }
    onLeaveRoom();
  };

  const handleStartGame = () => {
    if (!canStart) {
      Alert.alert(
        'Нужно больше игроков',
        `Для игры в Мафию нужно минимум 3 игрока. Сейчас в комнате: ${playersCount}. Сообщите друзьям код: ${lobbyState.room_code}`
      );
      return;
    }
    // Host starts immediately without waiting for ready buttons
    wsService.send({ type: 'start_game' });
  };

  const handleToggleMic = () => {
    wsService.send({ type: 'toggle_mic' });
  };

  const handleToggleDeafen = () => {
    wsService.send({ type: 'toggle_deafen' });
  };

  const me = lobbyState.players.find((p) => p.id === myPlayerId);

  return (
    <View style={styles.container}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.leaveBtn} onPress={handleLeaveLobby}>
          <Ionicons name="log-out-outline" size={20} color="#f87171" />
          <Text style={styles.leaveText}>Покинуть лобби</Text>
        </TouchableOpacity>

        {/* Audio Quick Controls */}
        <View style={styles.audioControls}>
          <TouchableOpacity
            style={[styles.audioIconBtn, me?.mic_muted && styles.audioIconBtnActive]}
            onPress={handleToggleMic}
          >
            <Ionicons
              name={me?.mic_muted ? 'mic-off' : 'mic'}
              size={18}
              color={me?.mic_muted ? '#f87171' : '#4ade80'}
            />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.audioIconBtn, me?.deafened && styles.audioIconBtnActive]}
            onPress={handleToggleDeafen}
          >
            <Ionicons
              name={me?.deafened ? 'volume-mute' : 'volume-high'}
              size={18}
              color={me?.deafened ? '#f87171' : '#38bdf8'}
            />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Room Code Card */}
        <View style={styles.codeCard}>
          <Text style={styles.codeLabel}>КОД ВАШЕЙ КОМНАТЫ</Text>
          <Text style={styles.codeText}>{lobbyState.room_code}</Text>
          <TouchableOpacity style={styles.shareBtn} onPress={handleShareCode}>
            <FontAwesome5 name="share-alt" size={14} color="#38bdf8" />
            <Text style={styles.shareText}>Поделиться кодом со студентами</Text>
          </TouchableOpacity>
        </View>

        {/* Game Mode Info */}
        <View style={styles.gameCard}>
          <View style={styles.gameIconCircle}>
            <FontAwesome5 name="user-secret" size={26} color="#ef4444" />
          </View>
          <View style={{ flex: 1, marginLeft: 14 }}>
            <Text style={styles.gameTitle}>ГОРОДСКАЯ МАФИЯ 2.0</Text>
            <Text style={styles.gameSubtitle}>
              Шериф (Проверка/Выстрел), Дон, Доктор, Шут и Голосовой чат
            </Text>
          </View>
        </View>

        {/* Player List */}
        <View style={styles.playersSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              УЧАСТНИКИ В ЛОББИ ({playersCount}/30)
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
                    micMuted={p.mic_muted}
                    deafened={p.deafened}
                  />
                  <Text style={styles.playerName} numberOfLines={1}>
                    {p.nickname} {isMe && '(Вы)'}
                  </Text>
                  {p.is_host && <Text style={styles.hostBadge}>ВЕДУЩИЙ</Text>}
                </View>
              );
            })}
          </View>
        </View>
      </ScrollView>

      {/* Start Game / Waiting Bar */}
      <View style={styles.bottomArea}>
        {isHost ? (
          <TouchableOpacity
            style={[styles.startBtn, !canStart && styles.startBtnDisabled]}
            onPress={handleStartGame}
          >
            <FontAwesome5 name="play" size={16} color="#ffffff" />
            <Text style={styles.startBtnText}>
              {canStart
                ? 'НАЧАТЬ ИГРУ'
                : `ОЖИДАНИЕ ИГРОКОВ (${playersCount}/3)`}
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.waitingNotice}>
            <Ionicons name="time-outline" size={20} color="#38bdf8" />
            <Text style={styles.waitingText}>
              Создатель комнаты запустит игру вручную...
            </Text>
          </View>
        )}
      </View>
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
  audioControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  audioIconBtn: {
    backgroundColor: '#1e293b',
    borderRadius: 18,
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  audioIconBtnActive: {
    borderColor: '#f87171',
    backgroundColor: 'rgba(248, 113, 113, 0.15)',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 110,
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
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  codeText: {
    color: '#38bdf8',
    fontSize: 42,
    fontWeight: '900',
    letterSpacing: 6,
    marginVertical: 4,
  },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    marginTop: 6,
  },
  shareText: {
    color: '#38bdf8',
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
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  gameSubtitle: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 2,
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
  hostBadge: {
    color: '#fbbf24',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  bottomArea: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 20,
    backgroundColor: 'rgba(9, 13, 22, 0.95)',
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
  },
  startBtn: {
    backgroundColor: '#ef4444',
    borderRadius: 14,
    paddingVertical: 16,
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
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1,
  },
  waitingNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
  },
  waitingText: {
    color: '#94a3b8',
    fontSize: 14,
    fontWeight: '600',
  },
});
