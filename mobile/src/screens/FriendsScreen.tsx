import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import { FontAwesome5, Ionicons, MaterialIcons } from '@expo/vector-icons';
import { UserProfile, FriendUser } from '../types';
import { Avatar } from '../components/Avatar';
import { authService } from '../services/auth';

interface FriendsScreenProps {
  user: UserProfile;
  serverHost: string;
  serverPort: string;
}

export const FriendsScreen: React.FC<FriendsScreenProps> = ({
  user,
  serverHost,
  serverPort,
}) => {
  const [friends, setFriends] = useState<FriendUser[]>([]);
  const [searchUsername, setSearchUsername] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const loadFriends = async () => {
    setIsLoading(true);
    try {
      const list = await authService.getFriends(serverHost, serverPort, user.id);
      setFriends(list);
    } catch (e: any) {
      console.warn('Error loading friends:', e.message);
    } finally {
      setIsLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      const list = await authService.getFriends(serverHost, serverPort, user.id);
      setFriends(list);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadFriends();
  }, [user.id, serverHost, serverPort]);

  const handleAddFriend = async () => {
    const target = searchUsername.trim().replace(/^@/, '');
    if (!target) {
      Alert.alert('Введите username', 'Укажите username друга, которого хотите добавить.');
      return;
    }

    if (target.toLowerCase() === user.username.toLowerCase()) {
      Alert.alert('Ошибка', 'Вы не можете добавить самого себя в друзья.');
      return;
    }

    setIsAdding(true);
    try {
      const added = await authService.addFriend(serverHost, serverPort, user.id, target);
      setSearchUsername('');
      Alert.alert('🎉 Друг добавлен!', `@${added.username} теперь в вашем списке друзей.`);
      await loadFriends();
    } catch (err: any) {
      Alert.alert('Не удалось добавить', err.message || 'Пользователь не найден');
    } finally {
      setIsAdding(false);
    }
  };

  const handleRemoveFriend = (friend: FriendUser) => {
    Alert.alert(
      'Удалить из друзей',
      `Вы действительно хотите удалить @${friend.username} из списка друзей?`,
      [
        { text: 'Отмена', style: 'cancel' },
        {
          text: 'Удалить',
          style: 'destructive',
          onPress: async () => {
            try {
              await authService.removeFriend(serverHost, serverPort, user.id, friend.id);
              setFriends((prev) => prev.filter((f) => f.id !== friend.id));
            } catch (e: any) {
              Alert.alert('Ошибка', 'Не удалось удалить друга');
            }
          },
        },
      ]
    );
  };

  return (
    <ScrollView
      contentContainerStyle={styles.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#6366f1" />}
      keyboardShouldPersistTaps="handled"
    >
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>РЕЖИМ ДРУЗЬЯ</Text>
        <Text style={styles.subtitle}>
          Добавляйте однокурсников по их уникальному @username
        </Text>
      </View>

      {/* Add Friend Form */}
      <View style={styles.card}>
        <Text style={styles.cardLabel}>ДОБАВИТЬ В ДРУЗЬЯ</Text>
        <View style={styles.searchRow}>
          <View style={styles.inputBox}>
            <Text style={styles.atPrefix}>@</Text>
            <TextInput
              style={styles.searchInput}
              value={searchUsername}
              onChangeText={setSearchUsername}
              placeholder="username_друга"
              placeholderTextColor="#64748b"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
          <TouchableOpacity
            style={[styles.addBtn, isAdding && styles.btnDisabled]}
            onPress={handleAddFriend}
            disabled={isAdding}
          >
            {isAdding ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <>
                <FontAwesome5 name="user-plus" size={14} color="#ffffff" />
                <Text style={styles.addBtnText}>Добавить</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Friends List */}
      <View style={styles.listSection}>
        <View style={styles.listHeaderRow}>
          <Text style={styles.listTitle}>МОИ ДРУЗЬЯ ({friends.length})</Text>
          <TouchableOpacity onPress={loadFriends} style={styles.refreshIconBtn}>
            <Ionicons name="reload" size={16} color="#94a3b8" />
          </TouchableOpacity>
        </View>

        {isLoading && !refreshing ? (
          <View style={styles.emptyContainer}>
            <ActivityIndicator size="small" color="#6366f1" />
            <Text style={styles.loadingText}>Загрузка списка друзей...</Text>
          </View>
        ) : friends.length === 0 ? (
          <View style={styles.emptyContainer}>
            <FontAwesome5 name="user-friends" size={44} color="#334155" />
            <Text style={styles.emptyTitle}>Список друзей пуст</Text>
            <Text style={styles.emptySubtitle}>
              Найдите своих однокурсников по их уникальному @username и добавляйте в друзья, чтобы быстро приглашать их в комнаты Мафии!
            </Text>
          </View>
        ) : (
          <View style={styles.friendsList}>
            {friends.map((friend) => (
              <View key={friend.id} style={styles.friendCard}>
                <View style={styles.friendAvatarWrapper}>
                  <Avatar name={friend.username} color={friend.avatar_color} size={48} />
                  <View
                    style={[
                      styles.onlineBadge,
                      { backgroundColor: friend.is_online ? '#10b981' : '#64748b' },
                    ]}
                  />
                </View>

                <View style={styles.friendInfoCol}>
                  <View style={styles.friendNameRow}>
                    <Text style={styles.friendUsername}>@{friend.username}</Text>
                    <Text
                      style={[
                        styles.onlineText,
                        { color: friend.is_online ? '#10b981' : '#64748b' },
                      ]}
                    >
                      {friend.is_online ? 'В сети' : 'Офлайн'}
                    </Text>
                  </View>

                  {(Boolean(friend.university) || Boolean(friend.faculty) || Boolean(friend.course)) && (
                    <Text style={styles.friendStudentData} numberOfLines={1}>
                      🎓 {[friend.university, friend.faculty, friend.course].filter(Boolean).join(' • ')}
                    </Text>
                  )}

                  {Boolean(friend.bio) && (
                    <Text style={styles.friendBio} numberOfLines={1}>
                      💬 {friend.bio}
                    </Text>
                  )}
                </View>

                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={() => handleRemoveFriend(friend)}
                >
                  <Ionicons name="trash-outline" size={18} color="#ef4444" />
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 20,
    paddingTop: 54,
    backgroundColor: '#090d16',
    flexGrow: 1,
  },
  header: {
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 1.5,
  },
  subtitle: {
    fontSize: 13,
    color: '#94a3b8',
    marginTop: 4,
    textAlign: 'center',
  },
  card: {
    backgroundColor: '#131b2e',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#1e293b',
    marginBottom: 20,
  },
  cardLabel: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 12,
  },
  searchRow: {
    flexDirection: 'row',
    gap: 10,
  },
  inputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#090d16',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 12,
  },
  atPrefix: {
    color: '#6366f1',
    fontSize: 16,
    fontWeight: '800',
    marginRight: 4,
  },
  searchInput: {
    flex: 1,
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '600',
    paddingVertical: 10,
  },
  addBtn: {
    backgroundColor: '#6366f1',
    borderRadius: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  addBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  btnDisabled: {
    opacity: 0.6,
  },
  listSection: {
    marginBottom: 30,
  },
  listHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  listTitle: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1,
  },
  refreshIconBtn: {
    padding: 4,
  },
  friendsList: {
    gap: 10,
  },
  friendCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#131b2e',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    gap: 12,
  },
  friendAvatarWrapper: {
    position: 'relative',
  },
  onlineBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#131b2e',
  },
  friendInfoCol: {
    flex: 1,
  },
  friendNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  friendUsername: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  onlineText: {
    fontSize: 11,
    fontWeight: '700',
  },
  friendStudentData: {
    color: '#38bdf8',
    fontSize: 12,
    marginTop: 2,
    fontWeight: '600',
  },
  friendBio: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 2,
  },
  deleteBtn: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
    backgroundColor: '#131b2e',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  emptyTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
    marginTop: 14,
  },
  emptySubtitle: {
    color: '#94a3b8',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  loadingText: {
    color: '#94a3b8',
    fontSize: 13,
    marginTop: 10,
  },
});
