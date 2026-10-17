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
} from 'react-native';
import { FontAwesome5, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { DEFAULT_PORT, buildHttpUrl } from '../constants';
import { Avatar } from '../components/Avatar';
import { UserProfile } from '../types';
import { FriendsScreen } from './FriendsScreen';
import { ProfileScreen } from './ProfileScreen';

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
  setServerHost,
  serverPort,
  setServerPort,
  onRoomJoined,
  initialRoomCode,
}) => {
  const [activeTab, setActiveTab] = useState<'play' | 'friends' | 'profile'>('play');
  const [roomCodeInput, setRoomCodeInput] = useState(initialRoomCode || '');
  const [showSettings, setShowSettings] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);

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
        throw new Error(`Таймаут подключения (4с). Сервер ${url} недоступен.\nПроверьте Wi-Fi и настройки ⚙️`);
      }
      throw err;
    }
  };

  const handleTestConnection = async () => {
    setTestingConnection(true);
    try {
      const res = await fetchWithTimeout(`${getBaseUrl()}/`, {}, 3000);
      if (res.ok) {
        Alert.alert('✅ Подключено!', `Успешное подключение к серверу: ${getBaseUrl()}`);
      } else {
        Alert.alert('⚠️ Ошибка сервера', `Сервер вернул статус HTTP ${res.status}`);
      }
    } catch (err: any) {
      Alert.alert('❌ Ошибка связи', `Не удалось связаться с ${getBaseUrl()}.\n${err.message}`);
    } finally {
      setTestingConnection(false);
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
        throw new Error(`Сервер вернул ошибку ${res.status}`);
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
        'Ошибка создания комнаты',
        `Не удалось подключиться к игровому серверу ${getBaseUrl()}.\nПроверьте IP адрес компьютера в настройках ⚙️\n${err.message}`
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleJoinRoom = async (overrideCode?: string) => {
    const code = (overrideCode || roomCodeInput).trim().toUpperCase();
    if (!code) {
      Alert.alert('Код комнаты обязателен', 'Пожалуйста, введите 6-значный код комнаты.');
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
        throw new Error(errorData.detail || `Сервер вернул ${res.status}`);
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
      Alert.alert('Не удалось войти в комнату', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.rootContainer}
    >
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
            onLogout={onLogout}
          />
        )}

        {activeTab === 'play' && (
          <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
            {/* Header Greeting */}
            <View style={styles.header}>
              <View style={styles.topRow}>
                <View style={styles.studentBadge}>
                  <Text style={styles.studentBadgeText}>
                    🎓 {user.university ? user.university : 'Студент'}
                  </Text>
                </View>
                <TouchableOpacity
                  style={styles.settingsBtn}
                  onPress={() => setShowSettings(!showSettings)}
                >
                  <Ionicons name="settings-sharp" size={20} color="#94a3b8" />
                </TouchableOpacity>
              </View>

              <Text style={styles.title}>CAMPUS MAFIA</Text>
              <Text style={styles.subtitle}>Голосовая ролевая игра для студентов и однокурсников</Text>
            </View>

            {/* Server Configuration */}
            {showSettings && (
              <View style={styles.settingsBox}>
                <Text style={styles.settingsLabel}>Адрес сервера (Server IP):</Text>
                <TextInput
                  style={styles.settingsInput}
                  value={serverHost}
                  onChangeText={setServerHost}
                  placeholder="e.g. 192.168.1.100 или localhost"
                  placeholderTextColor="#64748b"
                  autoCapitalize="none"
                />
                <TouchableOpacity
                  style={[styles.testConnBtn, testingConnection && { opacity: 0.6 }]}
                  onPress={handleTestConnection}
                  disabled={testingConnection}
                >
                  <Text style={styles.testConnBtnText}>
                    {testingConnection ? 'Проверка...' : 'ПРОВЕРИТЬ СОЕДИНЕНИЕ'}
                  </Text>
                </TouchableOpacity>
                <Text style={styles.settingsHint}>
                  Адрес: {getBaseUrl()}
                </Text>
              </View>
            )}

            {/* Profile Mini Card */}
            <TouchableOpacity
              style={styles.profileMiniCard}
              onPress={() => setActiveTab('profile')}
              activeOpacity={0.8}
            >
              <Avatar name={user.username} color={user.avatar_color} size={54} />
              <View style={{ flex: 1, marginLeft: 14 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={styles.profileUsername}>@{user.username}</Text>
                  <View style={styles.verifiedDot} />
                </View>
                <Text style={styles.profileDetails} numberOfLines={1}>
                  {[user.university, user.faculty, user.course].filter(Boolean).join(' • ') ||
                    'Нажмите, чтобы настроить ВУЗ и курс'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color="#64748b" />
            </TouchableOpacity>

            {/* Action Buttons */}
            <View style={styles.actionsContainer}>
              <TouchableOpacity
                style={[styles.primaryBtn, isLoading && styles.btnDisabled]}
                onPress={handleCreateRoom}
                disabled={isLoading}
              >
                <FontAwesome5 name="plus-circle" size={18} color="#ffffff" />
                <Text style={styles.primaryBtnText}>
                  {isLoading ? 'СОЗДАНИЕ...' : 'СОЗДАТЬ НОВУЮ КОМНАТУ'}
                </Text>
              </TouchableOpacity>

              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>ИЛИ ВОЙТИ ПО КОДУ</Text>
                <View style={styles.dividerLine} />
              </View>

              <View style={styles.joinRow}>
                <TextInput
                  style={styles.codeInput}
                  value={roomCodeInput}
                  onChangeText={(text) => setRoomCodeInput(text.toUpperCase())}
                  placeholder="КОД"
                  placeholderTextColor="#64748b"
                  maxLength={6}
                  autoCapitalize="characters"
                />
                <TouchableOpacity
                  style={[styles.joinBtn, isLoading && styles.btnDisabled]}
                  onPress={() => handleJoinRoom()}
                  disabled={isLoading}
                >
                  <Text style={styles.joinBtnText}>ВОЙТИ</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Game Mode Teaser */}
            <View style={styles.gameModesBox}>
              <Text style={styles.gameModesTitle}>🎮 ОСНОВНОЙ РЕЖИМ</Text>
              <View style={styles.gameItem}>
                <FontAwesome5 name="user-secret" size={24} color="#ef4444" />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.gameItemName}>Кампус Мафия (Голос & Чат)</Text>
                  <Text style={styles.gameItemDesc}>
                    Комиссар (проверка/выстрел), Дон Мафии, Доктор, Джэстер и Призрачный режим для выбывших студентов!
                  </Text>
                </View>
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
            Игра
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
            Друзья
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
            Профиль
          </Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    backgroundColor: '#090d16',
  },
  contentArea: {
    flex: 1,
  },
  container: {
    padding: 20,
    paddingTop: 54,
    paddingBottom: 20,
  },
  header: {
    alignItems: 'center',
    marginBottom: 20,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 10,
  },
  studentBadge: {
    backgroundColor: '#1e293b',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  studentBadgeText: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  settingsBtn: {
    padding: 6,
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 2,
    textShadowColor: 'rgba(99, 102, 241, 0.4)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 10,
  },
  subtitle: {
    fontSize: 13,
    color: '#94a3b8',
    marginTop: 4,
    textAlign: 'center',
  },
  settingsBox: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#3b82f6',
  },
  settingsLabel: {
    color: '#e2e8f0',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  settingsInput: {
    backgroundColor: '#0f172a',
    borderRadius: 8,
    padding: 10,
    color: '#ffffff',
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#475569',
  },
  settingsHint: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 6,
  },
  testConnBtn: {
    backgroundColor: '#3b82f6',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 10,
  },
  testConnBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  profileMiniCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#131b2e',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1e293b',
    marginBottom: 22,
  },
  profileUsername: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
  verifiedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10b981',
  },
  profileDetails: {
    color: '#38bdf8',
    fontSize: 12,
    marginTop: 3,
    fontWeight: '600',
  },
  actionsContainer: {
    marginBottom: 24,
  },
  primaryBtn: {
    backgroundColor: '#6366f1',
    borderRadius: 14,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: '#6366f1',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 6,
  },
  primaryBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 18,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#1e293b',
  },
  dividerText: {
    color: '#64748b',
    fontSize: 10,
    fontWeight: '800',
    marginHorizontal: 10,
    letterSpacing: 0.8,
  },
  joinRow: {
    flexDirection: 'row',
    gap: 10,
  },
  codeInput: {
    flex: 1,
    backgroundColor: '#131b2e',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 13,
    color: '#ffffff',
    fontSize: 17,
    fontWeight: '800',
    letterSpacing: 4,
    textAlign: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  joinBtn: {
    backgroundColor: '#0ea5e9',
    borderRadius: 12,
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1,
  },
  gameModesBox: {
    backgroundColor: '#131b2e',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    marginBottom: 20,
  },
  gameModesTitle: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 10,
  },
  gameItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#090d16',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  gameItemName: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  gameItemDesc: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
  bottomNav: {
    flexDirection: 'row',
    backgroundColor: '#0d1322',
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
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
    fontWeight: '800',
  },
});
