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
import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import { UserProfile, FriendUser, SearchedUser, IncomingFriendRequest } from '../types';
import { Avatar } from '../components/Avatar';
import { authService } from '../services/auth';
import { presenceService } from '../services/presence';
import { useLanguage } from '../i18n/LanguageContext';
import { formatCourse } from '../i18n/formatters';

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
  const { language, t } = useLanguage();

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
        '👤 ' + t('incoming_requests'),
        `@${data.sender.username} ${t('wants_to_be_friends')}`
      );
    });

    // Subscribe to responses to our friend requests
    const unsubResp = presenceService.subscribeFriendResponse((data) => {
      loadData();
      if (data.action === 'accepted') {
        Alert.alert(
          t('friend_added'),
          t('friend_added_msg', { username: data.friend.username })
        );
      } else {
        Alert.alert(
          t('req_declined_title'),
          t('req_declined_msg', { username: data.friend.username })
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
      Alert.alert(t('search_players'), t('search_empty_alert'));
      return;
    }

    setIsSearching(true);
    setHasSearched(true);
    try {
      const results = await authService.searchUsers(serverHost, serverPort, q, user.id);
      setSearchResults(results);
    } catch (err: any) {
      Alert.alert(t('error'), err.message || (language === 'ru' ? 'Не удалось выполнить поиск' : 'Search failed'));
    } finally {
      setIsSearching(false);
    }
  };

  const handleClearSearch = () => {
    setSearchQuery('');
    setHasSearched(false);
    setSearchResults([]);
  };

  // Step 2: Send friend request from search result
  const handleSendRequest = async (targetUser: SearchedUser) => {
    setPendingActionId(targetUser.id);
    try {
      await authService.sendFriendRequest(serverHost, serverPort, user.id, targetUser.id);
      Alert.alert(
        t('req_sent_title'),
        t('req_sent_msg', { username: targetUser.username })
      );
      // Update local state to show pending
      setSearchResults((prev) =>
        prev.map((u) => (u.id === targetUser.id ? { ...u, has_pending_outgoing: true } : u))
      );
    } catch (err: any) {
      Alert.alert(t('error'), err.message || (language === 'ru' ? 'Не удалось отправить запрос' : 'Failed to send request'));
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
        Alert.alert(t('friend_added'), t('friend_added_msg', { username: request.username }));
        await loadData();
      } else {
        Alert.alert(t('req_declined_title'), t('req_declined_msg', { username: request.username }));
      }
    } catch (err: any) {
      Alert.alert(t('error'), err.message || (language === 'ru' ? 'Не удалось ответить на запрос' : 'Failed to respond to request'));
    } finally {
      setPendingActionId(null);
    }
  };

  const handleRemoveFriend = (friend: FriendUser) => {
    Alert.alert(
      t('remove_friend_title'),
      t('remove_friend_msg', { username: friend.username }),
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('remove_friend_btn'),
          style: 'destructive',
          onPress: async () => {
            try {
              await authService.removeFriend(serverHost, serverPort, user.id, friend.id);
              setFriends((prev) => prev.filter((f) => f.id !== friend.id));
            } catch (e: any) {
              Alert.alert(t('error'), language === 'ru' ? 'Не удалось удалить друга' : 'Failed to remove friend');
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
        <Text style={styles.title}>{t('friends_title')}</Text>
        <Text style={styles.subtitle}>{t('friends_subtitle')}</Text>
      </View>

      {/* 1. Search Bar */}
      <View style={styles.card}>
        <Text style={styles.cardLabel}>{t('search_players')}</Text>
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
              placeholder={t('search_placeholder')}
              placeholderTextColor="#64748b"
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
            />
            {/* Clear 'X' Button to erase typed username */}
            {searchQuery.length > 0 && (
              <TouchableOpacity
                style={styles.clearBtn}
                onPress={handleClearSearch}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                activeOpacity={0.7}
              >
                <Ionicons name="close-circle" size={19} color="#94a3b8" />
              </TouchableOpacity>
            )}
          </View>
          <TouchableOpacity
            style={[styles.searchBtn, isSearching && styles.btnDisabled]}
            onPress={handleSearch}
            disabled={isSearching}
            activeOpacity={0.8}
          >
            {isSearching ? (
              <ActivityIndicator color="#ffffff" size="small" />
            ) : (
              <>
                <Ionicons name="search" size={15} color="#ffffff" />
                <Text style={styles.searchBtnText}>{t('search_btn')}</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* Search Results */}
        {hasSearched && (
          <View style={styles.searchResultsContainer}>
            <Text style={styles.resultsHeader}>
              {t('search_results')} ({searchResults.length})
            </Text>

            {searchResults.length === 0 ? (
              <View style={styles.noResultsBox}>
                <Ionicons name="alert-circle-outline" size={24} color="#64748b" />
                <Text style={styles.noResultsText}>{t('no_user_found')}</Text>
              </View>
            ) : (
              <View style={styles.resultsList}>
                {searchResults.map((target) => (
                  <View key={target.id} style={styles.searchedItem}>
                    <Avatar name={target.username} color={target.avatar_color} size={42} />

                    {/* Searched User Info with proper truncation and breathing space */}
                    <View style={styles.searchedInfo}>
                      <Text
                        style={styles.searchedUsername}
                        numberOfLines={1}
                        ellipsizeMode="tail"
                      >
                        @{target.username}
                      </Text>
                      {(Boolean(target.university) || Boolean(target.faculty) || Boolean(target.course)) && (
                        <Text
                          style={styles.searchedSub}
                          numberOfLines={1}
                          ellipsizeMode="tail"
                        >
                          🎓 {[target.university, target.faculty, formatCourse(target.course, language)].filter(Boolean).join(' • ')}
                        </Text>
                      )}
                    </View>

                    {/* Compact, well-proportioned Action Area */}
                    <View style={styles.actionCol}>
                      {target.is_friend ? (
                        <View style={styles.alreadyFriendBadge}>
                          <Ionicons name="checkmark-circle" size={13} color="#10b981" />
                          <Text style={styles.alreadyFriendText}>{t('status_already_friends')}</Text>
                        </View>
                      ) : target.has_pending_outgoing ? (
                        <View style={styles.pendingBadge}>
                          <Ionicons name="time" size={13} color="#f59e0b" />
                          <Text style={styles.pendingBadgeText}>{t('status_request_sent')}</Text>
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
                          activeOpacity={0.8}
                        >
                          <Text style={styles.acceptMiniText}>{t('btn_accept_request')}</Text>
                        </TouchableOpacity>
                      ) : (
                        <TouchableOpacity
                          style={[
                            styles.sendReqBtn,
                            pendingActionId === target.id && styles.btnDisabled,
                          ]}
                          onPress={() => handleSendRequest(target)}
                          disabled={pendingActionId === target.id}
                          activeOpacity={0.8}
                        >
                          {pendingActionId === target.id ? (
                            <ActivityIndicator size="small" color="#ffffff" />
                          ) : (
                            <>
                              <FontAwesome5 name="paper-plane" size={11} color="#ffffff" />
                              <Text style={styles.sendReqText}>{t('btn_send_request')}</Text>
                            </>
                          )}
                        </TouchableOpacity>
                      )}
                    </View>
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
                {t('incoming_requests')} ({incomingRequests.length})
              </Text>
            </View>
          </View>

          <View style={styles.incomingList}>
            {incomingRequests.map((req) => (
              <View key={req.id} style={styles.incomingItem}>
                <Avatar name={req.username} color={req.avatar_color} size={42} />
                <View style={styles.incomingInfo}>
                  <Text style={styles.incomingUsername} numberOfLines={1} ellipsizeMode="tail">
                    @{req.username}
                  </Text>
                  {(Boolean(req.university) || Boolean(req.faculty) || Boolean(req.course)) && (
                    <Text style={styles.incomingSub} numberOfLines={1} ellipsizeMode="tail">
                      🎓 {[req.university, req.faculty, formatCourse(req.course, language)].filter(Boolean).join(' • ')}
                    </Text>
                  )}
                  <Text style={styles.incomingTime}>{t('wants_to_be_friends')}</Text>
                </View>

                <View style={styles.incomingBtns}>
                  <TouchableOpacity
                    style={[styles.acceptBtn, pendingActionId === req.id && styles.btnDisabled]}
                    onPress={() => handleRespondRequest(req, 'accept')}
                    disabled={pendingActionId === req.id}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="checkmark" size={15} color="#ffffff" />
                    <Text style={styles.btnTextSmall}>{t('btn_accept')}</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.declineBtn, pendingActionId === req.id && styles.btnDisabled]}
                    onPress={() => handleRespondRequest(req, 'decline')}
                    disabled={pendingActionId === req.id}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="close" size={15} color="#f87171" />
                    <Text style={styles.declineTextSmall}>{t('btn_decline')}</Text>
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
          <Text style={styles.listTitle}>{t('my_friends')} ({friends.length})</Text>
          <TouchableOpacity onPress={loadData} style={styles.refreshIconBtn} activeOpacity={0.7}>
            <Ionicons name="reload" size={15} color="#94a3b8" />
          </TouchableOpacity>
        </View>

        {isLoading && !refreshing ? (
          <View style={styles.emptyContainer}>
            <ActivityIndicator size="small" color="#6366f1" />
            <Text style={styles.loadingText}>{t('loading')}</Text>
          </View>
        ) : friends.length === 0 ? (
          <View style={styles.emptyContainer}>
            <FontAwesome5 name="user-friends" size={40} color="#334155" />
            <Text style={styles.emptyTitle}>{t('friends_empty_title')}</Text>
            <Text style={styles.emptySubtitle}>
              {t('friends_empty_desc')}
            </Text>
          </View>
        ) : (
          <View style={styles.friendsList}>
            {friends.map((friend) => (
              <View key={friend.id} style={styles.friendCard}>
                <View style={styles.friendAvatarWrapper}>
                  <Avatar name={friend.username} color={friend.avatar_color} size={44} />
                  <View
                    style={[
                      styles.onlineBadge,
                      { backgroundColor: friend.is_online ? '#10b981' : '#64748b' },
                    ]}
                  />
                </View>

                <View style={styles.friendInfoCol}>
                  <View style={styles.friendNameRow}>
                    <Text style={styles.friendUsername} numberOfLines={1} ellipsizeMode="tail">
                      @{friend.username}
                    </Text>
                    <Text
                      style={[
                        styles.onlineText,
                        { color: friend.is_online ? '#10b981' : '#64748b' },
                      ]}
                    >
                      {friend.is_online ? t('online') : t('offline')}
                    </Text>
                  </View>

                  {(Boolean(friend.university) || Boolean(friend.faculty) || Boolean(friend.course)) && (
                    <Text style={styles.friendStudentData} numberOfLines={1} ellipsizeMode="tail">
                      🎓 {[friend.university, friend.faculty, formatCourse(friend.course, language)].filter(Boolean).join(' • ')}
                    </Text>
                  )}

                  {Boolean(friend.bio) && (
                    <Text style={styles.friendBio} numberOfLines={1} ellipsizeMode="tail">
                      💬 {friend.bio}
                    </Text>
                  )}
                </View>

                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={() => handleRemoveFriend(friend)}
                  activeOpacity={0.7}
                >
                  <Ionicons name="trash-outline" size={17} color="#ef4444" />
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
    padding: 16,
    paddingTop: 50,
    backgroundColor: '#060b14',
    flexGrow: 1,
    paddingBottom: 36,
  },
  header: {
    alignItems: 'center',
    marginBottom: 18,
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 2,
    textShadowColor: 'rgba(99, 102, 241, 0.4)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 10,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 12,
    color: '#94a3b8',
    marginTop: 4,
    textAlign: 'center',
    fontWeight: '600',
    paddingHorizontal: 12,
  },
  card: {
    backgroundColor: '#0d1527',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 4,
  },
  cardLabel: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.5,
    marginBottom: 10,
  },
  searchRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  inputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0a1020',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 12,
  },
  atPrefix: {
    color: '#6366f1',
    fontSize: 15,
    fontWeight: '900',
    marginRight: 2,
  },
  searchInput: {
    flex: 1,
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    paddingVertical: 11,
  },
  clearBtn: {
    padding: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchBtn: {
    backgroundColor: '#4f46e5',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    shadowColor: '#4f46e5',
    shadowOpacity: 0.4,
    shadowRadius: 8,
  },
  searchBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
  },
  searchResultsContainer: {
    marginTop: 14,
    borderTopWidth: 1.5,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    paddingTop: 12,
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
    textAlign: 'center',
  },
  resultsList: {
    gap: 8,
  },
  searchedItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0a1020',
    borderRadius: 15,
    padding: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    gap: 10,
  },
  searchedInfo: {
    flex: 1,
    minWidth: 0, // Critical for React Native flexbox text truncation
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
  actionCol: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  sendReqBtn: {
    backgroundColor: '#0284c7',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 11,
    shadowColor: '#0284c7',
    shadowOpacity: 0.35,
    shadowRadius: 6,
  },
  sendReqText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '900',
  },
  alreadyFriendBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  alreadyFriendText: {
    color: '#10b981',
    fontSize: 11,
    fontWeight: '800',
  },
  pendingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  pendingBadgeText: {
    color: '#f59e0b',
    fontSize: 11,
    fontWeight: '800',
  },
  acceptMiniBtn: {
    backgroundColor: '#10b981',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  acceptMiniText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
  },
  incomingCard: {
    backgroundColor: '#0d1527',
    borderRadius: 20,
    padding: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    marginBottom: 18,
    shadowColor: '#38bdf8',
    shadowOpacity: 0.2,
    shadowRadius: 10,
  },
  incomingHeaderRow: {
    marginBottom: 10,
  },
  incomingTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  incomingTagText: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1,
  },
  incomingList: {
    gap: 8,
  },
  incomingItem: {
    backgroundColor: '#0a1020',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  incomingInfo: {
    flex: 1,
    minWidth: 0,
  },
  incomingUsername: {
    color: '#ffffff',
    fontSize: 14,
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
    flexDirection: 'row',
    gap: 6,
  },
  acceptBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#059669',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 9,
  },
  btnTextSmall: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
  },
  declineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  declineTextSmall: {
    color: '#f87171',
    fontSize: 11,
    fontWeight: '800',
  },
  listSection: {
    marginTop: 6,
  },
  listHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  listTitle: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1,
  },
  refreshIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    backgroundColor: '#0d1527',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  loadingText: {
    color: '#64748b',
    fontSize: 13,
    fontWeight: '600',
  },
  emptyTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
    marginTop: 4,
  },
  emptySubtitle: {
    color: '#64748b',
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 10,
  },
  friendsList: {
    gap: 8,
  },
  friendCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0d1527',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    gap: 10,
  },
  friendAvatarWrapper: {
    position: 'relative',
  },
  onlineBadge: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: '#0d1527',
  },
  friendInfoCol: {
    flex: 1,
    minWidth: 0,
  },
  friendNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  friendUsername: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    flex: 1,
  },
  onlineText: {
    fontSize: 10,
    fontWeight: '700',
  },
  friendStudentData: {
    color: '#38bdf8',
    fontSize: 11,
    marginTop: 2,
    fontWeight: '600',
  },
  friendBio: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 2,
  },
  deleteBtn: {
    padding: 6,
    borderRadius: 8,
  },
  btnDisabled: {
    opacity: 0.6,
  },
});
