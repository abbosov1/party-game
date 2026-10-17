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
import { FontAwesome5, Ionicons, AntDesign } from '@expo/vector-icons';
import { UserProfile, FriendUser, SearchedUser, IncomingFriendRequest } from '../types';
import { Avatar } from '../components/Avatar';
import { authService } from '../services/auth';
import { presenceService } from '../services/presence';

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
  const [incomingRequests, setIncomingRequests] = useState<IncomingFriendRequest[]>([]);
  const [searchResults, setSearchResults] = useState<SearchedUser[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [pendingActionId, setPendingActionId] = useState<string | number | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [friendsList, reqs] = await Promise.all([
        authService.getFriends(serverHost, serverPort, user.id),
        authService.getIncomingFriendRequests(serverHost, serverPort, user.id),
      ]);
      setFriends(friendsList);
      setIncomingRequests(reqs);
    } catch (e: any) {
      console.warn('Error loading friends/requests:', e.message);
    } finally {
      setIsLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      const [friendsList, reqs] = await Promise.all([
        authService.getFriends(serverHost, serverPort, user.id),
        authService.getIncomingFriendRequests(serverHost, serverPort, user.id),
      ]);
      setFriends(friendsList);
      setIncomingRequests(reqs);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();

    // Subscribe to real-time incoming friend requests
    const unsubReq = presenceService.subscribeFriendRequest((data) => {
      loadData();
      Alert.alert(
        '👤 Новый запрос в друзья!',
        `@${data.sender.username} хочет добавить вас в друзья.`
      );
    });

    // Subscribe to responses to our friend requests
    const unsubResp = presenceService.subscribeFriendResponse((data) => {
      loadData();
      if (data.action === 'accepted') {
        Alert.alert(
          '🎉 Запрос принят!',
          `@${data.friend.username} принял ваш запрос в друзья!`
        );
      } else {
        Alert.alert(
          '❌ Запрос отклонен',
          `@${data.friend.username} отклонил запрос в друзья.`
        );
      }
    });

    return () => {
      unsubReq();
      unsubResp();
    };
  }, [user.id, serverHost, serverPort]);

  // Step 1: Search users by username
  const handleSearch = async () => {
    const q = searchQuery.trim().replace(/^@/, '');
    if (!q) {
      Alert.alert('Поиск', 'Введите username игрока для поиска.');
      return;
    }

    setIsSearching(true);
    setHasSearched(true);
    try {
      const results = await authService.searchUsers(serverHost, serverPort, q, user.id);
      setSearchResults(results);
    } catch (err: any) {
      Alert.alert('Ошибка поиска', err.message || 'Не удалось выполнить поиск');
    } finally {
      setIsSearching(false);
    }
  };

  // Step 2: Send friend request from search result
  const handleSendRequest = async (targetUser: SearchedUser) => {
    setPendingActionId(targetUser.id);
    try {
      await authService.sendFriendRequest(serverHost, serverPort, user.id, targetUser.id);
      Alert.alert('✅ Запрос отправлен', `Запрос в друзья отправлен @${targetUser.username}. Ожидайте ответа!`);
      // Update local state to show pending
      setSearchResults((prev) =>
        prev.map((u) => (u.id === targetUser.id ? { ...u, has_pending_outgoing: true } : u))
      );
    } catch (err: any) {
      Alert.alert('Ошибка', err.message || 'Не удалось отправить запрос');
    } finally {
      setPendingActionId(null);
    }
  };

  // Step 3: Respond to incoming request (accept / decline)
  const handleRespondRequest = async (request: IncomingFriendRequest, action: 'accept' | 'decline') => {
    setPendingActionId(request.id);
    try {
      await authService.respondToFriendRequest(serverHost, serverPort, request.id, user.id, action);
      setIncomingRequests((prev) => prev.filter((r) => r.id !== request.id));
      if (action === 'accept') {
        Alert.alert('🎉 Друг добавлен!', `Вы приняли запрос от @${request.username}.`);
        await loadData();
      } else {
        Alert.alert('Отклонено', `Запрос от @${request.username} отклонен.`);
      }
    } catch (err: any) {
      Alert.alert('Ошибка', err.message || 'Не удалось ответить на запрос');
    } finally {
      setPendingActionId(null);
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
          Найдите однокурсников по @username и отправьте запрос в друзья
        </Text>
      </View>

      {/* 1. Search Bar */}
      <View style={styles.card}>
        <Text style={styles.cardLabel}>ПОИСК ИГРОКОВ</Text>
        <View style={styles.searchRow}>
          <View style={styles.inputBox}>
            <Text style={styles.atPrefix}>@</Text>
            <TextInput
              style={styles.searchInput}
              value={searchQuery}
              onChangeText={(text) => {
                setSearchQuery(text);
                if (hasSearched) setHasSearched(false);
              }}
              onSubmitEditing={handleSearch}
              placeholder="Введите username..."
              placeholderTextColor="#64748b"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
            />
          </View>
          <TouchableOpacity
            style={[styles.searchBtn, isSearching && styles.btnDisabled]}
            onPress={handleSearch}
            disabled={isSearching}
          >
            {isSearching ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <>
                <Ionicons name="search" size={16} color="#ffffff" />
                <Text style={styles.searchBtnText}>Поиск</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* Search Results */}
        {hasSearched && (
          <View style={styles.searchResultsContainer}>
            <Text style={styles.resultsHeader}>
              РЕЗУЛЬТАТЫ ПОИСКА ({searchResults.length})
            </Text>

            {searchResults.length === 0 ? (
              <View style={styles.noResultsBox}>
                <Ionicons name="alert-circle-outline" size={24} color="#64748b" />
                <Text style={styles.noResultsText}>Пользователь с таким username не найден</Text>
              </View>
            ) : (
              <View style={styles.resultsList}>
                {searchResults.map((target) => (
                  <View key={target.id} style={styles.searchedItem}>
                    <Avatar name={target.username} color={target.avatar_color} size={44} />
                    <View style={styles.searchedInfo}>
                      <Text style={styles.searchedUsername}>@{target.username}</Text>
                      {(Boolean(target.university) || Boolean(target.faculty) || Boolean(target.course)) && (
                        <Text style={styles.searchedSub} numberOfLines={1}>
                          🎓 {[target.university, target.faculty, target.course].filter(Boolean).join(' • ')}
                        </Text>
                      )}
                    </View>

                    {/* Action Button */}
                    {target.is_friend ? (
                      <View style={styles.alreadyFriendBadge}>
                        <Ionicons name="checkmark-circle" size={14} color="#10b981" />
                        <Text style={styles.alreadyFriendText}>В друзьях</Text>
                      </View>
                    ) : target.has_pending_outgoing ? (
                      <View style={styles.pendingBadge}>
                        <Ionicons name="time" size={14} color="#f59e0b" />
                        <Text style={styles.pendingBadgeText}>Запрос отправлен</Text>
                      </View>
                    ) : target.has_pending_incoming ? (
                      <TouchableOpacity
                        style={styles.acceptMiniBtn}
                        onPress={() =>
                          target.pending_request_id &&
                          handleRespondRequest(
                            {
                              id: target.pending_request_id,
                              sender_id: target.id,
                              username: target.username,
                              email: target.email,
                              avatar_color: target.avatar_color,
                              created_at: Date.now(),
                            },
                            'accept'
                          )
                        }
                      >
                        <Text style={styles.acceptMiniText}>Принять запрос</Text>
                      </TouchableOpacity>
                    ) : (
                      <TouchableOpacity
                        style={[
                          styles.sendReqBtn,
                          pendingActionId === target.id && styles.btnDisabled,
                        ]}
                        onPress={() => handleSendRequest(target)}
                        disabled={pendingActionId === target.id}
                      >
                        {pendingActionId === target.id ? (
                          <ActivityIndicator size="small" color="#ffffff" />
                        ) : (
                          <>
                            <FontAwesome5 name="paper-plane" size={12} color="#ffffff" />
                            <Text style={styles.sendReqText}>Отправить запрос</Text>
                          </>
                        )}
                      </TouchableOpacity>
                    )}
                  </View>
                ))}
              </View>
            )}
          </View>
        )}
      </View>

      {/* 2. Incoming Friend Requests Section */}
      {incomingRequests.length > 0 && (
        <View style={styles.incomingCard}>
          <View style={styles.incomingHeaderRow}>
            <View style={styles.incomingTag}>
              <Ionicons name="mail-unread" size={14} color="#38bdf8" />
              <Text style={styles.incomingTagText}>
                ВХОДЯЩИЕ ЗАПРОСЫ В ДРУЗЬЯ ({incomingRequests.length})
              </Text>
            </View>
          </View>

          <View style={styles.incomingList}>
            {incomingRequests.map((req) => (
              <View key={req.id} style={styles.incomingItem}>
                <Avatar name={req.username} color={req.avatar_color} size={46} />
                <View style={styles.incomingInfo}>
                  <Text style={styles.incomingUsername}>@{req.username}</Text>
                  {(Boolean(req.university) || Boolean(req.faculty) || Boolean(req.course)) && (
                    <Text style={styles.incomingSub} numberOfLines={1}>
                      🎓 {[req.university, req.faculty, req.course].filter(Boolean).join(' • ')}
                    </Text>
                  )}
                  <Text style={styles.incomingTime}>Хочет добавить вас в друзья</Text>
                </View>

                <View style={styles.incomingBtns}>
                  <TouchableOpacity
                    style={[styles.acceptBtn, pendingActionId === req.id && styles.btnDisabled]}
                    onPress={() => handleRespondRequest(req, 'accept')}
                    disabled={pendingActionId === req.id}
                  >
                    <Ionicons name="checkmark" size={16} color="#ffffff" />
                    <Text style={styles.btnTextSmall}>Принять</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.declineBtn, pendingActionId === req.id && styles.btnDisabled]}
                    onPress={() => handleRespondRequest(req, 'decline')}
                    disabled={pendingActionId === req.id}
                  >
                    <Ionicons name="close" size={16} color="#f87171" />
                    <Text style={styles.declineTextSmall}>Отклонить</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* 3. My Friends List */}
      <View style={styles.listSection}>
        <View style={styles.listHeaderRow}>
          <Text style={styles.listTitle}>МОИ ДРУЗЬЯ ({friends.length})</Text>
          <TouchableOpacity onPress={loadData} style={styles.refreshIconBtn}>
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
              Найдите однокурсников в строке поиска выше и отправьте им запрос в друзья!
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
  searchBtn: {
    backgroundColor: '#6366f1',
    borderRadius: 12,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  searchBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  searchResultsContainer: {
    marginTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    paddingTop: 14,
  },
  resultsHeader: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 10,
  },
  noResultsBox: {
    alignItems: 'center',
    paddingVertical: 14,
    gap: 6,
  },
  noResultsText: {
    color: '#64748b',
    fontSize: 13,
  },
  resultsList: {
    gap: 10,
  },
  searchedItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#090d16',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    gap: 12,
  },
  searchedInfo: {
    flex: 1,
  },
  searchedUsername: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  searchedSub: {
    color: '#38bdf8',
    fontSize: 11,
    marginTop: 2,
    fontWeight: '600',
  },
  sendReqBtn: {
    backgroundColor: '#3b82f6',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  sendReqText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  alreadyFriendBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  alreadyFriendText: {
    color: '#10b981',
    fontSize: 11,
    fontWeight: '700',
  },
  pendingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  pendingBadgeText: {
    color: '#f59e0b',
    fontSize: 11,
    fontWeight: '700',
  },
  acceptMiniBtn: {
    backgroundColor: '#10b981',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  acceptMiniText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  incomingCard: {
    backgroundColor: '#131b2e',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#38bdf8',
    marginBottom: 20,
  },
  incomingHeaderRow: {
    marginBottom: 12,
  },
  incomingTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  incomingTagText: {
    color: '#38bdf8',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  incomingList: {
    gap: 10,
  },
  incomingItem: {
    backgroundColor: '#090d16',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  incomingInfo: {
    flex: 1,
  },
  incomingUsername: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  incomingSub: {
    color: '#38bdf8',
    fontSize: 11,
    marginTop: 2,
    fontWeight: '600',
  },
  incomingTime: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 2,
  },
  incomingBtns: {
    flexDirection: 'column',
    gap: 6,
  },
  acceptBtn: {
    backgroundColor: '#10b981',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  btnTextSmall: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  declineBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.2)',
  },
  declineTextSmall: {
    color: '#f87171',
    fontSize: 11,
    fontWeight: '700',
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
  btnDisabled: {
    opacity: 0.6,
  },
});
