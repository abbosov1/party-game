import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import { FriendUser, UserProfile } from '../types';
import { Avatar } from './Avatar';
import { authService } from '../services/auth';
import { useLanguage } from '../i18n/LanguageContext';
import { formatCourse } from '../i18n/formatters';

interface InviteFriendsModalProps {
  visible: boolean;
  onClose: () => void;
  roomCode: string;
  currentUser: UserProfile;
  serverHost: string;
  serverPort: string;
}

export const InviteFriendsModal: React.FC<InviteFriendsModalProps> = ({
  visible,
  onClose,
  roomCode,
  currentUser,
  serverHost,
  serverPort,
}) => {
  const { t, language } = useLanguage();
  const [friends, setFriends] = useState<FriendUser[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [invitedIds, setInvitedIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (visible) {
      loadFriends();
    }
  }, [visible]);

  const loadFriends = async () => {
    setIsLoading(true);
    try {
      const list = await authService.getFriends(serverHost, serverPort, currentUser.id);
      setFriends(list);
    } catch (e: any) {
      console.warn('Error loading friends for invite:', e.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleInvite = async (friend: FriendUser) => {
    try {
      await authService.inviteFriendToRoom(
        serverHost,
        serverPort,
        roomCode,
        currentUser.id,
        friend.id
      );
      setInvitedIds((prev) => ({ ...prev, [friend.id]: true }));
      // Automatically reset status after 3 seconds so the host can invite again if friend left!
      setTimeout(() => {
        setInvitedIds((prev) => ({ ...prev, [friend.id]: false }));
      }, 3000);
    } catch (err: any) {
      Alert.alert(
        t('error'),
        err.message || (language === 'ru' ? 'Не удалось отправить приглашение' : 'Failed to send invitation')
      );
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalContainer}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>{t('invite_friends_title')}</Text>
              <Text style={styles.roomCodeSub}>{t('room_code_sub', { code: roomCode })}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={24} color="#94a3b8" />
            </TouchableOpacity>
          </View>

          {/* Friends List */}
          {isLoading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="small" color="#6366f1" />
              <Text style={styles.loadingText}>{t('loading_friends')}</Text>
            </View>
          ) : friends.length === 0 ? (
            <View style={styles.centerBox}>
              <FontAwesome5 name="user-friends" size={36} color="#334155" />
              <Text style={styles.emptyTitle}>{t('no_friends_yet_title')}</Text>
              <Text style={styles.emptyDesc}>
                {t('no_friends_yet_desc')}
              </Text>
            </View>
          ) : (
            <ScrollView style={styles.scrollList} contentContainerStyle={{ gap: 10 }}>
              {friends.map((friend) => {
                const isInvited = invitedIds[friend.id];
                const formattedCourse = friend.course ? formatCourse(friend.course, language) : null;
                const educationInfo = [friend.university, friend.faculty, formattedCourse].filter(Boolean).join(' • ');

                return (
                  <View key={friend.id} style={styles.friendRow}>
                    <View style={styles.avatarWrapper}>
                      <Avatar name={friend.username} color={friend.avatar_color} size={42} />
                      <View
                        style={[
                          styles.onlineDot,
                          { backgroundColor: friend.is_online ? '#10b981' : '#64748b' },
                        ]}
                      />
                    </View>

                    <View style={styles.friendDetails}>
                      <Text style={styles.friendUsername}>@{friend.username}</Text>
                      {Boolean(educationInfo) && (
                        <Text style={styles.friendSub} numberOfLines={1}>
                          🎓 {educationInfo}
                        </Text>
                      )}
                      <Text
                        style={[
                          styles.onlineStatus,
                          { color: friend.is_online ? '#10b981' : '#64748b' },
                        ]}
                      >
                        {friend.is_online ? t('online') : t('offline')}
                      </Text>
                    </View>

                    <TouchableOpacity
                      style={[styles.inviteBtn, isInvited && styles.invitedBtn]}
                      onPress={() => handleInvite(friend)}
                      disabled={isInvited}
                    >
                      <FontAwesome5
                        name={isInvited ? 'check' : 'paper-plane'}
                        size={12}
                        color="#ffffff"
                      />
                      <Text style={styles.inviteBtnText}>
                        {isInvited ? t('btn_invited') : t('btn_invite')}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </ScrollView>
          )}

          <TouchableOpacity style={styles.doneBtn} onPress={onClose}>
            <Text style={styles.doneBtnText}>{t('close').toUpperCase()}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: '#0a0f1d',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '80%',
    padding: 20,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 14,
    borderBottomWidth: 1.5,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  title: {
    fontSize: 18,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 1,
  },
  roomCodeSub: {
    fontSize: 13,
    color: '#38bdf8',
    fontWeight: '800',
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
  },
  scrollList: {
    maxHeight: 360,
  },
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0d1527',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    gap: 12,
  },
  avatarWrapper: {
    position: 'relative',
  },
  onlineDot: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: '#0d1527',
  },
  friendDetails: {
    flex: 1,
  },
  friendUsername: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
  },
  friendSub: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 2,
  },
  onlineStatus: {
    fontSize: 10,
    fontWeight: '800',
    marginTop: 2,
  },
  inviteBtn: {
    backgroundColor: '#4f46e5',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    shadowColor: '#4f46e5',
    shadowOpacity: 0.35,
    shadowRadius: 6,
  },
  invitedBtn: {
    backgroundColor: '#10b981',
    shadowColor: '#10b981',
    shadowOpacity: 0.35,
    shadowRadius: 6,
  },
  inviteBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '900',
  },
  centerBox: {
    alignItems: 'center',
    paddingVertical: 36,
    paddingHorizontal: 20,
    gap: 10,
  },
  loadingText: {
    color: '#94a3b8',
    fontSize: 13,
  },
  emptyTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
    marginTop: 6,
    textAlign: 'center',
  },
  emptyDesc: {
    color: '#94a3b8',
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  doneBtn: {
    backgroundColor: '#0d1527',
    borderRadius: 16,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  doneBtnText: {
    color: '#e2e8f0',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1,
  },
});
