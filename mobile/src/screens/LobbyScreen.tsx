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
import { FontAwesome5, Ionicons, MaterialIcons } from '@expo/vector-icons';
import { LobbyState, Player } from '../types';
import { Avatar } from '../components/Avatar';
import { wsService } from '../services/websocket';

interface LobbyScreenProps {
  lobbyState: LobbyState | null;
  myPlayerId: string;
  onLeaveRoom: () => void;
}

export const LobbyScreen: React.FC<LobbyScreenProps> = ({
  lobbyState,
  myPlayerId,
  onLeaveRoom,
}) => {
  if (!lobbyState) {
    return (
      <View style={styles.loadingContainer}>
        <Text style={styles.loadingText}>Connecting to party room...</Text>
      </View>
    );
  }

  const isHost = lobbyState.host_id === myPlayerId;
  const playersCount = lobbyState.players.length;
  const canStart = playersCount >= 3;

  const handleShareCode = async () => {
    try {
      await Share.share({
        message: `Join our Campus Party game! Open the app and enter Room Code: ${lobbyState.room_code}`,
      });
    } catch (err: any) {
      console.log('Error sharing:', err.message);
    }
  };

  const handleStartGame = () => {
    if (!canStart) {
      Alert.alert(
        'More Players Needed',
        `Campus Mafia needs at least 3 players. Currently ${playersCount} joined. Tell your classmates to enter code: ${lobbyState.room_code}!`
      );
      return;
    }
    wsService.send({ type: 'start_game' });
  };

  return (
    <View style={styles.container}>
      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity style={styles.leaveBtn} onPress={onLeaveRoom}>
          <Ionicons name="arrow-back" size={20} color="#94a3b8" />
          <Text style={styles.leaveText}>Leave</Text>
        </TouchableOpacity>
        <View style={styles.statusPill}>
          <View style={styles.greenDot} />
          <Text style={styles.statusText}>LOBBY</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Room Code Card */}
        <View style={styles.codeCard}>
          <Text style={styles.codeLabel}>ROOM CODE</Text>
          <Text style={styles.codeText}>{lobbyState.room_code}</Text>
          <TouchableOpacity style={styles.shareBtn} onPress={handleShareCode}>
            <FontAwesome5 name="share-alt" size={14} color="#38bdf8" />
            <Text style={styles.shareText}>Share Code with Classmates</Text>
          </TouchableOpacity>
        </View>

        {/* Selected Game Card */}
        <View style={styles.gameCard}>
          <View style={styles.gameIconCircle}>
            <FontAwesome5 name="user-secret" size={26} color="#ef4444" />
          </View>
          <View style={{ flex: 1, marginLeft: 14 }}>
            <Text style={styles.gameTitle}>CAMPUS MAFIA</Text>
            <Text style={styles.gameSubtitle}>
              {playersCount} {playersCount === 1 ? 'student' : 'students'} ready · Min 3 required
            </Text>
          </View>
        </View>

        {/* Player List */}
        <View style={styles.playersSection}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              CLASSMATES IN ROOM ({playersCount}/30)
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
                  />
                  <Text style={styles.playerName} numberOfLines={1}>
                    {p.nickname} {isMe && '(You)'}
                  </Text>
                  {p.is_host && <Text style={styles.hostBadge}>HOST</Text>}
                </View>
              );
            })}
          </View>
        </View>
      </ScrollView>

      {/* Bottom Start Game Area */}
      <View style={styles.bottomArea}>
        {isHost ? (
          <TouchableOpacity
            style={[styles.startBtn, !canStart && styles.startBtnDisabled]}
            onPress={handleStartGame}
          >
            <FontAwesome5 name="play" size={18} color="#ffffff" />
            <Text style={styles.startBtnText}>
              {canStart
                ? 'START CAMPUS MAFIA'
                : `WAITING FOR PLAYERS (${playersCount}/3)`}
            </Text>
          </TouchableOpacity>
        ) : (
          <View style={styles.waitingNotice}>
            <Ionicons name="time-outline" size={20} color="#38bdf8" />
            <Text style={styles.waitingText}>
              Waiting for host to launch the match...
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
    color: '#94a3b8',
    fontSize: 15,
    fontWeight: '600',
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
    paddingBottom: 100,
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
    fontSize: 40,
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
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  gameSubtitle: {
    color: '#94a3b8',
    fontSize: 13,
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
