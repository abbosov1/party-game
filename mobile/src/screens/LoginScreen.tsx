import React, { useState, useEffect } from 'react';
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
import { googleAuthService } from '../services/googleAuth';
import { useLanguage } from '../i18n/LanguageContext';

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
  const [googleClientId, setGoogleClientId] = useState('');
  const [testingConnection, setTestingConnection] = useState(false);

  const { language, setLanguage, t } = useLanguage();

  useEffect(() => {
    googleAuthService.getStoredClientId().then((id) => setGoogleClientId(id));
  }, []);

  const getBaseUrl = () => buildHttpUrl(serverHost, serverPort);

  const handleTestConnection = async () => {
    setTestingConnection(true);
    try {
      const res = await fetch(`${getBaseUrl()}/`, {
        headers: { 'ngrok-skip-browser-warning': '1' },
      });
      if (res.ok) {
        Alert.alert(
          language === 'ru' ? '✅ Связь есть!' : '✅ Connected!',
          language === 'ru' ? `Успешное подключение к серверу: ${getBaseUrl()}` : `Successfully connected to server: ${getBaseUrl()}`
        );
      } else {
        Alert.alert(
          language === 'ru' ? '⚠️ Ошибка сервера' : '⚠️ Server Error',
          language === 'ru' ? `Сервер вернул статус HTTP ${res.status}` : `Server returned HTTP status ${res.status}`
        );
      }
    } catch (err: any) {
      Alert.alert(
        language === 'ru' ? '❌ Ошибка связи' : '❌ Connection Error',
        language === 'ru' ? `Не удалось связаться с ${getBaseUrl()}.\n${err.message}` : `Could not reach ${getBaseUrl()}.\n${err.message}`
      );
    } finally {
      setTestingConnection(false);
    }
  };

  const handleStartGoogleAuth = async () => {
    setIsLoading(true);
    try {
      const authResult = await googleAuthService.signInWithGoogle(googleClientId);
      if (!authResult) {
        setIsLoading(false);
        return; // User cancelled browser session
      }

      const email = authResult.email;
      const cleanName = authResult.name
        ? authResult.name.trim().replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '')
        : '';
      const emailPrefix = email ? email.split('@')[0].replace(/[^a-zA-Z0-9_]/g, '') : 'student';
      const suggestedUsername =
        cleanName.length >= 3 ? cleanName.slice(0, 20) : emailPrefix.slice(0, 20) || 'student';

      const user = await authService.loginWithGoogle(serverHost, serverPort, {
        token: authResult.token,
        google_id: authResult.googleId,
        email: authResult.email,
        suggested_username: suggestedUsername,
        avatar_color: '#6366f1',
      });
      onLoginSuccess(user);
    } catch (err: any) {
      if (err.message && err.message.includes('CLIENT_ID_REQUIRED')) {
        Alert.alert(
          language === 'ru' ? 'Требуется Google Client ID' : 'Google Client ID Required',
          language === 'ru'
            ? 'Для открытия официального окна Google (accounts.google.com) укажите Google OAuth Client ID из Google Cloud Console (console.cloud.google.com) в настройках.'
            : 'To open the official Google OAuth window, please set the Google OAuth Client ID in settings.',
          [
            { text: language === 'ru' ? 'Открыть настройки' : 'Open Settings', onPress: () => setShowSettings(true) },
            { text: t('cancel'), style: 'cancel' },
          ]
        );
      } else {
        Alert.alert(
          language === 'ru' ? 'Ошибка входа через Google' : 'Google Sign-In Error',
          err.message || (language === 'ru' ? 'Не удалось выполнить авторизацию' : 'Failed to authorize with Google')
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      {/* Header */}
      <View style={styles.topRow}>
        <View style={styles.tag}>
          <Text style={styles.tagText}>{t('login_tag')}</Text>
        </View>
        <TouchableOpacity
          style={styles.langSwitchBtn}
          onPress={() => setLanguage(language === 'ru' ? 'en' : 'ru')}
          activeOpacity={0.8}
        >
          <Text style={styles.langSwitchText}>
            {language === 'ru' ? '🇷🇺 RU' : '🇺🇸 EN'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* App Branding */}
      <View style={styles.brandContainer}>
        <View style={styles.logoCircle}>
          <FontAwesome5 name="user-secret" size={38} color="#6366f1" />
        </View>
        <Text style={styles.title}>PARTY GAME</Text>
        <Text style={styles.subtitle}>
          {t('login_desc')}
        </Text>
      </View>

      {/* Main Google Sign-In Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t('login_welcome')}</Text>
        <Text style={styles.cardSubtitle}>
          {t('login_card_sub')}
        </Text>

        <TouchableOpacity
          style={[styles.googleBtn, isLoading && styles.btnDisabled]}
          onPress={handleStartGoogleAuth}
          disabled={isLoading}
          activeOpacity={0.8}
        >
          <View style={styles.googleIconBadge}>
            <AntDesign name="google" size={20} color="#ea4335" />
          </View>
          <View style={{ alignItems: 'flex-start' }}>
            <Text style={styles.googleBtnText}>{t('login_google_btn')}</Text>
          </View>
        </TouchableOpacity>

        <View style={styles.infoBox}>
          <Ionicons name="shield-checkmark-outline" size={18} color="#38bdf8" />
          <Text style={styles.infoBoxText}>
            {t('login_privacy_hint')}
          </Text>
        </View>
      </View>

      {isLoading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color="#6366f1" />
          <Text style={styles.loadingText}>{t('loading')}</Text>
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 24,
    paddingTop: 54,
    backgroundColor: '#060b14',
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
    backgroundColor: '#0d1527',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(56, 189, 248, 0.3)',
  },
  tagText: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  settingsBtn: {
    padding: 8,
    backgroundColor: '#0d1527',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  langSwitchBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#0d1527',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.4)',
  },
  langSwitchText: {
    color: '#cbd5e1',
    fontSize: 12,
    fontWeight: '800',
  },
  settingsBox: {
    backgroundColor: '#0d1527',
    borderRadius: 18,
    padding: 18,
    marginBottom: 20,
    borderWidth: 1.5,
    borderColor: '#3b82f6',
    width: '100%',
    shadowColor: '#3b82f6',
    shadowOpacity: 0.2,
    shadowRadius: 10,
  },
  settingsLabel: {
    color: '#e2e8f0',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 6,
  },
  settingsInput: {
    backgroundColor: '#060b14',
    borderRadius: 12,
    padding: 12,
    color: '#ffffff',
    fontSize: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  testBtn: {
    backgroundColor: '#0284c7',
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 10,
    shadowColor: '#0284c7',
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },
  testBtnText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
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
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#ef4444',
    marginBottom: 16,
    shadowColor: '#ef4444',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
    elevation: 8,
  },
  title: {
    fontSize: 32,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 3,
    textShadowColor: 'rgba(239, 68, 68, 0.4)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 12,
  },
  subtitle: {
    fontSize: 13,
    color: '#94a3b8',
    textAlign: 'center',
    marginTop: 6,
    paddingHorizontal: 20,
    lineHeight: 18,
    fontWeight: '600',
  },
  card: {
    backgroundColor: '#0d1527',
    borderRadius: 24,
    padding: 24,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    width: '100%',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 6,
  },
  cardTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: '#ffffff',
    marginBottom: 8,
    letterSpacing: 0.5,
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
    borderRadius: 18,
    paddingVertical: 16,
    width: '100%',
    gap: 12,
    shadowColor: '#ffffff',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 6,
  },
  googleIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleBtnText: {
    color: '#0f172a',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  googleBtnSubText: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 1,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(56, 189, 248, 0.08)',
    borderRadius: 14,
    padding: 14,
    marginTop: 20,
    gap: 10,
    borderWidth: 1.5,
    borderColor: 'rgba(56, 189, 248, 0.25)',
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
