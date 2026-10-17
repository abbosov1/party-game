import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Pressable,
} from 'react-native';
import { FontAwesome5, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { voiceService, VoiceState } from '../services/voice';
import { VoiceSpeakingWaves } from './VoiceSpeakingWaves';

interface InGameVoiceHUDProps {
  onOpenModeration: () => void;
  showPttButton?: boolean;
}

export const InGameVoiceHUD: React.FC<InGameVoiceHUDProps> = ({
  onOpenModeration,
  showPttButton = true,
}) => {
  const [voiceState, setVoiceState] = useState<VoiceState>(voiceService.getState());

  useEffect(() => {
    return voiceService.subscribe(setVoiceState);
  }, []);

  // Quick Mic Toggle
  const handleMicPress = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {}

    if (voiceState.micMode === 'ptt') {
      // In PTT mode, tap opens settings or informs user to hold PTT button
      onOpenModeration();
    } else {
      voiceService.toggleMicMute();
    }
  };

  // Quick Speaker Toggle (All -> Team -> Mute All)
  const handleSpeakerPress = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (e) {}

    if (voiceState.isSpeakerMuted) {
      voiceService.toggleMasterSpeaker(); // Unmute
      voiceService.setSpeakerChannel('all');
    } else if (voiceState.speakerChannel === 'all') {
      voiceService.setSpeakerChannel('team');
    } else {
      voiceService.toggleMasterSpeaker(); // Mute All
    }
  };

  // PTT Press & Hold
  const handlePttPressIn = async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    } catch (e) {}
    await voiceService.startRecording();
  };

  const handlePttPressOut = async () => {
    try {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {}
    await voiceService.stopAndSendRecording();
  };

  const isTransmitting = voiceState.isTransmitting;
  const mutedPlayersCount = voiceState.localMutedPlayerIds.length;

  return (
    <View style={styles.wrapper}>
      {/* HUD Quick Bar (PUBG / MLBB Style) */}
      <View style={styles.hudBar}>
        {/* 1. Microphone Control */}
        <TouchableOpacity
          style={[
            styles.hudBtn,
            isTransmitting && styles.hudBtnActive,
            voiceState.isMicMuted && styles.hudBtnMuted,
          ]}
          onPress={handleMicPress}
          activeOpacity={0.7}
        >
          <Ionicons
            name={
              voiceState.isMicMuted
                ? 'mic-off'
                : isTransmitting
                ? 'mic'
                : 'mic-outline'
            }
            size={18}
            color={
              voiceState.isMicMuted
                ? '#94a3b8'
                : isTransmitting
                ? '#10b981'
                : '#38bdf8'
            }
          />
          <View style={styles.btnTextCol}>
            <Text
              style={[
                styles.btnTitle,
                isTransmitting && { color: '#10b981' },
                voiceState.isMicMuted && { color: '#94a3b8' },
              ]}
            >
              {voiceState.isMicMuted
                ? 'MUTED'
                : isTransmitting
                ? 'TALKING'
                : voiceState.micMode === 'ptt'
                ? 'PTT'
                : 'OPEN'}
            </Text>
            <Text style={styles.btnSub}>
              {voiceState.channel.toUpperCase()}
            </Text>
          </View>
        </TouchableOpacity>

        {/* 2. Speaker Control */}
        <TouchableOpacity
          style={[
            styles.hudBtn,
            voiceState.isSpeakerMuted && styles.hudBtnMuted,
          ]}
          onPress={handleSpeakerPress}
          activeOpacity={0.7}
        >
          <Ionicons
            name={
              voiceState.isSpeakerMuted
                ? 'volume-mute'
                : voiceState.speakerChannel === 'team'
                ? 'people'
                : 'volume-high'
            }
            size={18}
            color={voiceState.isSpeakerMuted ? '#ef4444' : '#38bdf8'}
          />
          <View style={styles.btnTextCol}>
            <Text
              style={[
                styles.btnTitle,
                voiceState.isSpeakerMuted && { color: '#ef4444' },
              ]}
            >
              {voiceState.isSpeakerMuted
                ? 'MUTED'
                : voiceState.speakerChannel === 'team'
                ? 'TEAM'
                : 'ALL'}
            </Text>
            <Text style={styles.btnSub}>LISTEN</Text>
          </View>
        </TouchableOpacity>

        {/* 3. Player Moderation / Scoreboard Panel Button */}
        <TouchableOpacity
          style={[
            styles.moderationBtn,
            mutedPlayersCount > 0 && styles.moderationBtnActive,
          ]}
          onPress={onOpenModeration}
          activeOpacity={0.7}
        >
          <MaterialCommunityIcons
            name="account-voice"
            size={18}
            color={mutedPlayersCount > 0 ? '#fbbf24' : '#cbd5e1'}
          />
          <Text style={styles.moderationText}>
            PLAYERS {mutedPlayersCount > 0 ? `(${mutedPlayersCount} Muted)` : ''}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Live Speaking Activity Indicator */}
      {voiceState.activeSpeaker && !voiceState.isSpeakerMuted && (
        <View style={styles.speakerPill}>
          <View style={styles.greenPulseDot} />
          <Text style={styles.speakerPillName} numberOfLines={1}>
            {voiceState.activeSpeaker.name}
          </Text>
          <Text style={styles.speakerPillChannel}>
            [{voiceState.activeSpeaker.channel?.toUpperCase() || 'ALL'}]
          </Text>
          <VoiceSpeakingWaves isSpeaking={true} size="small" />
        </View>
      )}

      {/* Floating Push-to-Talk (PTT) Button (When in PTT mode) */}
      {showPttButton && voiceState.micMode === 'ptt' && (
        <View style={styles.pttContainer}>
          <Pressable
            style={({ pressed }) => [
              styles.pttButton,
              pressed && styles.pttButtonPressed,
              isTransmitting && styles.pttButtonActive,
            ]}
            onPressIn={handlePttPressIn}
            onPressOut={handlePttPressOut}
          >
            <View style={styles.pttIconWrap}>
              <Ionicons
                name="mic"
                size={22}
                color={isTransmitting ? '#ffffff' : '#e2e8f0'}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.pttMainText}>
                {isTransmitting
                  ? `LIVE STREAMING TO ${voiceState.channel.toUpperCase()}... (${voiceState.streamingSeconds}s)`
                  : `HOLD TO TALK (${voiceState.channel.toUpperCase()} CHAT)`}
              </Text>
              <Text style={styles.pttSubText}>
                {isTransmitting
                  ? 'Real-Time VoIP Streaming Active'
                  : 'Push-To-Talk Low Latency Voice'}
              </Text>
            </View>
            <VoiceSpeakingWaves isSpeaking={isTransmitting} size="medium" />
          </Pressable>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  hudBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    borderRadius: 14,
    padding: 6,
    borderWidth: 1,
    borderColor: '#334155',
    gap: 6,
  },
  hudBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1e293b',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    gap: 7,
    borderWidth: 1,
    borderColor: '#334155',
  },
  hudBtnActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    borderColor: '#10b981',
  },
  hudBtnMuted: {
    backgroundColor: '#0f172a',
    borderColor: '#1e293b',
    opacity: 0.85,
  },
  btnTextCol: {
    justifyContent: 'center',
  },
  btnTitle: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  btnSub: {
    color: '#64748b',
    fontSize: 9,
    fontWeight: '700',
  },
  moderationBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1e293b',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    gap: 6,
    borderWidth: 1,
    borderColor: '#334155',
  },
  moderationBtnActive: {
    borderColor: '#fbbf24',
    backgroundColor: 'rgba(251, 191, 36, 0.1)',
  },
  moderationText: {
    color: '#cbd5e1',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  speakerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 20,
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#10b981',
    gap: 6,
  },
  greenPulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10b981',
  },
  speakerPillName: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '700',
    maxWidth: 120,
  },
  speakerPillChannel: {
    color: '#38bdf8',
    fontSize: 10,
    fontWeight: '800',
  },
  pttContainer: {
    marginTop: 8,
  },
  pttButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1e293b',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: '#38bdf8',
    gap: 12,
  },
  pttButtonPressed: {
    backgroundColor: '#0f172a',
    borderColor: '#10b981',
    transform: [{ scale: 0.98 }],
  },
  pttButtonActive: {
    backgroundColor: '#064e3b',
    borderColor: '#10b981',
  },
  pttIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pttMainText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  pttSubText: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 1,
  },
});
