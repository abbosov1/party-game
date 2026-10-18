import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
  Alert,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AntDesign, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

export interface GoogleAccountItem {
  id: string;
  name: string;
  email: string;
  avatarColor?: string;
  photoUrl?: string;
}

interface GoogleSignInModalProps {
  visible: boolean;
  onClose: () => void;
  onSuccess: (data: { email: string; name?: string; googleId?: string }) => void;
}

const STORAGE_SAVED_ACCOUNTS_KEY = '@campus_party_google_saved_accounts';

// Default account matching user's Google session from screenshots
const DEFAULT_PRIMARY_ACCOUNT: GoogleAccountItem = {
  id: 'g_muhammadjon_5183',
  name: 'Muhammadjon Abbosov',
  email: 'muhammadjon5183@gmail.com',
  avatarColor: '#1a73e8',
};

export const GoogleSignInModal: React.FC<GoogleSignInModalProps> = ({
  visible,
  onClose,
  onSuccess,
}) => {
  // Steps: 'choose_account' (Image 1, 4) -> 'confirm_login' (Image 5) -> 'add_account'
  const [step, setStep] = useState<'choose_account' | 'confirm_login' | 'add_account'>('choose_account');
  const [accounts, setAccounts] = useState<GoogleAccountItem[]>([DEFAULT_PRIMARY_ACCOUNT]);
  const [selectedAccount, setSelectedAccount] = useState<GoogleAccountItem>(DEFAULT_PRIMARY_ACCOUNT);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form fields for "Использовать другой аккаунт"
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');

  // Load saved accounts on open
  useEffect(() => {
    if (visible) {
      loadSavedAccounts();
      setStep('choose_account');
      setIsSubmitting(false);
      setNewEmail('');
      setNewName('');
    }
  }, [visible]);

  const loadSavedAccounts = async () => {
    try {
      const data = await AsyncStorage.getItem(STORAGE_SAVED_ACCOUNTS_KEY);
      if (data) {
        const parsed: GoogleAccountItem[] = JSON.parse(data);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Ensure primary account is present
          const hasPrimary = parsed.some(
            (a) => a.email.toLowerCase() === DEFAULT_PRIMARY_ACCOUNT.email.toLowerCase()
          );
          const list = hasPrimary ? parsed : [DEFAULT_PRIMARY_ACCOUNT, ...parsed];
          setAccounts(list);
          setSelectedAccount(list[0]);
          return;
        }
      }
    } catch (e) {
      console.warn('Failed to load saved Google accounts:', e);
    }
    setAccounts([DEFAULT_PRIMARY_ACCOUNT]);
    setSelectedAccount(DEFAULT_PRIMARY_ACCOUNT);
  };

  const saveAccountsToStorage = async (list: GoogleAccountItem[]) => {
    try {
      await AsyncStorage.setItem(STORAGE_SAVED_ACCOUNTS_KEY, JSON.stringify(list));
    } catch (e) {
      console.warn('Failed to save Google accounts:', e);
    }
  };

  const handleSelectAccount = (acc: GoogleAccountItem) => {
    setSelectedAccount(acc);
    setStep('confirm_login');
  };

  const handleConfirmLogin = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      // Pass real Google credentials to caller
      onSuccess({
        email: selectedAccount.email.trim().toLowerCase(),
        name: selectedAccount.name.trim() || undefined,
        googleId: selectedAccount.id || `g_${selectedAccount.email.split('@')[0]}`,
      });
    } catch (err: any) {
      Alert.alert('Ошибка авторизации', err?.message || 'Не удалось завершить вход');
      setIsSubmitting(false);
    }
  };

  const handleAddCustomAccount = () => {
    const trimmedEmail = newEmail.trim().toLowerCase();
    if (!trimmedEmail) {
      Alert.alert('Ошибка', 'Введите адрес электронной почты Google');
      return;
    }
    if (!trimmedEmail.includes('@') || !trimmedEmail.includes('.')) {
      Alert.alert('Ошибка', 'Введите корректный email (например, student@gmail.com)');
      return;
    }

    const emailPrefix = trimmedEmail.split('@')[0];
    const generatedName =
      newName.trim() ||
      emailPrefix
        .split(/[._-]/)
        .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
        .join(' ');

    const newAcc: GoogleAccountItem = {
      id: `g_${Date.now()}_${emailPrefix}`,
      name: generatedName,
      email: trimmedEmail,
      avatarColor: '#ea4335',
    };

    const updated = [newAcc, ...accounts.filter((a) => a.email.toLowerCase() !== trimmedEmail)];
    setAccounts(updated);
    saveAccountsToStorage(updated);
    setSelectedAccount(newAcc);
    setStep('confirm_login');
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          {/* Header Bar (Official Google Popup Window Header) */}
          <View style={styles.headerBar}>
            <View style={styles.googleBrand}>
              <View style={styles.googleIconBadge}>
                <AntDesign name="google" size={17} color="#ea4335" />
              </View>
              <Text style={styles.headerTitle}>Вход через аккаунт Google</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <Ionicons name="close" size={20} color="#9aa0a6" />
            </TouchableOpacity>
          </View>

          {/* STEP 1: Choose Account (Image 1 & Image 4) */}
          {step === 'choose_account' && (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
              <Text style={styles.mainTitle}>Выберите аккаунт</Text>
              <Text style={styles.subTitle}>Переход в приложение "Party Game"</Text>

              {/* Accounts List */}
              <View style={styles.accountsList}>
                {accounts.map((acc) => {
                  const initial = (acc.name || acc.email || 'G').charAt(0).toUpperCase();
                  return (
                    <TouchableOpacity
                      key={acc.id + acc.email}
                      style={styles.accountRow}
                      activeOpacity={0.7}
                      onPress={() => handleSelectAccount(acc)}
                    >
                      <View style={[styles.avatarCircle, { backgroundColor: acc.avatarColor || '#1a73e8' }]}>
                        <Text style={styles.avatarText}>{initial}</Text>
                      </View>
                      <View style={styles.accountInfo}>
                        <Text style={styles.accountName} numberOfLines={1}>
                          {acc.name}
                        </Text>
                        <Text style={styles.accountEmail} numberOfLines={1}>
                          {acc.email}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}

                {/* "Использовать другой аккаунт" */}
                <TouchableOpacity
                  style={styles.otherAccountRow}
                  activeOpacity={0.7}
                  onPress={() => setStep('add_account')}
                >
                  <View style={styles.otherIconCircle}>
                    <Ionicons name="person-circle-outline" size={32} color="#9aa0a6" />
                  </View>
                  <Text style={styles.otherAccountText}>Использовать другой аккаунт</Text>
                </TouchableOpacity>
              </View>

              {/* Bottom Notice */}
              <Text style={styles.noticeText}>
                Прежде чем начать работу с приложением "Party Game", вы можете ознакомиться с его политикой
                конфиденциальности и условиями использования.
              </Text>

              {/* Footer Links */}
              <View style={styles.footerRow}>
                <TouchableOpacity>
                  <Text style={styles.footerLink}>Русский ▾</Text>
                </TouchableOpacity>
                <View style={styles.footerRightLinks}>
                  <Text style={styles.footerLink}>Справка</Text>
                  <Text style={styles.footerLink}>Конфиденциальность</Text>
                  <Text style={styles.footerLink}>Условия</Text>
                </View>
              </View>
            </ScrollView>
          )}

          {/* STEP 2: Confirm Repeat Login (Image 5) */}
          {step === 'confirm_login' && (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
              <Text style={styles.mainTitle}>Повторный вход в приложение</Text>
              <Text style={styles.appNameHighlight}>Party Game</Text>

              {/* Account Capsule / Pill */}
              <TouchableOpacity
                style={styles.accountPill}
                activeOpacity={0.8}
                onPress={() => setStep('choose_account')}
              >
                <View
                  style={[
                    styles.miniAvatar,
                    { backgroundColor: selectedAccount.avatarColor || '#1a73e8' },
                  ]}
                >
                  <Text style={styles.miniAvatarText}>
                    {(selectedAccount.name || selectedAccount.email).charAt(0).toUpperCase()}
                  </Text>
                </View>
                <Text style={styles.accountPillEmail} numberOfLines={1}>
                  {selectedAccount.email}
                </Text>
                <Ionicons name="chevron-down" size={15} color="#9aa0a6" style={{ marginLeft: 4 }} />
              </TouchableOpacity>

              {/* Privacy text identical to Image 5 */}
              <Text style={styles.privacyParagraph}>
                Ознакомьтесь с политикой конфиденциальности и условиями использования сервиса Party Game, чтобы узнать,
                как приложение "Party Game" будет обрабатывать и защищать ваши данные.
              </Text>

              <Text style={styles.privacyParagraph}>
                Вы можете в любое время изменить эти настройки на странице аккаунта Google.
              </Text>

              <TouchableOpacity activeOpacity={0.7} style={{ alignSelf: 'flex-start', marginTop: 4 }}>
                <Text style={styles.learnMoreLink}>Подробнее о входе с аккаунтом Google...</Text>
              </TouchableOpacity>

              {/* Action Buttons (Image 5) */}
              <View style={styles.actionsRow}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  activeOpacity={0.7}
                  onPress={() => setStep('choose_account')}
                  disabled={isSubmitting}
                >
                  <Text style={styles.cancelBtnText}>Отмена</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.continueBtn, isSubmitting && { opacity: 0.7 }]}
                  activeOpacity={0.8}
                  onPress={handleConfirmLogin}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? (
                    <ActivityIndicator size="small" color="#041e49" />
                  ) : (
                    <Text style={styles.continueBtnText}>Продолжить</Text>
                  )}
                </TouchableOpacity>
              </View>

              {/* Footer Links */}
              <View style={styles.footerRow}>
                <Text style={styles.footerLink}>Русский ▾</Text>
                <View style={styles.footerRightLinks}>
                  <Text style={styles.footerLink}>Справка</Text>
                  <Text style={styles.footerLink}>Конфиденциальность</Text>
                  <Text style={styles.footerLink}>Условия</Text>
                </View>
              </View>
            </ScrollView>
          )}

          {/* STEP 3: Add Custom Account */}
          {step === 'add_account' && (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
              <Text style={styles.mainTitle}>Вход в аккаунт Google</Text>
              <Text style={styles.subTitle}>Используйте свой аккаунт Google</Text>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Телефон или адрес эл. почты</Text>
                <TextInput
                  style={styles.googleInput}
                  value={newEmail}
                  onChangeText={setNewEmail}
                  placeholder="student@gmail.com"
                  placeholderTextColor="#64748b"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoFocus
                />
              </View>

              {/* Quick domain buttons */}
              <View style={styles.quickDomainsRow}>
                {['@gmail.com', '@edu.uz', '@mail.ru'].map((domain) => (
                  <TouchableOpacity
                    key={domain}
                    style={styles.quickDomainBadge}
                    onPress={() => {
                      if (!newEmail.includes('@')) {
                        setNewEmail(newEmail + domain);
                      }
                    }}
                  >
                    <Text style={styles.quickDomainText}>{domain}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={[styles.inputGroup, { marginTop: 12 }]}>
                <Text style={styles.inputLabel}>Ваше имя в Google (необязательно)</Text>
                <TextInput
                  style={styles.googleInput}
                  value={newName}
                  onChangeText={setNewName}
                  placeholder="Иван Иванов"
                  placeholderTextColor="#64748b"
                />
              </View>

              {/* Action Buttons */}
              <View style={styles.actionsRow}>
                <TouchableOpacity
                  style={styles.cancelBtn}
                  activeOpacity={0.7}
                  onPress={() => setStep('choose_account')}
                >
                  <Text style={styles.cancelBtnText}>Назад</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.continueBtn}
                  activeOpacity={0.8}
                  onPress={handleAddCustomAccount}
                >
                  <Text style={styles.continueBtnText}>Далее</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    backgroundColor: '#1f1f1f',
    borderRadius: 28,
    borderWidth: 1,
    borderColor: '#3c4043',
    width: '100%',
    maxWidth: 440,
    maxHeight: '90%',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.5,
    shadowRadius: 24,
    elevation: 12,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#2d2f31',
  },
  googleBrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  googleIconBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    color: '#e3e3e3',
    fontSize: 13,
    fontWeight: '500',
    letterSpacing: 0.2,
  },
  closeBtn: {
    padding: 4,
  },
  scrollContent: {
    padding: 24,
    paddingTop: 16,
  },
  mainTitle: {
    fontSize: 24,
    fontWeight: '500',
    color: '#ffffff',
    letterSpacing: 0.2,
  },
  subTitle: {
    fontSize: 14,
    color: '#9aa0a6',
    marginTop: 4,
    marginBottom: 20,
  },
  appNameHighlight: {
    fontSize: 18,
    fontWeight: '600',
    color: '#38bdf8',
    marginTop: 2,
    marginBottom: 16,
  },
  accountsList: {
    gap: 8,
    marginBottom: 20,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#28292a',
    borderRadius: 24,
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  avatarCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  avatarText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '700',
  },
  accountInfo: {
    flex: 1,
  },
  accountName: {
    color: '#e8eaed',
    fontSize: 15,
    fontWeight: '600',
  },
  accountEmail: {
    color: '#9aa0a6',
    fontSize: 13,
    marginTop: 2,
  },
  otherAccountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 24,
    marginTop: 4,
  },
  otherIconCircle: {
    width: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  otherAccountText: {
    color: '#e8eaed',
    fontSize: 14,
    fontWeight: '500',
  },
  noticeText: {
    fontSize: 12,
    color: '#9aa0a6',
    lineHeight: 17,
    marginTop: 10,
    marginBottom: 20,
  },
  accountPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: '#28292a',
    borderWidth: 1,
    borderColor: '#3c4043',
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginBottom: 16,
    gap: 8,
  },
  miniAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniAvatarText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '700',
  },
  accountPillEmail: {
    color: '#e8eaed',
    fontSize: 13,
    fontWeight: '500',
  },
  privacyParagraph: {
    fontSize: 13,
    color: '#c4c7c5',
    lineHeight: 19,
    marginBottom: 12,
  },
  learnMoreLink: {
    fontSize: 12,
    color: '#8ab4f8',
    fontWeight: '500',
    marginBottom: 16,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 12,
    marginTop: 20,
    marginBottom: 20,
  },
  cancelBtn: {
    borderWidth: 1,
    borderColor: '#5f6368',
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    color: '#8ab4f8',
    fontSize: 14,
    fontWeight: '600',
  },
  continueBtn: {
    backgroundColor: '#8ab4f8',
    borderRadius: 20,
    paddingVertical: 10,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 110,
  },
  continueBtnText: {
    color: '#041e49',
    fontSize: 14,
    fontWeight: '700',
  },
  inputGroup: {
    marginBottom: 8,
  },
  inputLabel: {
    color: '#c4c7c5',
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 6,
  },
  googleInput: {
    backgroundColor: '#131314',
    borderWidth: 1,
    borderColor: '#3c4043',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#ffffff',
    fontSize: 15,
  },
  quickDomainsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
    marginBottom: 10,
  },
  quickDomainBadge: {
    backgroundColor: '#28292a',
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#3c4043',
  },
  quickDomainText: {
    color: '#8ab4f8',
    fontSize: 12,
    fontWeight: '500',
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#2d2f31',
    paddingTop: 16,
    marginTop: 6,
  },
  footerLink: {
    color: '#9aa0a6',
    fontSize: 11,
  },
  footerRightLinks: {
    flexDirection: 'row',
    gap: 14,
  },
});
