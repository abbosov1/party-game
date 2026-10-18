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
import { FontAwesome5, Ionicons, Feather, AntDesign } from '@expo/vector-icons';
import { authService } from '../services/auth';
import { googleAuthService } from '../services/googleAuth';
import { UserProfile } from '../types';
import { buildHttpUrl } from '../constants';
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
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [testingConnection, setTestingConnection] = useState(false);

  const { language, setLanguage, t } = useLanguage();

  const getBaseUrl = () => buildHttpUrl(serverHost, serverPort);

  const handleTestConnection = async () => {
    setTestingConnection(true);
    try {
      const res = await fetch(`${getBaseUrl()}/`, {
        headers: { 'ngrok-skip-browser-warning': '1' },
      });
      if (res.ok) {
        Alert.alert(
          t('login_test_conn_success'),
          `${t('login_test_conn_success_msg')} ${getBaseUrl()}`
        );
      } else {
        Alert.alert(
          t('login_test_conn_err'),
          t('login_test_conn_err_status').replace('{status}', String(res.status))
        );
      }
    } catch (err: any) {
      Alert.alert(
        t('login_test_conn_fail'),
        `${t('login_test_conn_fail_msg')}: ${getBaseUrl()}.\n${err.message || ''}`
      );
    } finally {
      setTestingConnection(false);
    }
  };

  const handleStartGoogleAuth = async () => {
    setIsLoading(true);
    try {
      const authResult = await googleAuthService.signInWithGoogle();
      if (!authResult) {
        setIsLoading(false);
        return; // User cancelled
      }

      const loggedInUser = await authService.loginWithGoogle(serverHost, serverPort, {
        token: authResult.token,
        id_token: authResult.idToken,
        email: authResult.email,
        google_id: authResult.googleId,
        suggested_username: authResult.name || authResult.email?.split('@')[0],
      });

      onLoginSuccess(loggedInUser);
    } catch (err: any) {
      console.warn('Google auth error:', err);
      Alert.alert(t('login_err_failed'), err.message || t('login_err_generic'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoginOrRegister = async () => {
    const cleanUsername = username.trim();
    if (!cleanUsername) {
      Alert.alert(
        t('login_err_username_empty'),
        t('login_err_username_empty_msg')
      );
      return;
    }

    if (cleanUsername.length < 3 || cleanUsername.length > 24) {
      Alert.alert(
        t('login_err_username_length'),
        t('login_err_username_length_msg')
      );
      return;
    }

    if (!password || password.length < 4) {
      Alert.alert(
        t('login_err_password_short'),
        t('login_err_password_short_msg')
      );
      return;
    }

    setIsLoading(true);
    try {
      const result = await authService.loginWithCredentials(serverHost, serverPort, {
        username: cleanUsername,
        password,
        avatar_color: '#6366f1',
      });

      onLoginSuccess(result.user);
    } catch (err: any) {
      Alert.alert(
        t('login_err_failed'),
        err.message || t('login_err_generic')
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      {/* Top Header */}
      <View style={styles.topRow}>
        <View style={styles.tag}>
          <Text style={styles.tagText}>{t('login_tag')}</Text>
        </View>

        <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
          <TouchableOpacity
            style={styles.settingsBtn}
            onPress={() => setShowSettings(!showSettings)}
            activeOpacity={0.8}
          >
            <Ionicons name="settings-sharp" size={18} color="#94a3b8" />
          </TouchableOpacity>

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
      </View>

      {/* Server Settings Accordion */}
      {showSettings && (
        <View style={styles.settingsBox}>
          <Text style={styles.settingsLabel}>
            {t('login_server_host_label')}
          </Text>
          <TextInput
            style={styles.settingsInput}
            value={serverHost}
            onChangeText={setServerHost}
            placeholder="promoderation-renato-doctorally.ngrok-free.dev"
            placeholderTextColor="#64748b"
            autoCapitalize="none"
          />

          <Text style={[styles.settingsLabel, { marginTop: 12 }]}>
            {t('login_server_port_label')}
          </Text>
          <TextInput
            style={styles.settingsInput}
            value={serverPort}
            onChangeText={setServerPort}
            placeholder="8001"
            placeholderTextColor="#64748b"
            keyboardType="numeric"
          />

          <TouchableOpacity
            style={[styles.testBtn, testingConnection && styles.btnDisabled]}
            onPress={handleTestConnection}
            disabled={testingConnection}
            activeOpacity={0.8}
          >
            <Text style={styles.testBtnText}>
              {testingConnection ? t('login_test_conn_testing') : t('login_test_conn_btn')}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* App Branding */}
      <View style={styles.brandContainer}>
        <View style={styles.logoCircle}>
          <FontAwesome5 name="user-secret" size={38} color="#6366f1" />
        </View>
        <Text style={styles.title}>{t('app_title')}</Text>
        <Text style={styles.subtitle}>{t('login_desc')}</Text>
      </View>

      {/* Main Login / Register Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t('login_signin_title')}</Text>
        <Text style={styles.cardSubtitle}>{t('login_signin_subtitle')}</Text>

        {/* 1. Official Google Sign-In Button */}
        <TouchableOpacity
          style={[styles.googleBtn, isLoading && styles.btnDisabled]}
          onPress={handleStartGoogleAuth}
          disabled={isLoading}
          activeOpacity={0.85}
        >
          <View style={styles.googleIconBadge}>
            <AntDesign name="google" size={20} color="#ea4335" />
          </View>
          <Text style={styles.googleBtnText}>{t('login_google_btn')}</Text>
        </TouchableOpacity>

        {/* Divider: --- ИЛИ / OR --- */}
        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>{t('login_or_divider')}</Text>
          <View style={styles.dividerLine} />
        </View>

        {/* Input 1: Username */}
        <View style={styles.inputContainer}>
          <Text style={styles.inputLabel}>{t('login_username_label')}</Text>
          <View style={styles.inputWrapper}>
            <Feather name="user" size={18} color="#94a3b8" style={styles.inputIcon} />
            <TextInput
              style={styles.textInput}
              value={username}
              onChangeText={setUsername}
              placeholder="alex_dev"
              placeholderTextColor="#64748b"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={24}
            />
          </View>
        </View>

        {/* Input 2: Password */}
        <View style={[styles.inputContainer, { marginTop: 14 }]}>
          <Text style={styles.inputLabel}>{t('login_password_label')}</Text>
          <View style={styles.inputWrapper}>
            <Feather name="lock" size={18} color="#94a3b8" style={styles.inputIcon} />
            <TextInput
              style={styles.textInput}
              value={password}
              onChangeText={setPassword}
              placeholder="••••••••"
              placeholderTextColor="#64748b"
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TouchableOpacity
              onPress={() => setShowPassword(!showPassword)}
              style={styles.eyeBtn}
              activeOpacity={0.7}
            >
              <Feather name={showPassword ? 'eye-off' : 'eye'} size={18} color="#94a3b8" />
            </TouchableOpacity>
          </View>
        </View>

        {/* Action Button: Auto Login / Register */}
        <TouchableOpacity
          style={[styles.submitBtn, isLoading && styles.btnDisabled]}
          onPress={handleLoginOrRegister}
          disabled={isLoading}
          activeOpacity={0.85}
        >
          {isLoading ? (
            <ActivityIndicator size="small" color="#ffffff" />
          ) : (
            <View style={styles.btnContent}>
              <Text style={styles.submitBtnText}>{t('login_submit_btn')}</Text>
              <Feather name="arrow-right" size={18} color="#ffffff" />
            </View>
          )}
        </TouchableOpacity>

        {/* Smart Hint Box */}
        <View style={styles.infoBox}>
          <Ionicons name="sparkles-outline" size={18} color="#38bdf8" />
          <Text style={styles.infoBoxText}>{t('login_autocreate_hint')}</Text>
        </View>
      </View>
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
    letterSpacing: 0.5,
  },
  settingsBox: {
    backgroundColor: '#0d1527',
    borderRadius: 18,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1.5,
    borderColor: 'rgba(56, 189, 248, 0.25)',
  },
  settingsLabel: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
  },
  settingsInput: {
    backgroundColor: '#060b14',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: '#ffffff',
    fontSize: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  testBtn: {
    marginTop: 14,
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#38bdf8',
  },
  testBtnText: {
    color: '#38bdf8',
    fontSize: 13,
    fontWeight: '800',
  },
  brandContainer: {
    alignItems: 'center',
    marginVertical: 20,
  },
  logoCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: 'rgba(99, 102, 241, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#6366f1',
    marginBottom: 14,
    shadowColor: '#6366f1',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 8,
  },
  title: {
    fontSize: 30,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 2.5,
    textShadowColor: 'rgba(99, 102, 241, 0.4)',
    textShadowOffset: { width: 0, height: 4 },
    textShadowRadius: 12,
  },
  subtitle: {
    fontSize: 13,
    color: '#94a3b8',
    marginTop: 6,
    textAlign: 'center',
    lineHeight: 18,
    fontWeight: '500',
    paddingHorizontal: 16,
  },
  card: {
    backgroundColor: '#0d1527',
    borderRadius: 24,
    padding: 24,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 8,
  },
  cardTitle: {
    fontSize: 22,
    fontWeight: '900',
    color: '#ffffff',
    marginBottom: 6,
    letterSpacing: 0.5,
    textAlign: 'center',
  },
  cardSubtitle: {
    fontSize: 13,
    color: '#94a3b8',
    lineHeight: 18,
    textAlign: 'center',
    marginBottom: 20,
  },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    paddingVertical: 15,
    width: '100%',
    gap: 12,
    shadowColor: '#ffffff',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 6,
  },
  googleIconBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleBtnText: {
    color: '#0f172a',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 18,
    width: '100%',
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  dividerText: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '900',
    paddingHorizontal: 14,
    letterSpacing: 1.5,
  },
  inputContainer: {
    width: '100%',
  },
  inputLabel: {
    color: '#cbd5e1',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 6,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#060b14',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 12,
  },
  inputIcon: {
    marginRight: 10,
  },
  textInput: {
    flex: 1,
    paddingVertical: 14,
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
  eyeBtn: {
    padding: 8,
  },
  submitBtn: {
    marginTop: 20,
    backgroundColor: '#6366f1',
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    shadowColor: '#6366f1',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 6,
  },
  btnContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  submitBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(56, 189, 248, 0.08)',
    borderRadius: 14,
    padding: 14,
    marginTop: 18,
    gap: 10,
    borderWidth: 1.5,
    borderColor: 'rgba(56, 189, 248, 0.25)',
  },
  infoBoxText: {
    color: '#94a3b8',
    fontSize: 11,
    flex: 1,
    lineHeight: 16,
    fontWeight: '500',
  },
  btnDisabled: {
    opacity: 0.6,
  },
});
