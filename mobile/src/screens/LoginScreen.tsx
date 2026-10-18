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
import { FontAwesome5, Ionicons, Feather } from '@expo/vector-icons';
import { authService } from '../services/auth';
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
          language === 'ru' ? '✅ Связь есть!' : '✅ Bog\'lanish muvaffaqiyatli!',
          language === 'ru'
            ? `Успешное подключение к серверу: ${getBaseUrl()}`
            : `Serverga muvaffaqiyatli ulandi: ${getBaseUrl()}`
        );
      } else {
        Alert.alert(
          language === 'ru' ? '⚠️ Ошибка сервера' : '⚠️ Server xatosi',
          language === 'ru'
            ? `Сервер вернул статус HTTP ${res.status}`
            : `Server HTTP ${res.status} status qaytardi`
        );
      }
    } catch (err: any) {
      Alert.alert(
        language === 'ru' ? '❌ Ошибка связи' : '❌ Ulanish xatosi',
        language === 'ru'
          ? `Не удалось связаться с ${getBaseUrl()}.\n${err.message}`
          : `Serverga ulanib bo'lmadi: ${getBaseUrl()}.\n${err.message}`
      );
    } finally {
      setTestingConnection(false);
    }
  };

  const handleLoginOrRegister = async () => {
    const cleanUsername = username.trim();
    if (!cleanUsername) {
      Alert.alert(
        language === 'ru' ? 'Введите имя пользователя' : 'Username kiriting',
        language === 'ru'
          ? 'Пожалуйста, укажите уникальный логин (3-24 символа).'
          : 'Iltimos, noyob username kiriting (3-24 belgi).'
      );
      return;
    }

    if (cleanUsername.length < 3 || cleanUsername.length > 24) {
      Alert.alert(
        language === 'ru' ? 'Неверная длина логина' : 'Username uzunligi xato',
        language === 'ru'
          ? 'Логин должен быть от 3 до 24 символов.'
          : 'Username 3 tadan 24 tagacha belgidan iborat bo\'lishi kerak.'
      );
      return;
    }

    if (!password || password.length < 4) {
      Alert.alert(
        language === 'ru' ? 'Короткий пароль' : 'Parol juda qisqa',
        language === 'ru'
          ? 'Пароль должен состоять минимум из 4 символов.'
          : 'Parol kamida 4 ta belgidan iborat bo\'lishi kerak.'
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
        language === 'ru' ? 'Ошибка входа' : 'Kirish xatosi',
        err.message || (language === 'ru' ? 'Не удалось войти в аккаунт' : 'Tizimga kirishda xatolik yuz berdi')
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
            {language === 'ru' ? 'Хост сервера (IP / Ngrok):' : 'Server Host (IP / Ngrok):'}
          </Text>
          <TextInput
            style={styles.settingsInput}
            value={serverHost}
            onChangeText={setServerHost}
            placeholder="192.168.0.x yoki ngrok.io"
            placeholderTextColor="#64748b"
            autoCapitalize="none"
          />

          <Text style={[styles.settingsLabel, { marginTop: 12 }]}>
            {language === 'ru' ? 'Порт сервера:' : 'Server Port:'}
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
              {testingConnection
                ? (language === 'ru' ? 'Проверка...' : 'Tekshirilmoqda...')
                : (language === 'ru' ? '📡 Проверить связь с сервером' : '📡 Server aloqasini tekshirish')}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* App Branding */}
      <View style={styles.brandContainer}>
        <View style={styles.logoCircle}>
          <FontAwesome5 name="user-secret" size={38} color="#6366f1" />
        </View>
        <Text style={styles.title}>PARTY GAME</Text>
        <Text style={styles.subtitle}>
          {language === 'ru'
            ? 'Онлайн-игры для компании студентов и друзей'
            : 'Talabalar va do\'stlar davrasi uchun onlayn partiya o\'yinlari'}
        </Text>
      </View>

      {/* Main Login / Register Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>
          {language === 'ru' ? 'Вход в аккаунт' : 'Tizimga kirish'}
        </Text>
        <Text style={styles.cardSubtitle}>
          {language === 'ru'
            ? 'Введите логин и пароль. Если аккаунта нет, он будет создан автоматически!'
            : 'Login va parolingizni kiriting. Agar akkaunt bo\'lmasa, u avtomatik yaratiladi!'}
        </Text>

        {/* Input 1: Username */}
        <View style={styles.inputContainer}>
          <Text style={styles.inputLabel}>
            {language === 'ru' ? 'Имя пользователя (Логин):' : 'Foydalanuvchi nomi (Username):'}
          </Text>
          <View style={styles.inputWrapper}>
            <Feather name="user" size={18} color="#94a3b8" style={styles.inputIcon} />
            <TextInput
              style={styles.textInput}
              value={username}
              onChangeText={setUsername}
              placeholder="ozodbek_dev"
              placeholderTextColor="#64748b"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={24}
            />
          </View>
        </View>

        {/* Input 2: Password */}
        <View style={[styles.inputContainer, { marginTop: 14 }]}>
          <Text style={styles.inputLabel}>
            {language === 'ru' ? 'Пароль:' : 'Parol:'}
          </Text>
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
              <Text style={styles.submitBtnText}>
                {language === 'ru' ? 'КИРИШ / РЕГИСТРАЦИЯ' : 'KIRISH / RO\'YXATDAN O\'TISH'}
              </Text>
              <Feather name="arrow-right" size={18} color="#ffffff" />
            </View>
          )}
        </TouchableOpacity>

        {/* Smart Hint Box */}
        <View style={styles.infoBox}>
          <Ionicons name="sparkles-outline" size={18} color="#38bdf8" />
          <Text style={styles.infoBoxText}>
            {language === 'ru'
              ? '💡 Авто-вход: если пользователь уже есть — вход по паролю. Если нет — аккаунт сразу зарегистрируется!'
              : '💡 Avto-kirish: Agar login mavjud bo\'lsa paroli tekshirilib kiradi. Agar yo\'q bo\'lsa avtomatik ro\'yxatdan o\'tadi!'}
          </Text>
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
    marginTop: 22,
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
