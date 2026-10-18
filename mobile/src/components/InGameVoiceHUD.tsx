import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons, FontAwesome5 } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { voiceService, VoiceState } from '../services/voice';
import { VoiceSpeakingWaves } from './VoiceSpeakingWaves';
import { useLanguage } from '../i18n/LanguageContext';

interface InGameVoiceHUDProps {
  onOpenModeration: () => void;
  showPttButton?: boolean;
  myRole?: string;
}

export const InGameVoiceHUD: React.FC<InGameVoiceHUDProps> = ({
  onOpenModeration,
  myRole,
}) => {
  const { t } = useLanguage();
  const isMafia = myRole === 'mafia' || myRole === 'don' || myRole === 'lawyer' || myRole === 'don_wife' || myRole === 'spy';
  const [voiceState, setVoiceState] = useState<VoiceState>(voiceService.getState());

  useEffect(() => {
    return voiceService.subscribe(setVoiceState);
  }, []);

  // Quick Mic Toggle (Tap to Mute / Tap to Speak)
  const handleMicPress = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {}
    voiceService.toggleMicMute();
  };

  // Quick Speaker Toggle (Tap to Mute / Tap to Hear)
  const handleSpeakerPress = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (e) {}

    voiceService.toggleMasterSpeaker();
  };

  // Quick Channel Toggle (All <-> Team for Mafia)
  const handleChannelPress = () => {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    } catch (e) {}

    if (!isMafia) {
      Alert.alert(
        t('voice_channel_all'),
        t('voice_mafia_secret_radio_msg')
      );
      return;
    }

    const nextChannel = voiceState.channel === 'all' ? 'team' : 'all';
    voiceService.setChannel(nextChannel);
  };

  const isTransmitting = !voiceState.isMicMuted;
  const mutedPlayersCount = voiceState.localMutedPlayerIds.length;

  return (
    <View style={styles.wrapper}>
      {/* HUD Quick Bar */}
      <View style={styles.hudBar}>
        {/* 1. Microphone Control: Live Call Toggle */}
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
            name={voiceState.isMicMuted ? 'mic-off' : 'mic'}
            size={18}
            color={voiceState.isMicMuted ? '#f87171' : '#10b981'}
          />
          <View style={styles.btnTextCol}>
            <Text
              style={[
                styles.btnTitle,
                isTransmitting && { color: '#10b981' },
                voiceState.isMicMuted && { color: '#f87171' },
              ]}
            >
              {voiceState.isMicMuted ? t('hud_muted') : t('hud_live')}
            </Text>
            <Text style={styles.btnSub}>
              {voiceState.isMicMuted ? t('hud_tap_to_talk') : t('hud_mic_on')}
            </Text>
          </View>
        </TouchableOpacity>

        {/* 2. Speaker Control: Live Hear Toggle */}
        <TouchableOpacity
          style={[
            styles.hudBtn,
            !voiceState.isSpeakerMuted && styles.hudBtnSpeakerActive,
            voiceState.isSpeakerMuted && styles.hudBtnMuted,
          ]}
          onPress={handleSpeakerPress}
          activeOpacity={0.7}
        >
          <Ionicons
            name={voiceState.isSpeakerMuted ? 'volume-mute' : 'volume-high'}
            size={18}
            color={voiceState.isSpeakerMuted ? '#ef4444' : '#38bdf8'}
          />
          <View style={styles.btnTextCol}>
            <Text
              style={[
                styles.btnTitle,
                !voiceState.isSpeakerMuted && { color: '#38bdf8' },
                voiceState.isSpeakerMuted && { color: '#ef4444' },
              ]}
            >
              {voiceState.isSpeakerMuted ? t('hud_muted') : t('hud_live')}
            </Text>
            <Text style={styles.btnSub}>
              {voiceState.isSpeakerMuted ? t('hud_tap_to_hear') : t('hud_speaker_on')}
            </Text>
          </View>
        </TouchableOpacity>

        {/* 3. Transmit Channel Toggle */}
        <TouchableOpacity
          style={[
            styles.hudBtn,
            { minWidth: 64 },
            isMafia && voiceState.channel === 'team' && styles.hudBtnMafiaTeamActive,
          ]}
          onPress={handleChannelPress}
          activeOpacity={0.7}
        >
          {isMafia && voiceState.channel === 'team' ? (
            <FontAwesome5 name="user-secret" size={16} color="#ef4444" />
          ) : (
            <Ionicons
              name="globe-outline"
              size={18}
              color={voiceState.channel === 'all' ? '#38bdf8' : '#94a3b8'}
            />
          )}
          <View style={styles.btnTextCol}>
            <Text
              style={[
                styles.btnTitle,
                isMafia && voiceState.channel === 'team'
                  ? { color: '#ef4444' }
                  : { color: '#38bdf8' },
              ]}
            >
              {isMafia && voiceState.channel === 'team' ? 'MAFIA' : t('hud_channel_all')}
            </Text>
            <Text style={styles.btnSub}>
              {isMafia && voiceState.channel === 'team' ? t('hud_channel_team') : t('hud_channel_sub')}
            </Text>
          </View>
        </TouchableOpacity>

        {/* 4. Player Moderation / Scoreboard Panel Button */}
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
          <Text style={styles.moderationText} numberOfLines={1}>
            {t('hud_players_sub')} {mutedPlayersCount > 0 ? `(${mutedPlayersCount})` : ''}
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
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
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
    paddingHorizontal: 8,
    paddingVertical: 7,
    borderRadius: 10,
    gap: 6,
    borderWidth: 1,
    borderColor: '#334155',
  },
  hudBtnActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    borderColor: '#10b981',
  },
  hudBtnSpeakerActive: {
    backgroundColor: 'rgba(56, 189, 248, 0.2)',
    borderColor: '#38bdf8',
  },
  hudBtnMafiaTeamActive: {
    backgroundColor: 'rgba(239, 68, 68, 0.25)',
    borderColor: '#ef4444',
  },
  hudBtnMuted: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderColor: 'rgba(239, 68, 68, 0.4)',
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
    paddingHorizontal: 8,
    borderRadius: 10,
    gap: 5,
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
});
