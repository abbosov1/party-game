import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Modal } from 'react-native';
import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import { RoomInvitation, UserProfile } from '../types';
import { Avatar } from './Avatar';
import { presenceService } from '../services/presence';
import { authService } from '../services/auth';

import { useLanguage } from '../i18n/LanguageContext';

interface RoomInviteNotificationBannerProps {
  currentUser: UserProfile | null;
  serverHost: string;
  serverPort: string;
  onJoinRoom: (roomCode: string) => void;
}

export const RoomInviteNotificationBanner: React.FC<RoomInviteNotificationBannerProps> = ({
  currentUser,
  serverHost,
  serverPort,
  onJoinRoom,
}) => {
  const { language } = useLanguage();
  const isRu = language === 'ru';
  const [currentInvite, setCurrentInvite] = useState<RoomInvitation | null>(null);

  useEffect(() => {
    if (!currentUser) return;

    const unsubscribe = presenceService.subscribe((invitation) => {
      setCurrentInvite(invitation);
    });

    return () => {
      unsubscribe();
    };
  }, [currentUser]);

  if (!currentInvite) {
    return null;
  }

  const handleAccept = () => {
    const code = currentInvite.room_code;
    const invId = currentInvite.id;
    if (currentUser) {
      authService.dismissInvitation(serverHost, serverPort, invId, currentUser.id);
    }
    setCurrentInvite(null);
    onJoinRoom(code);
  };

  const handleDecline = () => {
    if (currentUser && currentInvite) {
      authService.dismissInvitation(serverHost, serverPort, currentInvite.id, currentUser.id);
    }
    setCurrentInvite(null);
  };

  const handleMuteMinute = () => {
    if (currentUser && currentInvite) {
      authService.muteRoomInvitesMinute(
        serverHost,
        serverPort,
        currentInvite.id,
        currentUser.id,
        currentInvite.room_code
      );
    }
    setCurrentInvite(null);
  };

  return (
    <Modal visible={true} transparent animationType="fade">
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.topIcon}>
            <FontAwesome5 name="gamepad" size={26} color="#38bdf8" />
          </View>

          <Text style={styles.title}>
            {isRu ? 'Приглашение в игру!' : 'Game Invitation!'}
          </Text>

          <View style={styles.senderRow}>
            <Avatar
              name={currentInvite.from_username}
              color={currentInvite.avatar_color || '#6366f1'}
              size={54}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.senderUsername}>@{currentInvite.from_username}</Text>
              {(Boolean(currentInvite.university) || Boolean(currentInvite.faculty)) && (
                <Text style={styles.senderUni} numberOfLines={1}>
                  🎓 {[currentInvite.university, currentInvite.faculty].filter(Boolean).join(' • ')}
                </Text>
              )}
              <Text style={styles.roomCodeBadge}>
                {isRu ? 'КОМНАТА: ' : 'ROOM: '}{currentInvite.room_code}
              </Text>
            </View>
          </View>

          <Text style={styles.desc}>
            {isRu
              ? 'Ваш друг зовёт вас присоединиться к партии в Мафию прямо сейчас!'
              : 'Your friend is inviting you to join a Mafia match right now!'}
          </Text>

          <View style={styles.btnColumn}>
            {/* 1. Enter Room */}
            <TouchableOpacity style={styles.acceptBtn} onPress={handleAccept}>
              <Ionicons name="enter-outline" size={18} color="#ffffff" />
              <Text style={styles.acceptBtnText}>
                {isRu ? 'Войти в игру' : 'Join Game'}
              </Text>
            </TouchableOpacity>

            <View style={styles.btnRow}>
              {/* 2. Simple Decline */}
              <TouchableOpacity style={styles.declineBtn} onPress={handleDecline}>
                <Text style={styles.declineBtnText}>
                  {isRu ? 'Отклонить' : 'Decline'}
                </Text>
              </TouchableOpacity>

              {/* 3. Decline for 1 Minute */}
              <TouchableOpacity style={styles.muteBtn} onPress={handleMuteMinute}>
                <Ionicons name="timer-outline" size={15} color="#f59e0b" />
                <Text style={styles.muteBtnText}>
                  {isRu ? 'Отклонить на минуту' : 'Mute for 1 min'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  card: {
    backgroundColor: '#131b2e',
    borderRadius: 22,
    padding: 24,
    width: '100%',
    maxWidth: 380,
    borderWidth: 1.5,
    borderColor: '#38bdf8',
    alignItems: 'center',
    shadowColor: '#38bdf8',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 10,
  },
  topIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 20,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 1,
    marginBottom: 16,
  },
  senderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#090d16',
    borderRadius: 14,
    padding: 12,
    width: '100%',
    gap: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    marginBottom: 14,
  },
  senderUsername: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
  senderUni: {
    color: '#38bdf8',
    fontSize: 12,
    marginTop: 2,
    fontWeight: '600',
  },
  roomCodeBadge: {
    color: '#fbbf24',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 1,
    marginTop: 4,
  },
  desc: {
    color: '#94a3b8',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  btnColumn: {
    width: '100%',
    gap: 10,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  declineBtn: {
    flex: 1,
    backgroundColor: '#1e293b',
    paddingVertical: 13,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  declineBtnText: {
    color: '#94a3b8',
    fontSize: 13,
    fontWeight: '700',
  },
  muteBtn: {
    flex: 1.4,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    paddingVertical: 13,
    paddingHorizontal: 8,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  muteBtnText: {
    color: '#fbbf24',
    fontSize: 12,
    fontWeight: '700',
  },
  acceptBtn: {
    width: '100%',
    backgroundColor: '#10b981',
    paddingVertical: 14,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    shadowColor: '#10b981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 4,
  },
  acceptBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
});
