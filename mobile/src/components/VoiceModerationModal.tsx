import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Pressable,
} from 'react-native';
import { FontAwesome5, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Player } from '../types';
import { Avatar } from './Avatar';
import { voiceService, VoiceState, VoiceChannel, MicMode } from '../services/voice';
import { VoiceSpeakingWaves } from './VoiceSpeakingWaves';

interface VoiceModerationModalProps {
  visible: boolean;
  onClose: () => void;
  players: Player[];
  myPlayerId: string;
}

export const VoiceModerationModal: React.FC<VoiceModerationModalProps> = ({
  visible,
  onClose,
  players,
  myPlayerId,
}) => {
  const [voiceState, setVoiceState] = useState<VoiceState>(voiceService.getState());

  useEffect(() => {
    return voiceService.subscribe(setVoiceState);
  }, []);

  const handleToggleMutePlayer = (playerId: string) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {}
    voiceService.toggleMutePlayer(playerId);
  };

  const handleSetVolume = (playerId: string, vol: number) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (e) {}
    voiceService.setPlayerVolume(playerId, vol);
  };

  const handleSelectChannel = (channel: VoiceChannel) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {}
    voiceService.setChannel(channel);
  };

  const handleSelectMode = (mode: MicMode) => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {}
    voiceService.setMicMode(mode);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={true}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalContent}>
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <MaterialCommunityIcons name="account-voice" size={24} color="#38bdf8" />
              <View>
                <Text style={styles.headerTitle}>VOICE & MODERATION</Text>
                <Text style={styles.headerSubtitle}>
                  PUBG / MLBB Style Audio Controls & Local Muting
                </Text>
              </View>
            </View>
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Ionicons name="close" size={22} color="#ffffff" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.scrollBody} contentContainerStyle={{ paddingBottom: 30 }}>
            {/* 1. CHANNEL SELECTION (ALL vs TEAM) */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionLabel}>VOICE CHANNEL (TRANSMIT)</Text>
              <View style={styles.segmentedRow}>
                <TouchableOpacity
                  style={[
                    styles.segmentBtn,
                    voiceState.channel === 'all' && styles.segmentBtnActive,
                  ]}
                  onPress={() => handleSelectChannel('all')}
                >
                  <Ionicons
                    name="globe-outline"
                    size={16}
                    color={voiceState.channel === 'all' ? '#10b981' : '#94a3b8'}
                  />
                  <Text
                    style={[
                      styles.segmentText,
                      voiceState.channel === 'all' && styles.segmentTextActive,
                    ]}
                  >
                    ALL CHAT
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.segmentBtn,
                    voiceState.channel === 'team' && styles.segmentBtnActive,
                  ]}
                  onPress={() => handleSelectChannel('team')}
                >
                  <Ionicons
                    name="shield-outline"
                    size={16}
                    color={voiceState.channel === 'team' ? '#10b981' : '#94a3b8'}
                  />
                  <Text
                    style={[
                      styles.segmentText,
                      voiceState.channel === 'team' && styles.segmentTextActive,
                    ]}
                  >
                    TEAM ONLY
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* 2. MIC MODE (PTT vs OPEN MIC) */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionLabel}>MICROPHONE MODE</Text>
              <View style={styles.segmentedRow}>
                <TouchableOpacity
                  style={[
                    styles.segmentBtn,
                    voiceState.micMode === 'ptt' && styles.segmentBtnActive,
                  ]}
                  onPress={() => handleSelectMode('ptt')}
                >
                  <FontAwesome5
                    name="hand-pointer"
                    size={14}
                    color={voiceState.micMode === 'ptt' ? '#38bdf8' : '#94a3b8'}
                  />
                  <Text
                    style={[
                      styles.segmentText,
                      voiceState.micMode === 'ptt' && styles.segmentTextActive,
                    ]}
                  >
                    PUSH-TO-TALK (PTT)
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.segmentBtn,
                    voiceState.micMode === 'open_mic' && styles.segmentBtnActive,
                  ]}
                  onPress={() => handleSelectMode('open_mic')}
                >
                  <Ionicons
                    name="mic"
                    size={16}
                    color={voiceState.micMode === 'open_mic' ? '#38bdf8' : '#94a3b8'}
                  />
                  <Text
                    style={[
                      styles.segmentText,
                      voiceState.micMode === 'open_mic' && styles.segmentTextActive,
                    ]}
                  >
                    OPEN MIC
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* 3. MASTER AUDIO TOGGLES */}
            <View style={styles.sectionCard}>
              <Text style={styles.sectionLabel}>MASTER CONTROLS</Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <TouchableOpacity
                  style={[
                    styles.masterToggle,
                    voiceState.isMicMuted && styles.masterToggleMuted,
                  ]}
                  onPress={() => voiceService.toggleMicMute()}
                >
                  <Ionicons
                    name={voiceState.isMicMuted ? 'mic-off' : 'mic'}
                    size={18}
                    color={voiceState.isMicMuted ? '#ef4444' : '#10b981'}
                  />
                  <Text style={styles.masterToggleText}>
                    {voiceState.isMicMuted ? 'UNMUTE MIC' : 'MUTE MIC'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.masterToggle,
                    voiceState.isSpeakerMuted && styles.masterToggleMuted,
                  ]}
                  onPress={() => voiceService.toggleMasterSpeaker()}
                >
                  <Ionicons
                    name={voiceState.isSpeakerMuted ? 'volume-mute' : 'volume-high'}
                    size={18}
                    color={voiceState.isSpeakerMuted ? '#ef4444' : '#38bdf8'}
                  />
                  <Text style={styles.masterToggleText}>
                    {voiceState.isSpeakerMuted ? 'ENABLE AUDIO' : 'MUTE ALL (DEAFEN)'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* 4. PLAYER LIST & LOCAL MUTING */}
            <View style={styles.playersSection}>
              <View style={styles.sectionHeaderRow}>
                <Text style={styles.sectionLabel}>
                  PARTICIPANTS & LOCAL MUTING ({players.length})
                </Text>
                <Text style={styles.sectionHelp}>
                  Tap speaker to mute locally
                </Text>
              </View>

              {players.map((p) => {
                const isMe = p.id === myPlayerId;
                const isLocallyMuted = voiceState.localMutedPlayerIds.includes(p.id);
                const isSpeaking = voiceState.speakingPlayerIds.includes(p.id);
                const currentVol = voiceState.playerVolumes[p.id] ?? 1.0;

                return (
                  <View
                    key={p.id}
                    style={[
                      styles.playerRow,
                      isMe && styles.myPlayerRow,
                      isLocallyMuted && styles.playerRowMuted,
                    ]}
                  >
                    {/* Left: Avatar & Nickname */}
                    <View style={styles.playerInfo}>
                      <Avatar
                        name={p.nickname}
                        color={p.avatar_color}
                        size={38}
                        isHost={p.is_host}
                        isSpeaking={isSpeaking}
                        isMutedLocally={isLocallyMuted}
                        isDead={p.is_alive === false}
                      />
                      <View style={{ marginLeft: 10, flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={styles.playerName} numberOfLines={1}>
                            {p.nickname} {isMe ? '(You)' : ''}
                          </Text>
                          {p.role && (
                            <View style={styles.roleTag}>
                              <Text style={styles.roleTagText}>{p.role.toUpperCase()}</Text>
                            </View>
                          )}
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                          {isSpeaking && (
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                              <Text style={styles.speakingText}>Speaking</Text>
                              <VoiceSpeakingWaves isSpeaking={true} size="small" />
                            </View>
                          )}
                          {isLocallyMuted && (
                            <Text style={styles.mutedText}>Locally Muted</Text>
                          )}
                        </View>
                      </View>
                    </View>

                    {/* Right: Local Mute & Volume Controls */}
                    {!isMe ? (
                      <View style={styles.playerControls}>
                        {/* Quick Volume Multipliers */}
                        {!isLocallyMuted && (
                          <View style={styles.volPillGroup}>
                            {[0.5, 1.0].map((v) => (
                              <TouchableOpacity
                                key={v}
                                style={[
                                  styles.volPill,
                                  currentVol === v && styles.volPillActive,
                                ]}
                                onPress={() => handleSetVolume(p.id, v)}
                              >
                                <Text
                                  style={[
                                    styles.volPillText,
                                    currentVol === v && styles.volPillTextActive,
                                  ]}
                                >
                                  {Math.round(v * 100)}%
                                </Text>
                              </TouchableOpacity>
                            ))}
                          </View>
                        )}

                        {/* Local Mute/Unmute Toggle Button */}
                        <TouchableOpacity
                          style={[
                            styles.muteBtn,
                            isLocallyMuted ? styles.muteBtnActive : styles.muteBtnInactive,
                          ]}
                          onPress={() => handleToggleMutePlayer(p.id)}
                          activeOpacity={0.7}
                        >
                          <Ionicons
                            name={isLocallyMuted ? 'volume-mute' : 'volume-high'}
                            size={18}
                            color={isLocallyMuted ? '#ffffff' : '#10b981'}
                          />
                          <Text
                            style={[
                              styles.muteBtnLabel,
                              isLocallyMuted && { color: '#ffffff' },
                            ]}
                          >
                            {isLocallyMuted ? 'MUTED' : 'MUTE'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <View style={styles.youBadge}>
                        <Text style={styles.youBadgeText}>YOU</Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#0f172a',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '88%',
    borderWidth: 1,
    borderColor: '#334155',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  headerTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  headerSubtitle: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    backgroundColor: '#1e293b',
    borderRadius: 20,
  },
  scrollBody: {
    paddingHorizontal: 20,
    paddingTop: 16,
  },
  sectionCard: {
    backgroundColor: '#131d35',
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  sectionLabel: {
    color: '#94a3b8',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sectionHelp: {
    color: '#64748b',
    fontSize: 10,
  },
  segmentedRow: {
    flexDirection: 'row',
    gap: 8,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1e293b',
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
    borderWidth: 1,
    borderColor: '#334155',
  },
  segmentBtnActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderColor: '#10b981',
  },
  segmentText: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '800',
  },
  segmentTextActive: {
    color: '#10b981',
  },
  masterToggle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1e293b',
    paddingVertical: 10,
    borderRadius: 10,
    gap: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  masterToggleMuted: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderColor: '#ef4444',
  },
  masterToggleText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  playersSection: {
    marginTop: 4,
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#131d35',
    borderRadius: 12,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  myPlayerRow: {
    borderColor: '#38bdf8',
    backgroundColor: 'rgba(56, 189, 248, 0.08)',
  },
  playerRowMuted: {
    opacity: 0.8,
    borderColor: '#ef4444',
  },
  playerInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  playerName: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  roleTag: {
    backgroundColor: '#1e293b',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  roleTagText: {
    color: '#fbbf24',
    fontSize: 9,
    fontWeight: '800',
  },
  speakingText: {
    color: '#10b981',
    fontSize: 10,
    fontWeight: '700',
  },
  mutedText: {
    color: '#ef4444',
    fontSize: 10,
    fontWeight: '700',
  },
  playerControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  volPillGroup: {
    flexDirection: 'row',
    gap: 4,
  },
  volPill: {
    backgroundColor: '#1e293b',
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#334155',
  },
  volPillActive: {
    backgroundColor: '#38bdf8',
    borderColor: '#38bdf8',
  },
  volPillText: {
    color: '#94a3b8',
    fontSize: 9,
    fontWeight: '700',
  },
  volPillTextActive: {
    color: '#0f172a',
    fontWeight: '800',
  },
  muteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
    borderWidth: 1,
  },
  muteBtnInactive: {
    backgroundColor: '#1e293b',
    borderColor: '#334155',
  },
  muteBtnActive: {
    backgroundColor: '#ef4444',
    borderColor: '#ef4444',
  },
  muteBtnLabel: {
    color: '#10b981',
    fontSize: 10,
    fontWeight: '800',
  },
  youBadge: {
    backgroundColor: '#1e293b',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#38bdf8',
  },
  youBadgeText: {
    color: '#38bdf8',
    fontSize: 10,
    fontWeight: '800',
  },
});
