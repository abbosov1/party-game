import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import { Ionicons, FontAwesome5 } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { voiceService, VoiceState } from '../services/voice';

interface VoiceChatBarProps {
  channelLabel?: string;
  disabled?: boolean;
}

export const VoiceChatBar: React.FC<VoiceChatBarProps> = ({
  channelLabel = 'VOICE CHAT',
  disabled = false,
}) => {
  const [voiceState, setVoiceState] = useState<VoiceState>(voiceService.getState());
  const [isTapMode, setIsTapMode] = useState<boolean>(false);

  useEffect(() => {
    const unsub = voiceService.subscribe((newState) => {
      setVoiceState(newState);
    });
    return () => unsub();
  }, []);

  const handlePressIn = async () => {
    if (disabled || isTapMode) return;
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {}
    await voiceService.startRecording();
  };

  const handlePressOut = async () => {
    if (disabled || isTapMode) return;
    if (voiceState.isRecording) {
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch (e) {}
      await voiceService.stopAndSendRecording();
    }
  };

  const handleTapToggle = async () => {
    if (disabled) return;
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
    } catch (e) {}

    if (voiceState.isRecording) {
      await voiceService.stopAndSendRecording();
    } else {
      await voiceService.startRecording();
    }
  };

  const handleCancel = async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (e) {}
    await voiceService.cancelRecording();
  };

  const handleToggleDeafen = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (e) {}
    voiceService.toggleMasterSpeaker();
  };

  return (
    <View style={styles.container}>
      {/* 1. Active Speaker Banner */}
      {voiceState.activeSpeaker && !voiceState.isSpeakerMuted && (
        <View style={styles.speakingBanner}>
          <Ionicons name="volume-high" size={16} color="#10b981" />
          <Text style={styles.speakingText}>
            <Text style={{ fontWeight: '800', color: '#10b981' }}>
              {voiceState.activeSpeaker.name}
            </Text>{' '}
            is speaking...
          </Text>
          <View style={styles.audioWaveIndicator}>
            <View style={[styles.waveBar, { height: 12 }]} />
            <View style={[styles.waveBar, { height: 18 }]} />
            <View style={[styles.waveBar, { height: 10 }]} />
          </View>
        </View>
      )}

      {/* 2. Main Voice Action Row */}
      <View style={styles.row}>
        {/* Deafen / Mute Incoming Voices Button */}
        <TouchableOpacity
          style={[
            styles.secondaryBtn,
            voiceState.isSpeakerMuted && styles.secondaryBtnActive,
          ]}
          onPress={handleToggleDeafen}
        >
          <Ionicons
            name={voiceState.isSpeakerMuted ? 'volume-mute' : 'volume-high'}
            size={18}
            color={voiceState.isSpeakerMuted ? '#ef4444' : '#94a3b8'}
          />
          <Text
            style={[
              styles.secondaryBtnText,
              voiceState.isSpeakerMuted && { color: '#ef4444' },
            ]}
          >
            {voiceState.isSpeakerMuted ? 'MUTED' : 'SPEAKER'}
          </Text>
        </TouchableOpacity>

        {/* Center Microphone Button */}
        {isTapMode ? (
          <TouchableOpacity
            style={[
              styles.micBtn,
              voiceState.isRecording && styles.micBtnRecording,
              disabled && styles.btnDisabled,
            ]}
            onPress={handleTapToggle}
            disabled={disabled}
          >
            <FontAwesome5
              name={voiceState.isRecording ? 'stop' : 'microphone'}
              size={18}
              color="#ffffff"
            />
            <Text style={styles.micBtnText}>
              {voiceState.isRecording
                ? `STOP (${voiceState.recordingSeconds}s)`
                : 'TAP TO TALK'}
            </Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[
              styles.micBtn,
              voiceState.isRecording && styles.micBtnRecording,
              disabled && styles.btnDisabled,
            ]}
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            disabled={disabled}
            activeOpacity={0.8}
          >
            <FontAwesome5
              name="microphone"
              size={18}
              color="#ffffff"
            />
            <Text style={styles.micBtnText}>
              {voiceState.isRecording
                ? `SPEAKING (${voiceState.recordingSeconds}s)...`
                : 'HOLD TO SPEAK'}
            </Text>
          </TouchableOpacity>
        )}

        {/* Mode Toggle (Hold vs Tap) / Cancel */}
        {voiceState.isRecording ? (
          <TouchableOpacity style={styles.cancelBtn} onPress={handleCancel}>
            <Ionicons name="close-circle" size={20} color="#ef4444" />
            <Text style={styles.cancelBtnText}>CANCEL</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.modeToggleBtn}
            onPress={() => setIsTapMode(!isTapMode)}
          >
            <Ionicons
              name={isTapMode ? 'finger-print' : 'hand-left'}
              size={16}
              color="#a855f7"
            />
            <Text style={styles.modeToggleText}>
              {isTapMode ? 'TAP MODE' : 'HOLD MODE'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* 3. Small Channel & Anti-Cheat Subtext */}
      <View style={styles.footerRow}>
        <Text style={styles.channelBadge}>🎙️ {channelLabel}</Text>
        <Text style={styles.hintText}>
          {isTapMode
            ? 'Tap once to start, tap again to broadcast'
            : 'Hold button while talking, release to send'}
        </Text>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#1e293b',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#334155',
    padding: 10,
    marginVertical: 6,
  },
  speakingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#064e3b',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    marginBottom: 8,
    gap: 8,
  },
  speakingText: {
    flex: 1,
    color: '#d1fae5',
    fontSize: 12,
    fontWeight: '600',
  },
  audioWaveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  waveBar: {
    width: 3,
    backgroundColor: '#10b981',
    borderRadius: 2,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  micBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#6366f1',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    gap: 8,
    elevation: 3,
    shadowColor: '#6366f1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  micBtnRecording: {
    backgroundColor: '#dc2626',
    borderWidth: 2,
    borderColor: '#fca5a5',
  },
  btnDisabled: {
    opacity: 0.4,
  },
  micBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  secondaryBtn: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0f172a',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    minWidth: 62,
    gap: 2,
  },
  secondaryBtnActive: {
    borderColor: '#ef4444',
    backgroundColor: '#450a0a',
  },
  secondaryBtnText: {
    color: '#94a3b8',
    fontSize: 9,
    fontWeight: '700',
  },
  modeToggleBtn: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0f172a',
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    minWidth: 68,
    gap: 2,
  },
  modeToggleText: {
    color: '#c084fc',
    fontSize: 9,
    fontWeight: '700',
  },
  cancelBtn: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#450a0a',
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#ef4444',
    minWidth: 68,
    gap: 2,
  },
  cancelBtnText: {
    color: '#ef4444',
    fontSize: 9,
    fontWeight: '800',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    paddingHorizontal: 4,
  },
  channelBadge: {
    color: '#94a3b8',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  hintText: {
    color: '#64748b',
    fontSize: 10,
    fontStyle: 'italic',
  },
});
