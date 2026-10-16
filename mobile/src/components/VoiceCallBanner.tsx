import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Linking,
  Alert,
} from 'react-native';
import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { wsService } from '../services/websocket';
import { voiceService, VoiceState } from '../services/voice';
import { buildHttpUrl } from '../constants';

interface VoiceCallBannerProps {
  roomCode: string;
  myPlayerId: string;
  myNickname: string;
  serverHost: string;
  serverPort: string;
  channelLabel?: string;
}

export const VoiceCallBanner: React.FC<VoiceCallBannerProps> = ({
  roomCode,
  myPlayerId,
  myNickname,
  serverHost,
  serverPort,
  channelLabel = 'LIVE GROUP VOICE CALL',
}) => {
  const [callCount, setCallCount] = useState<number>(0);
  const [voiceState, setVoiceState] = useState<VoiceState>(voiceService.getState());

  useEffect(() => {
    const unsubVoice = voiceService.subscribe(setVoiceState);

    const unsubWs = wsService.subscribe((data) => {
      if (data && data.type === 'voice_call_update') {
        setCallCount(data.call_participants_count || 0);
      }
    });

    return () => {
      unsubVoice();
      unsubWs();
    };
  }, []);

  const handleOpenCall = async () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {}

    const baseCallUrl = buildHttpUrl(serverHost, serverPort, `/call/${roomCode}`);
    const callUrl = `${baseCallUrl}?player=${encodeURIComponent(myNickname)}&id=${encodeURIComponent(myPlayerId)}`;

    try {
      const supported = await Linking.canOpenURL(callUrl);
      if (supported) {
        await Linking.openURL(callUrl);
      } else {
        Alert.alert(
          'Open Voice Call',
          `Open this address on your phone's browser to join the live Telegram-style call:\n\n${callUrl}`
        );
      }
    } catch (err) {
      console.error('Cannot open call URL:', err);
      Alert.alert(
        'Voice Call Link',
        `Open this link in your browser to join the call:\n\n${callUrl}`
      );
    }
  };

  return (
    <View style={styles.container}>
      {/* Top Title & Active Status */}
      <View style={styles.topRow}>
        <View style={styles.titleGroup}>
          <View style={styles.liveIndicator} />
          <Text style={styles.titleText}>{channelLabel}</Text>
        </View>

        <View style={styles.badge}>
          <Ionicons name="people" size={13} color="#10b981" />
          <Text style={styles.badgeText}>
            {callCount > 0 ? `${callCount} in Call` : 'Ready to Connect'}
          </Text>
        </View>
      </View>

      {/* Main Telegram-style Join Call Action */}
      <View style={styles.actionRow}>
        <TouchableOpacity
          style={styles.joinCallBtn}
          onPress={handleOpenCall}
          activeOpacity={0.8}
        >
          <View style={styles.callIconBubble}>
            <FontAwesome5 name="phone-alt" size={16} color="#ffffff" />
          </View>
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.joinCallTitle}>
              {callCount > 0 ? 'ENTER TELEGRAM VOICE CHAT' : 'START GROUP VOICE CALL'}
            </Text>
            <Text style={styles.joinCallDesc}>
              Full-duplex real-time speaking • Runs live in background
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#93c5fd" />
        </TouchableOpacity>
      </View>

      {/* Subtext info */}
      <Text style={styles.hintText}>
        🎙️ Live speaking like Telegram / Discord voice chats. You can talk freely while playing!
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#0f172a',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: '#2563eb',
    padding: 12,
    marginVertical: 6,
    shadowColor: '#2563eb',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 6,
    elevation: 3,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  titleGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10b981',
  },
  titleText: {
    color: '#93c5fd',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#064e3b',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    gap: 4,
  },
  badgeText: {
    color: '#d1fae5',
    fontSize: 10,
    fontWeight: '700',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  joinCallBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1e3a8a',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#3b82f6',
  },
  callIconBubble: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#10b981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinCallTitle: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  joinCallDesc: {
    color: '#bfdbfe',
    fontSize: 10,
    marginTop: 2,
  },
  hintText: {
    color: '#64748b',
    fontSize: 10,
    marginTop: 8,
    textAlign: 'center',
    fontStyle: 'italic',
  },
});
