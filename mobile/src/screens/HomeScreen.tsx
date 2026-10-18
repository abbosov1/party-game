import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Modal,
} from 'react-native';
import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { buildHttpUrl } from '../constants';
import { Avatar } from '../components/Avatar';
import { UserProfile } from '../types';
import { FriendsScreen } from './FriendsScreen';
import { ProfileScreen } from './ProfileScreen';
import { SettingsModal } from '../components/SettingsModal';
import { useLanguage } from '../i18n/LanguageContext';
import { formatCourse } from '../i18n/formatters';

interface HomeScreenProps {
  user: UserProfile;
  onProfileUpdated: (updated: UserProfile) => void;
  onLogout: () => void;
  serverHost: string;
  setServerHost: (h: string) => void;
  serverPort: string;
  setServerPort: (p: string) => void;
  onRoomJoined: (
    roomCode: string,
    playerId: string,
    isHost: boolean,
    initialPlayer?: {
      id: string;
      nickname: string;
      avatar_color: string;
      is_host: boolean;
      university?: string;
      faculty?: string;
      course?: string;
    }
  ) => void;
  initialRoomCode?: string;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  user,
  onProfileUpdated,
  onLogout,
  serverHost,
  serverPort,
  onRoomJoined,
  initialRoomCode,
}) => {
  const { language, t } = useLanguage();
  const [activeTab, setActiveTab] = useState<'play' | 'friends' | 'profile'>('play');
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode || '');
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showGameSelectModal, setShowGameSelectModal] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (initialRoomCode) {
      setRoomCodeInput(initialRoomCode);
    }
  }, [initialRoomCode]);

  const getBaseUrl = () => buildHttpUrl(serverHost, serverPort);

  const fetchWithTimeout = async (url: string, options: any = {}, timeoutMs = 4000) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const mergedHeaders = {
      'ngrok-skip-browser-warning': '1',
      ...(options.headers || {}),
    };
    try {
      const res = await fetch(url, { ...options, headers: mergedHeaders, signal: controller.signal });
      clearTimeout(timer);
      return res;
    } catch (err: any) {
      clearTimeout(timer);
      if (err.name === 'AbortError') {
        throw new Error(
          language === 'ru'
            ? `Таймаут подключения (4с). Сервер ${url} недоступен.`
            : `Connection timeout (4s). Server ${url} is unreachable.`
        );
      }
      throw err;
    }
  };

  const handleCreateRoom = async () => {
    setIsLoading(true);
    try {
      const res = await fetchWithTimeout(
        `${getBaseUrl()}/api/rooms/create`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nickname: user.username,
            avatar_color: user.avatar_color,
            user_id: user.id,
            university: user.university,
            faculty: user.faculty,
            course: user.course,
          }),
        },
        4000
      );

      if (!res.ok) {
        throw new Error(
          language === 'ru' ? `Сервер вернул ошибку ${res.status}` : `Server returned error ${res.status}`
        );
      }

      const data = await res.json();
      onRoomJoined(data.room_code, data.player_id, true, {
        id: data.player_id,
        nickname: user.username,
        avatar_color: user.avatar_color,
        is_host: true,
        university: user.university,
        faculty: user.faculty,
        course: user.course,
      });
    } catch (err: any) {
      Alert.alert(
        t('error'),
        language === 'ru'
          ? `Не удалось подключиться к игровому серверу ${getBaseUrl()}.\n${err.message}`
          : `Could not connect to game server ${getBaseUrl()}.\n${err.message}`
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleJoinRoom = async (overrideCode?: string) => {
    const code = (overrideCode || roomCodeInput).trim().toUpperCase();
    if (!code) {
      Alert.alert(t('code_required'), t('code_required_msg'));
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetchWithTimeout(
        `${getBaseUrl()}/api/rooms/join`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code,
            nickname: user.username,
            avatar_color: user.avatar_color,
            user_id: user.id,
            university: user.university,
            faculty: user.faculty,
            course: user.course,
          }),
        },
        4000
      );

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(
          errorData.detail || (language === 'ru' ? `Сервер вернул ${res.status}` : `Server returned ${res.status}`)
        );
      }

      const data = await res.json();
      onRoomJoined(data.room_code, data.player_id, false, {
        id: data.player_id,
        nickname: user.username,
        avatar_color: user.avatar_color,
        is_host: false,
        university: user.university,
        faculty: user.faculty,
        course: user.course,
      });
    } catch (err: any) {
      Alert.alert(t('error'), err.message || (language === 'ru' ? 'Не удалось войти в комнату' : 'Failed to join room'));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.rootContainer}
    >
      {/* Ambient Red / Blue Glow */}
      <LinearGradient
        colors={['rgba(220, 38, 38, 0.22)', 'rgba(99, 102, 241, 0.08)', 'transparent']}
        style={styles.ambientTopGlow}
        pointerEvents="none"
      />

      <View style={styles.contentArea}>
        {activeTab === 'friends' && (
          <FriendsScreen user={user} serverHost={serverHost} serverPort={serverPort} />
        )}

        {activeTab === 'profile' && (
          <ProfileScreen
            user={user}
            serverHost={serverHost}
            serverPort={serverPort}
            onProfileUpdated={onProfileUpdated}
          />
        )}

        {activeTab === 'play' && (
          <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
            {/* Header Greeting */}
            <View style={styles.header}>
              <View style={styles.topRow}>
                <View style={styles.syndicateTag}>
                  <View style={styles.pulsingRedDot} />
                  <Text style={styles.syndicateTagText}>{t('hub_tag')}</Text>
                </View>

                {/* Settings Gear Button (Opens Settings Modal) */}
                <TouchableOpacity
                  style={styles.settingsBtn}
                  onPress={() => setShowSettingsModal(true)}
                  activeOpacity={0.7}
                >
                  <Ionicons name="settings-sharp" size={18} color="#94a3b8" />
                </TouchableOpacity>
              </View>

              <Text style={styles.title}>{t('app_title')}</Text>
              <Text style={styles.subtitle}>{t('app_subtitle')}</Text>
            </View>

            {/* Profile Dossier Card */}
            <TouchableOpacity
              style={styles.profileMiniCard}
              onPress={() => setActiveTab('profile')}
              activeOpacity={0.85}
            >
              <LinearGradient
                colors={['rgba(255, 255, 255, 0.07)', 'rgba(13, 21, 39, 0.95)']}
                style={styles.profileMiniCardGrad}
              >
                <View style={styles.avatarWrapper}>
                  <Avatar name={user.username} color={user.avatar_color} size={50} />
                  <View style={styles.onlineBadge} />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.profileUsername}>@{user.username}</Text>
                    <View style={styles.levelBadge}>
                      <Text style={styles.levelBadgeText}>{t('player_badge')}</Text>
                    </View>
                  </View>
                  <Text style={styles.profileDetails} numberOfLines={1}>
                    {[user.university, user.faculty, formatCourse(user.course, language)].filter(Boolean).join(' • ') ||
                      t('tap_to_setup_profile')}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#64748b" />
              </LinearGradient>
            </TouchableOpacity>

            {/* Enter Room Hero Card */}
            <View style={styles.heroCard}>
              <LinearGradient
                colors={['rgba(88, 28, 135, 0.35)', 'rgba(30, 27, 75, 0.55)', 'rgba(13, 21, 39, 0.98)']}
                style={styles.heroCardGrad}
              >
                <View style={styles.heroHeader}>
                  <Text style={styles.heroTag}>{t('multiplayer_hub')}</Text>
                  <Text style={styles.heroTitle}>{t('room_for_game')}</Text>
                  <Text style={styles.heroSubtitle}>
                    {t('room_desc')}
                  </Text>
                </View>

                {/* Enter Code Row */}
                <View style={styles.codeRow}>
                  <TextInput
                    style={styles.codeInput}
                    value={roomCodeInput}
                    onChangeText={(text) => setRoomCodeInput(text.toUpperCase())}
                    placeholder={t('room_code_placeholder')}
                    placeholderTextColor="#64748b"
                    maxLength={6}
                    autoCapitalize="characters"
                  />
                  <TouchableOpacity
                    style={[styles.joinBtn, isLoading && styles.btnDisabled]}
                    onPress={() => handleJoinRoom()}
                    disabled={isLoading}
                  >
                    <LinearGradient
                      colors={['#4f46e5', '#4338ca']}
                      style={styles.joinBtnGrad}
                    >
                      <Text style={styles.joinBtnText}>{t('join_btn')}</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </View>

                {/* Big Prominent Create Room Button */}
                <TouchableOpacity
                  style={[styles.createBtnWrapper, isLoading && styles.btnDisabled]}
                  onPress={() => setShowGameSelectModal(true)}
                  disabled={isLoading}
                >
                  <LinearGradient
                    colors={['#059669', '#0d9488']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.createBtnGrad}
                  >
                    <FontAwesome5 name="plus-circle" size={16} color="#ffffff" />
                    <Text style={styles.createBtnText}>
                      {isLoading ? t('creating') : t('create_room_btn')}
                    </Text>
                  </LinearGradient>
                </TouchableOpacity>
              </LinearGradient>
            </View>

            {/* Game Modes Selection Catalog */}
            <View style={styles.gameModesSection}>
              <View style={styles.gameModesHeader}>
                <Text style={styles.gameModesTitle}>{t('game_catalog')}</Text>
                <Text style={styles.gameModesBadge}>{t('multiplayer_hot')}</Text>
              </View>

              <View style={styles.gameModesGrid}>
                <TouchableOpacity
                  style={[styles.gameModeCard, styles.gameModeCardMafia]}
                  onPress={() => setShowGameSelectModal(true)}
                  activeOpacity={0.8}
                >
                  <View style={styles.gameModeCardTop}>
                    <Text style={styles.gameModeEmoji}>🕵️‍♂️</Text>
                    <View style={styles.activeGamePill}>
                      <Text style={styles.activeGamePillText}>{t('active')}</Text>
                    </View>
                  </View>
                  <Text style={styles.gameModeTitle}>{t('mafia_title')}</Text>
                  <Text style={styles.gameModeDesc}>{t('mafia_desc')}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.gameModeCard, styles.gameModeCardImpostor]}
                  onPress={() => Alert.alert(t('impostor_title'), t('mode_in_development'))}
                  activeOpacity={0.8}
                >
                  <View style={styles.gameModeCardTop}>
                    <Text style={styles.gameModeEmoji}>🚀</Text>
                    <View style={styles.soonGamePill}>
                      <Text style={styles.soonGamePillText}>{t('soon')}</Text>
                    </View>
                  </View>
                  <Text style={styles.gameModeTitle}>{t('impostor_title')}</Text>
                  <Text style={styles.gameModeDesc}>{t('impostor_desc')}</Text>
                </TouchableOpacity>
              </View>

              <View style={[styles.gameModesGrid, { marginTop: 10 }]}>
                <TouchableOpacity
                  style={[styles.gameModeCard, styles.gameModeCardCrocodile]}
                  onPress={() => Alert.alert(t('crocodile_title'), t('mode_in_development'))}
                  activeOpacity={0.8}
                >
                  <View style={styles.gameModeCardTop}>
                    <Text style={styles.gameModeEmoji}>🐊</Text>
                    <View style={styles.soonGamePill}>
                      <Text style={styles.soonGamePillText}>{t('soon')}</Text>
                    </View>
                  </View>
                  <Text style={styles.gameModeTitle}>{t('crocodile_title')}</Text>
                  <Text style={styles.gameModeDesc}>{t('crocodile_desc')}</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.gameModeCard, styles.gameModeCardBunker]}
                  onPress={() => Alert.alert(t('bunker_title'), t('mode_in_development'))}
                  activeOpacity={0.8}
                >
                  <View style={styles.gameModeCardTop}>
                    <Text style={styles.gameModeEmoji}>🎭</Text>
                    <View style={styles.soonGamePill}>
                      <Text style={styles.soonGamePillText}>{t('soon')}</Text>
                    </View>
                  </View>
                  <Text style={styles.gameModeTitle}>{t('bunker_title')}</Text>
                  <Text style={styles.gameModeDesc}>{t('bunker_desc')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        )}
      </View>

      {/* Modern Bottom Navigation Bar */}
      <View style={styles.bottomNav}>
        <TouchableOpacity
          style={[styles.navItem, activeTab === 'play' && styles.navItemActive]}
          onPress={() => setActiveTab('play')}
        >
          <Ionicons
            name={activeTab === 'play' ? 'game-controller' : 'game-controller-outline'}
            size={22}
            color={activeTab === 'play' ? '#6366f1' : '#64748b'}
          />
          <Text style={[styles.navText, activeTab === 'play' && styles.navTextActive]}>
            {t('tab_play')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navItem, activeTab === 'friends' && styles.navItemActive]}
          onPress={() => setActiveTab('friends')}
        >
          <Ionicons
            name={activeTab === 'friends' ? 'people' : 'people-outline'}
            size={22}
            color={activeTab === 'friends' ? '#6366f1' : '#64748b'}
          />
          <Text style={[styles.navText, activeTab === 'friends' && styles.navTextActive]}>
            {t('tab_friends')}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.navItem, activeTab === 'profile' && styles.navItemActive]}
          onPress={() => setActiveTab('profile')}
        >
          <Ionicons
            name={activeTab === 'profile' ? 'person' : 'person-outline'}
            size={22}
            color={activeTab === 'profile' ? '#6366f1' : '#64748b'}
          />
          <Text style={[styles.navText, activeTab === 'profile' && styles.navTextActive]}>
            {t('tab_profile')}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Game Selection Modal for Room Creation */}
      <Modal
        visible={showGameSelectModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowGameSelectModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>{t('select_game_title')}</Text>
                <Text style={styles.modalSubtitle}>{t('select_game_sub')}</Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseBtn}
                onPress={() => setShowGameSelectModal(false)}
              >
                <Ionicons name="close" size={20} color="#94a3b8" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalScroll} showsVerticalScrollIndicator={false}>
              {/* Option 1: Classic Mafia */}
              <TouchableOpacity
                style={styles.selectGameItemActive}
                onPress={() => {
                  setShowGameSelectModal(false);
                  handleCreateRoom();
                }}
                activeOpacity={0.85}
              >
                <LinearGradient
                  colors={['rgba(239, 68, 68, 0.15)', 'rgba(30, 27, 75, 0.45)']}
                  style={styles.selectGameGrad}
                >
                  <View style={styles.selectGameIconCol}>
                    <Text style={{ fontSize: 32 }}>🕵️‍♂️</Text>
                  </View>
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                      <Text style={styles.selectGameTitle}>{t('mafia_title')}</Text>
                      <View style={styles.selectActiveBadge}>
                        <Text style={styles.selectActiveBadgeText}>{t('active')}</Text>
                      </View>
                    </View>
                    <Text style={styles.selectGamePlayers}>
                      {language === 'en' ? '👥 3 - 30 players • 25 Mafioso roles' : '👥 3 - 30 игроков • 25 ролей Mafioso'}
                    </Text>
                    <Text style={styles.selectGameDesc}>
                      {t('mafia_desc')}
                    </Text>
                    <View style={styles.selectCreateBtn}>
                      <Text style={styles.selectCreateBtnText}>➔ {t('create_room_btn')}</Text>
                    </View>
                  </View>
                </LinearGradient>
              </TouchableOpacity>

              {/* Option 2: Impostor */}
              <TouchableOpacity
                style={styles.selectGameItemDisabled}
                onPress={() => Alert.alert(t('impostor_title'), t('mode_in_development'))}
                activeOpacity={0.85}
              >
                <View style={styles.selectGameIconCol}>
                  <Text style={{ fontSize: 32 }}>🚀</Text>
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
                    <Text style={styles.selectGameTitleDisabled}>{t('impostor_title')}</Text>
                    <View style={styles.selectSoonBadge}>
                      <Text style={styles.selectSoonBadgeText}>{t('soon')}</Text>
                    </View>
                  </View>
                  <Text style={styles.selectGamePlayers}>
                    {language === 'en' ? '👥 4 - 15 players' : '👥 4 - 15 игроков'}
                  </Text>
                  <Text style={styles.selectGameDescDisabled}>
                    {t('impostor_desc')}
                  </Text>
                </View>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Global Settings Modal (Language switcher & Logout) */}
      <SettingsModal
        visible={showSettingsModal}
        onClose={() => setShowSettingsModal(false)}
        onLogout={onLogout}
      />
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    backgroundColor: '#060b14',
  },
  contentArea: {
    flex: 1,
  },
  container: {
    padding: 18,
    paddingTop: Platform.OS === 'ios' ? 54 : 36,
    paddingBottom: 28,
  },
  ambientTopGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 280,
  },
  header: {
    alignItems: 'center',
    marginBottom: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 14,
  },
  syndicateTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    gap: 8,
  },
  pulsingRedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ef4444',
  },
  syndicateTagText: {
    color: '#fca5a5',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1,
  },
  settingsBtn: {
    padding: 9,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 2,
    textShadowColor: 'rgba(239, 68, 68, 0.45)',
    textShadowOffset: { width: 0, height: 3 },
    textShadowRadius: 10,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 12,
    color: '#94a3b8',
    marginTop: 4,
    textAlign: 'center',
    fontWeight: '600',
  },
  profileMiniCard: {
    borderRadius: 20,
    overflow: 'hidden',
    marginBottom: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
  },
  profileMiniCardGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
  },
  avatarWrapper: {
    position: 'relative',
  },
  onlineBadge: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#10b981',
    borderWidth: 2,
    borderColor: '#0d1527',
  },
  profileUsername: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
  levelBadge: {
    backgroundColor: 'rgba(99, 102, 241, 0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.4)',
  },
  levelBadgeText: {
    color: '#a5b4fc',
    fontSize: 9,
    fontWeight: '900',
  },
  profileDetails: {
    color: '#38bdf8',
    fontSize: 11,
    marginTop: 2,
    fontWeight: '600',
  },
  heroCard: {
    borderRadius: 22,
    overflow: 'hidden',
    marginBottom: 20,
    borderWidth: 1.5,
    borderColor: 'rgba(99, 102, 241, 0.3)',
    shadowColor: '#4f46e5',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 12,
  },
  heroCardGrad: {
    padding: 20,
  },
  heroHeader: {
    marginBottom: 16,
  },
  heroTag: {
    color: '#a78bfa',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.5,
    marginBottom: 4,
  },
  heroTitle: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  heroSubtitle: {
    color: '#94a3b8',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 4,
  },
  codeRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  codeInput: {
    flex: 1,
    backgroundColor: 'rgba(10, 16, 32, 0.8)',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 3,
    textAlign: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  joinBtn: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  joinBtnGrad: {
    paddingHorizontal: 22,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 1,
  },
  createBtnWrapper: {
    borderRadius: 14,
    overflow: 'hidden',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },
  createBtnGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 14,
  },
  createBtnText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 1,
  },
  gameModesSection: {
    marginBottom: 20,
  },
  gameModesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  gameModesTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1,
  },
  gameModesBadge: {
    color: '#ef4444',
    fontSize: 11,
    fontWeight: '900',
  },
  gameModesGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  gameModeCard: {
    flex: 1,
    backgroundColor: '#0d1527',
    borderRadius: 18,
    padding: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  gameModeCardMafia: {
    borderColor: 'rgba(239, 68, 68, 0.3)',
    backgroundColor: 'rgba(239, 68, 68, 0.06)',
  },
  gameModeCardImpostor: {
    borderColor: 'rgba(168, 85, 247, 0.2)',
  },
  gameModeCardCrocodile: {
    borderColor: 'rgba(16, 185, 129, 0.2)',
  },
  gameModeCardBunker: {
    borderColor: 'rgba(245, 158, 11, 0.2)',
  },
  gameModeCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  gameModeEmoji: {
    fontSize: 26,
  },
  activeGamePill: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  activeGamePillText: {
    color: '#10b981',
    fontSize: 9,
    fontWeight: '900',
  },
  soonGamePill: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  soonGamePillText: {
    color: '#64748b',
    fontSize: 9,
    fontWeight: '800',
  },
  gameModeTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 4,
  },
  gameModeDesc: {
    color: '#94a3b8',
    fontSize: 11,
    lineHeight: 15,
  },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#0a0f1d',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    paddingVertical: 10,
    paddingBottom: Platform.OS === 'ios' ? 24 : 10,
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  navItemActive: {},
  navText: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '700',
  },
  navTextActive: {
    color: '#6366f1',
    fontWeight: '900',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(3, 7, 18, 0.8)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#0d1527',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 22,
    maxHeight: '80%',
    borderWidth: 1.5,
    borderColor: 'rgba(99, 102, 241, 0.3)',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  modalTitle: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1,
  },
  modalSubtitle: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 2,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalScroll: {
    marginBottom: 20,
  },
  selectGameItemActive: {
    borderRadius: 18,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(239, 68, 68, 0.4)',
    marginBottom: 12,
  },
  selectGameGrad: {
    flexDirection: 'row',
    padding: 16,
    alignItems: 'center',
  },
  selectGameIconCol: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  selectGameTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
  },
  selectActiveBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  selectActiveBadgeText: {
    color: '#10b981',
    fontSize: 9,
    fontWeight: '900',
  },
  selectGamePlayers: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  selectGameDesc: {
    color: '#94a3b8',
    fontSize: 11,
    lineHeight: 16,
    marginTop: 4,
  },
  selectCreateBtn: {
    marginTop: 10,
    backgroundColor: '#ef4444',
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    alignSelf: 'flex-start',
  },
  selectCreateBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  selectGameItemDisabled: {
    flexDirection: 'row',
    backgroundColor: '#0a1020',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.05)',
    marginBottom: 12,
    alignItems: 'center',
    opacity: 0.6,
  },
  selectGameTitleDisabled: {
    color: '#94a3b8',
    fontSize: 15,
    fontWeight: '800',
  },
  selectSoonBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  selectSoonBadgeText: {
    color: '#64748b',
    fontSize: 9,
    fontWeight: '800',
  },
  selectGameDescDisabled: {
    color: '#64748b',
    fontSize: 11,
    marginTop: 4,
    lineHeight: 16,
  },
  btnDisabled: {
    opacity: 0.6,
  },
});
