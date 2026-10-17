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
      Alert.alert('Не удалось отправить', err.message || 'Не удалось отправить приглашение');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalContainer}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>ПРИГЛАСИТЬ ДРУЗЕЙ</Text>
              <Text style={styles.roomCodeSub}>Комната: {roomCode}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={24} color="#94a3b8" />
            </TouchableOpacity>
          </View>

          {/* Friends List */}
          {isLoading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="small" color="#6366f1" />
              <Text style={styles.loadingText}>Загрузка списка друзей...</Text>
            </View>
          ) : friends.length === 0 ? (
            <View style={styles.centerBox}>
              <FontAwesome5 name="user-friends" size={36} color="#334155" />
              <Text style={styles.emptyTitle}>У вас пока нет добавленных друзей</Text>
              <Text style={styles.emptyDesc}>
                Перейдите во вкладку «Друзья», найдите однокурсников по их уникальному @username и добавьте их в друзья.
              </Text>
            </View>
          ) : (
            <ScrollView style={styles.scrollList} contentContainerStyle={{ gap: 10 }}>
              {friends.map((friend) => {
                const isInvited = invitedIds[friend.id];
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
                      {(Boolean(friend.university) || Boolean(friend.faculty)) && (
                        <Text style={styles.friendSub} numberOfLines={1}>
                          🎓 {[friend.university, friend.faculty].filter(Boolean).join(' • ')}
                        </Text>
                      )}
                      <Text
                        style={[
                          styles.onlineStatus,
                          { color: friend.is_online ? '#10b981' : '#64748b' },
                        ]}
                      >
                        {friend.is_online ? 'В сети' : 'Офлайн'}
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
                        {isInvited ? 'Отправлено' : 'Позвать'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })}
            </ScrollView>
          )}

          <TouchableOpacity style={styles.doneBtn} onPress={onClose}>
            <Text style={styles.doneBtnText}>ГОТОВО</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: '#0f172a',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '80%',
    padding: 20,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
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
    fontWeight: '700',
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
    backgroundColor: '#131b2e',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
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
    borderColor: '#131b2e',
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
    fontWeight: '700',
    marginTop: 2,
  },
  inviteBtn: {
    backgroundColor: '#6366f1',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  invitedBtn: {
    backgroundColor: '#10b981',
  },
  inviteBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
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
    fontWeight: '800',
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
    backgroundColor: '#1e293b',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 16,
  },
  doneBtnText: {
    color: '#e2e8f0',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 1,
  },
});
