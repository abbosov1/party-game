import React, { useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { FontAwesome5, Ionicons, AntDesign } from '@expo/vector-icons';
import { authService } from '../services/auth';
import { UserProfile } from '../types';
import { buildHttpUrl } from '../constants';
import { GoogleSignInModal } from '../components/GoogleSignInModal';

interface LoginScreenProps {
  serverHost: string;
  setServerHost: (h: string) => void;
  serverPort: string;
  setServerPort: (p: string) => void;
  onLoginSuccess: (user: UserProfile) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  serverHost,
  setServerHost,
  serverPort,
  setServerPort,
  onLoginSuccess,
}) => {
  const [isLoading, setIsLoading] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showGoogleModal, setShowGoogleModal] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);

  const getBaseUrl = () => buildHttpUrl(serverHost, serverPort);

  const handleTestConnection = async () => {
    setTestingConnection(true);
    try {
      const res = await fetch(`${getBaseUrl()}/`, {
        headers: { 'ngrok-skip-browser-warning': '1' },
      });
      if (res.ok) {
        Alert.alert('✅ Связь есть!', `Успешное подключение к серверу: ${getBaseUrl()}`);
      } else {
        Alert.alert('⚠️ Ошибка сервера', `Сервер вернул статус HTTP ${res.status}`);
      }
    } catch (err: any) {
      Alert.alert('❌ Ошибка связи', `Не удалось связаться с ${getBaseUrl()}.\n${err.message}`);
    } finally {
      setTestingConnection(false);
    }
  };

  const handleGoogleAuthSuccess = async (data: {
    email: string;
    name?: string;
    googleId?: string;
  }) => {
    setShowGoogleModal(false);
    setIsLoading(true);
    try {
      const user = await authService.loginWithGoogle(serverHost, serverPort, {
        google_id: data.googleId,
        email: data.email,
        suggested_username: data.name ? data.name.replace(/[^a-zA-Z0-9_]/g, '') : undefined,
        avatar_color: '#6366f1',
      });
      onLoginSuccess(user);
    } catch (err: any) {
      Alert.alert('Ошибка входа', err.message || 'Не удалось завершить вход через Google');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      {/* Header */}
      <View style={styles.topRow}>
        <View style={styles.tag}>
          <Text style={styles.tagText}>CAMPUS PARTY GAMES</Text>
        </View>
        <TouchableOpacity style={styles.settingsBtn} onPress={() => setShowSettings(!showSettings)}>
          <Ionicons name="settings-sharp" size={20} color="#94a3b8" />
        </TouchableOpacity>
      </View>

      {/* Settings Modal */}
      {showSettings && (
        <View style={styles.settingsBox}>
          <Text style={styles.settingsLabel}>Адрес сервера (Server Host / IP):</Text>
          <TextInput
            style={styles.settingsInput}
            value={serverHost}
            onChangeText={setServerHost}
            placeholder="192.168.x.x или localhost"
            placeholderTextColor="#64748b"
            autoCapitalize="none"
          />
          <TouchableOpacity
            style={[styles.testBtn, testingConnection && { opacity: 0.6 }]}
            onPress={handleTestConnection}
            disabled={testingConnection}
          >
            <Text style={styles.testBtnText}>
              {testingConnection ? 'Проверка...' : 'ПРОВЕРИТЬ СОЕДИНЕНИЕ'}
            </Text>
          </TouchableOpacity>
          <Text style={styles.settingsHint}>
            Подключение к: {getBaseUrl()}
          </Text>
        </View>
      )}

      {/* App Branding */}
      <View style={styles.brandContainer}>
        <View style={styles.logoCircle}>
          <FontAwesome5 name="university" size={38} color="#6366f1" />
        </View>
        <Text style={styles.title}>CAMPUS GAMES</Text>
        <Text style={styles.subtitle}>
          Мафия и голосовые игры для однокурсников и друзей
        </Text>
      </View>

      {/* Main Google Sign-In Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Вход в аккаунт</Text>
        <Text style={styles.cardSubtitle}>
          Войдите через Google, чтобы привязать свой профиль студента, синхронизировать список друзей и получать приглашения в комнаты.
        </Text>

        <TouchableOpacity
          style={[styles.googleBtn, isLoading && styles.btnDisabled]}
          onPress={() => setShowGoogleModal(true)}
          disabled={isLoading}
        >
          <AntDesign name="google" size={22} color="#ea4335" />
          <Text style={styles.googleBtnText}>Войти через Google</Text>
        </TouchableOpacity>

        <View style={styles.infoBox}>
          <Ionicons name="shield-checkmark-outline" size={18} color="#38bdf8" />
          <Text style={styles.infoBoxText}>
            Вход осуществляется через защищенный интерфейс Google с возможностью выбора аккаунта.
          </Text>
        </View>
      </View>

      {isLoading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color="#6366f1" />
          <Text style={styles.loadingText}>Авторизация через Google...</Text>
        </View>
      )}

      {/* Real Google Account Chooser & Login Modal */}
      <GoogleSignInModal
        visible={showGoogleModal}
        onClose={() => setShowGoogleModal(false)}
        onSuccess={handleGoogleAuthSuccess}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 24,
    paddingTop: 54,
    backgroundColor: '#090d16',
    flexGrow: 1,
    justifyContent: 'center',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
    width: '100%',
  },
  tag: {
    backgroundColor: '#1e293b',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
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
  settingsBox: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#3b82f6',
    width: '100%',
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
  testBtn: {
    backgroundColor: '#3b82f6',
    borderRadius: 8,
    paddingVertical: 10,
    alignItems: 'center',
    marginTop: 10,
  },
  testBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  settingsHint: {
    color: '#94a3b8',
    fontSize: 11,
    marginTop: 6,
  },
  brandContainer: {
    alignItems: 'center',
    marginVertical: 24,
  },
  logoCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(99, 102, 241, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#6366f1',
    marginBottom: 16,
  },
  title: {
    fontSize: 30,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 2,
  },
  subtitle: {
    fontSize: 13,
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 6,
    paddingHorizontal: 20,
    lineHeight: 18,
  },
  card: {
    backgroundColor: '#131b2e',
    borderRadius: 22,
    padding: 24,
    borderWidth: 1,
    borderColor: '#1e293b',
    width: '100%',
    alignItems: 'center',
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#ffffff',
    marginBottom: 8,
  },
  cardSubtitle: {
    fontSize: 13,
    color: '#94a3b8',
    lineHeight: 19,
    textAlign: 'center',
    marginBottom: 24,
  },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingVertical: 16,
    width: '100%',
    gap: 12,
    shadowColor: '#ffffff',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  googleBtnText: {
    color: '#1f2937',
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(56, 189, 248, 0.08)',
    borderRadius: 12,
    padding: 12,
    marginTop: 20,
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.2)',
  },
  infoBoxText: {
    color: '#94a3b8',
    fontSize: 11,
    flex: 1,
    lineHeight: 16,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  loadingOverlay: {
    marginTop: 20,
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    color: '#94a3b8',
    fontSize: 13,
  },
});
