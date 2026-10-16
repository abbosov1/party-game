import React, { useState } from 'react';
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
import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import { AVATAR_COLORS, DEFAULT_PORT, buildHttpUrl } from '../constants';
import { Avatar } from '../components/Avatar';

interface HomeScreenProps {
  serverHost: string;
  setServerHost: (h: string) => void;
  serverPort: string;
  setServerPort: (p: string) => void;
  onRoomJoined: (
    roomCode: string,
    playerId: string,
    isHost: boolean,
    initialPlayer?: { id: string; nickname: string; avatar_color: string; is_host: boolean }
  ) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  serverHost,
  setServerHost,
  serverPort,
  setServerPort,
  onRoomJoined,
}) => {
  const [nickname, setNickname] = useState('');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [selectedColor, setSelectedColor] = useState(AVATAR_COLORS[6]); // indigo
  const [showSettings, setShowSettings] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);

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
        throw new Error(`Connection timed out (4s). Server at ${url} is unreachable.\nCheck Wi-Fi and Settings ⚙️`);
      }
      throw err;
    }
  };

  const handleTestConnection = async () => {
    setTestingConnection(true);
    try {
      const res = await fetchWithTimeout(`${getBaseUrl()}/`, {}, 3000);
      if (res.ok) {
        Alert.alert('✅ Connected!', `Successfully connected to game server at ${getBaseUrl()}`);
      } else {
        Alert.alert('⚠️ Server Error', `Server replied with HTTP status ${res.status}`);
      }
    } catch (err: any) {
      Alert.alert('❌ Connection Failed', `Cannot reach ${getBaseUrl()}.\nError: ${err.message}`);
    } finally {
      setTestingConnection(false);
    }
  };

  const handleCreateRoom = async () => {
    if (!nickname.trim()) {
      Alert.alert('Nickname required', 'Please enter your student nickname first.');
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetchWithTimeout(
        `${getBaseUrl()}/api/rooms/create`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            nickname: nickname.trim(),
            avatar_color: selectedColor,
          }),
        },
        4000
      );

      if (!res.ok) {
        throw new Error(`Server returned ${res.status}`);
      }

      const data = await res.json();
      onRoomJoined(data.room_code, data.player_id, true, {
        id: data.player_id,
        nickname: nickname.trim(),
        avatar_color: selectedColor,
        is_host: true,
      });
    } catch (err: any) {
      Alert.alert(
        'Connection Error',
        `Could not connect to game server at ${getBaseUrl()}.\nPlease check your computer Wi-Fi IP in Settings ⚙️\nError: ${err.message}`
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleJoinRoom = async () => {
    if (!nickname.trim()) {
      Alert.alert('Nickname required', 'Please enter your student nickname first.');
      return;
    }
    if (!roomCodeInput.trim()) {
      Alert.alert('Room code required', 'Please enter the 6-letter room code.');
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
            code: roomCodeInput.trim().toUpperCase(),
            nickname: nickname.trim(),
            avatar_color: selectedColor,
          }),
        },
        4000
      );

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.detail || `Server returned ${res.status}`);
      }

      const data = await res.json();
      onRoomJoined(data.room_code, data.player_id, false, {
        id: data.player_id,
        nickname: nickname.trim(),
        avatar_color: selectedColor,
        is_host: false,
      });
    } catch (err: any) {
      Alert.alert('Cannot Join Room', err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.keyboardContainer}
    >
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.badgeRow}>
            <View style={styles.tag}>
              <Text style={styles.tagText}>🎓 UNIVERSITY EDITION</Text>
            </View>
            <TouchableOpacity
              style={styles.settingsBtn}
              onPress={() => setShowSettings(!showSettings)}
            >
              <Ionicons name="settings-sharp" size={20} color="#94a3b8" />
            </TouchableOpacity>
          </View>
          <Text style={styles.title}>CAMPUS CHAOS</Text>
          <Text style={styles.subtitle}>Multiplayer Party Games for Classmates</Text>
        </View>

        {/* Server IP Configuration (Toggleable) */}
        {showSettings && (
          <View style={styles.settingsBox}>
            <Text style={styles.settingsLabel}>Game Server Host / IP:</Text>
            <TextInput
              style={styles.settingsInput}
              value={serverHost}
              onChangeText={setServerHost}
              placeholder="e.g. 192.168.1.100 or localhost"
              placeholderTextColor="#64748b"
              autoCapitalize="none"
            />
            <TouchableOpacity
              style={[styles.testConnBtn, testingConnection && { opacity: 0.6 }]}
              onPress={handleTestConnection}
              disabled={testingConnection}
            >
              <Text style={styles.testConnBtnText}>
                {testingConnection ? 'Checking connection...' : 'TEST SERVER CONNECTION'}
              </Text>
            </TouchableOpacity>
            <Text style={styles.settingsHint}>
              Server Address: {getBaseUrl()} (auto-detected)
            </Text>
          </View>
        )}

        {/* Player Profile Setup */}
        <View style={styles.card}>
          <Text style={styles.cardLabel}>YOUR PROFILE</Text>
          <View style={styles.profileRow}>
            <Avatar name={nickname || 'U'} color={selectedColor} size={64} />
            <View style={styles.inputCol}>
              <Text style={styles.fieldLabel}>Nickname / Student Name</Text>
              <TextInput
                style={styles.textInput}
                value={nickname}
                onChangeText={setNickname}
                placeholder="e.g. Sardor, Alex, Professor..."
                placeholderTextColor="#64748b"
                maxLength={16}
              />
            </View>
          </View>

          {/* Color Picker */}
          <Text style={[styles.fieldLabel, { marginTop: 16 }]}>Choose Avatar Color</Text>
          <View style={styles.colorsRow}>
            {AVATAR_COLORS.map((col) => (
              <TouchableOpacity
                key={col}
                onPress={() => setSelectedColor(col)}
                style={[
                  styles.colorDot,
                  { backgroundColor: col },
                  selectedColor === col && styles.colorDotSelected,
                ]}
              />
            ))}
          </View>
        </View>

        {/* Action Buttons */}
        <View style={styles.actionsContainer}>
          <TouchableOpacity
            style={[styles.primaryBtn, isLoading && styles.btnDisabled]}
            onPress={handleCreateRoom}
            disabled={isLoading}
          >
            <FontAwesome5 name="plus-circle" size={18} color="#ffffff" />
            <Text style={styles.primaryBtnText}>
              {isLoading ? 'Creating Room...' : 'CREATE NEW PARTY ROOM'}
            </Text>
          </TouchableOpacity>

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>OR JOIN CLASSMATES</Text>
            <View style={styles.dividerLine} />
          </View>

          <View style={styles.joinRow}>
            <TextInput
              style={styles.codeInput}
              value={roomCodeInput}
              onChangeText={(text) => setRoomCodeInput(text.toUpperCase())}
              placeholder="ROOM CODE"
              placeholderTextColor="#64748b"
              maxLength={6}
              autoCapitalize="characters"
            />
            <TouchableOpacity
              style={[styles.joinBtn, isLoading && styles.btnDisabled]}
              onPress={handleJoinRoom}
              disabled={isLoading}
            >
              <Text style={styles.joinBtnText}>JOIN</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Game Mode Teaser */}
        <View style={styles.gameModesBox}>
          <Text style={styles.gameModesTitle}>🎮 FEATURED GAME #1</Text>
          <View style={styles.gameItem}>
            <FontAwesome5 name="user-secret" size={24} color="#ef4444" />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.gameItemName}>Campus Mafia</Text>
              <Text style={styles.gameItemDesc}>
                Silent haptic night actions, automated moderator, Doctor saves, Detective clues, and Ghost Mode for the dead!
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  keyboardContainer: {
    flex: 1,
    backgroundColor: '#090d16',
  },
  container: {
    padding: 24,
    paddingTop: 54,
  },
  header: {
    alignItems: 'center',
    marginBottom: 28,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    marginBottom: 10,
  },
  tag: {
    backgroundColor: '#1e293b',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#334155',
  },
  tagText: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
  },
  settingsBtn: {
    padding: 6,
  },
  title: {
    fontSize: 32,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 2,
    textShadowColor: 'rgba(99, 102, 241, 0.4)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 10,
  },
  subtitle: {
    fontSize: 14,
    color: '#94a3b8',
    marginTop: 4,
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
    letterSpacing: 0.5,
  },
  card: {
    backgroundColor: '#131b2e',
    borderRadius: 18,
    padding: 20,
    borderWidth: 1,
    borderColor: '#1e293b',
    marginBottom: 24,
  },
  cardLabel: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 14,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  inputCol: {
    flex: 1,
  },
  fieldLabel: {
    color: '#cbd5e1',
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  textInput: {
    backgroundColor: '#090d16',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    borderWidth: 1,
    borderColor: '#334155',
  },
  colorsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  colorDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  colorDotSelected: {
    borderWidth: 3,
    borderColor: '#ffffff',
    transform: [{ scale: 1.15 }],
  },
  actionsContainer: {
    marginBottom: 28,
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
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 20,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: '#1e293b',
  },
  dividerText: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '700',
    marginHorizontal: 12,
    letterSpacing: 1,
  },
  joinRow: {
    flexDirection: 'row',
    gap: 12,
  },
  codeInput: {
    flex: 1,
    backgroundColor: '#131b2e',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 4,
    textAlign: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  joinBtn: {
    backgroundColor: '#0ea5e9',
    borderRadius: 12,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinBtnText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1,
  },
  gameModesBox: {
    backgroundColor: '#131b2e',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
    marginBottom: 40,
  },
  gameModesTitle: {
    color: '#38bdf8',
    fontSize: 12,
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
    fontSize: 15,
    fontWeight: '700',
  },
  gameItemDesc: {
    color: '#94a3b8',
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
});
