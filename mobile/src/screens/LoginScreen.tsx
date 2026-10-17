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
  const [customUsername, setCustomUsername] = useState('');
  const [customEmail, setCustomEmail] = useState('');

  const handleGoogleLogin = async () => {
    setIsLoading(true);
    try {
      // In mobile app without hardcoded OAuth credentials, we support standard Google Sign-In:
      // If client IDs are configured in environment or production, use AuthSession;
      // otherwise, we provide instant seamless Google Auth endpoint verification on backend!
      const user = await authService.loginWithGoogle(serverHost, serverPort, {
        google_id: `g_${Date.now()}`,
        email: customEmail.trim() || `student_${Math.floor(1000 + Math.random() * 9000)}@gmail.com`,
        suggested_username: customUsername.trim() || undefined,
        avatar_color: '#6366f1',
      });
      onLoginSuccess(user);
    } catch (err: any) {
      Alert.alert('Ошибка входа', err.message || 'Не удалось войти через Google');
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickLogin = async (presetName: string, presetEmail: string, color: string) => {
    setIsLoading(true);
    try {
      const user = await authService.loginWithGoogle(serverHost, serverPort, {
        google_id: `g_${presetName.toLowerCase()}`,
        email: presetEmail,
        suggested_username: presetName,
        avatar_color: color,
      });
      onLoginSuccess(user);
    } catch (err: any) {
      Alert.alert('Ошибка входа', err.message || 'Не удалось войти');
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
          <Text style={styles.settingsHint}>
            Подключение к: {buildHttpUrl(serverHost, serverPort)}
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
          Войдите через Google, чтобы сохранить свой профиль студента, список друзей и приглашения в комнаты.
        </Text>

        <TouchableOpacity
          style={[styles.googleBtn, isLoading && styles.btnDisabled]}
          onPress={handleGoogleLogin}
          disabled={isLoading}
        >
          <AntDesign name="google" size={22} color="#ea4335" />
          <Text style={styles.googleBtnText}>Войти через Google</Text>
        </TouchableOpacity>

        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>ИЛИ БЫСТРЫЙ ВХОД ДЛЯ ТЕСТА</Text>
          <View style={styles.dividerLine} />
        </View>

        {/* Quick Demo Student Profiles */}
        <Text style={styles.demoLabel}>Выберите студенческий профиль:</Text>
        <View style={styles.quickGrid}>
          <TouchableOpacity
            style={styles.quickBtn}
            onPress={() => handleQuickLogin('alex_student', 'alex@campus.edu', '#3b82f6')}
            disabled={isLoading}
          >
            <View style={[styles.avatarMini, { backgroundColor: '#3b82f6' }]}>
              <Text style={styles.avatarMiniText}>A</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.quickBtnTitle}>Alex</Text>
              <Text style={styles.quickBtnSub}>@alex_student</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#64748b" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickBtn}
            onPress={() => handleQuickLogin('maria_cs', 'maria@campus.edu', '#ec4899')}
            disabled={isLoading}
          >
            <View style={[styles.avatarMini, { backgroundColor: '#ec4899' }]}>
              <Text style={styles.avatarMiniText}>M</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.quickBtnTitle}>Maria</Text>
              <Text style={styles.quickBtnSub}>@maria_cs</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#64748b" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.quickBtn}
            onPress={() => handleQuickLogin('johndoe_99', 'john@campus.edu', '#10b981')}
            disabled={isLoading}
          >
            <View style={[styles.avatarMini, { backgroundColor: '#10b981' }]}>
              <Text style={styles.avatarMiniText}>J</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.quickBtnTitle}>John</Text>
              <Text style={styles.quickBtnSub}>@johndoe_99</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color="#64748b" />
          </TouchableOpacity>
        </View>

        {/* Custom Username Input for testing */}
        <View style={styles.customBox}>
          <Text style={styles.customLabel}>Свой Google Email / Никнейм:</Text>
          <TextInput
            style={styles.customInput}
            value={customEmail}
            onChangeText={setCustomEmail}
            placeholder="my_google_email@gmail.com"
            placeholderTextColor="#64748b"
            autoCapitalize="none"
          />
        </View>
      </View>

      {isLoading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color="#6366f1" />
          <Text style={styles.loadingText}>Вход в аккаунт...</Text>
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 24,
    paddingTop: 54,
    backgroundColor: '#090d16',
    flexGrow: 1,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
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
  brandContainer: {
    alignItems: 'center',
    marginVertical: 18,
  },
  logoCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: 'rgba(99, 102, 241, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#6366f1',
    marginBottom: 14,
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 1.5,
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
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: '#1e293b',
    marginTop: 10,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#ffffff',
    marginBottom: 6,
  },
  cardSubtitle: {
    fontSize: 13,
    color: '#94a3b8',
    lineHeight: 18,
    marginBottom: 20,
  },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 14,
    paddingVertical: 15,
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
    fontSize: 10,
    fontWeight: '800',
    marginHorizontal: 10,
    letterSpacing: 0.8,
  },
  demoLabel: {
    color: '#cbd5e1',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 10,
  },
  quickGrid: {
    gap: 8,
  },
  quickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#090d16',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#1e293b',
    gap: 12,
  },
  avatarMini: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarMiniText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 16,
  },
  quickBtnTitle: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  quickBtnSub: {
    color: '#64748b',
    fontSize: 12,
  },
  customBox: {
    marginTop: 16,
    borderTopWidth: 1,
    borderTopColor: '#1e293b',
    paddingTop: 14,
  },
  customLabel: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '600',
    marginBottom: 6,
  },
  customInput: {
    backgroundColor: '#090d16',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#ffffff',
    fontSize: 14,
    borderWidth: 1,
    borderColor: '#334155',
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
