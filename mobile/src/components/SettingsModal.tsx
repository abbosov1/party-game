import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Modal,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLanguage } from '../i18n/LanguageContext';

interface SettingsModalProps {
  visible: boolean;
  onClose: () => void;
  onLogout: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  visible,
  onClose,
  onLogout,
}) => {
  const { language, setLanguage, t } = useLanguage();

  const handleConfirmLogout = () => {
    Alert.alert(
      t('settings_logout_confirm_title'),
      t('settings_logout_confirm_msg'),
      [
        { text: t('cancel'), style: 'cancel' },
        {
          text: t('settings_logout_btn'),
          style: 'destructive',
          onPress: () => {
            onClose();
            onLogout();
          },
        },
      ]
    );
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={true}
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          <LinearGradient
            colors={['#131c31', '#0d1322']}
            style={styles.cardGradient}
          >
            {/* Header */}
            <View style={styles.header}>
              <View style={styles.titleRow}>
                <View style={styles.iconCircle}>
                  <Ionicons name="settings-sharp" size={18} color="#6366f1" />
                </View>
                <View>
                  <Text style={styles.title}>{t('settings_title')}</Text>
                  <Text style={styles.subtitle}>{t('settings_subtitle')}</Text>
                </View>
              </View>
              <TouchableOpacity style={styles.closeBtn} onPress={onClose} activeOpacity={0.7}>
                <Ionicons name="close" size={20} color="#94a3b8" />
              </TouchableOpacity>
            </View>

            {/* Language Selector Section */}
            <View style={styles.section}>
              <Text style={styles.sectionHeader}>{t('settings_language')}</Text>
              <Text style={styles.sectionHint}>{t('settings_language_desc')}</Text>

              <View style={styles.languageOptions}>
                {/* Russian Option */}
                <TouchableOpacity
                  style={[
                    styles.langOption,
                    language === 'ru' && styles.langOptionActive,
                  ]}
                  onPress={() => setLanguage('ru')}
                  activeOpacity={0.8}
                >
                  <View style={styles.langLeft}>
                    <Text style={styles.langFlag}>🇷🇺</Text>
                    <View>
                      <Text style={[styles.langText, language === 'ru' && styles.langTextActive]}>
                        Русский
                      </Text>
                      <Text style={styles.langSub}>Russian</Text>
                    </View>
                  </View>
                  {language === 'ru' && (
                    <View style={styles.checkBadge}>
                      <Ionicons name="checkmark" size={16} color="#ffffff" />
                    </View>
                  )}
                </TouchableOpacity>

                {/* English Option */}
                <TouchableOpacity
                  style={[
                    styles.langOption,
                    language === 'en' && styles.langOptionActive,
                  ]}
                  onPress={() => setLanguage('en')}
                  activeOpacity={0.8}
                >
                  <View style={styles.langLeft}>
                    <Text style={styles.langFlag}>🇺🇸</Text>
                    <View>
                      <Text style={[styles.langText, language === 'en' && styles.langTextActive]}>
                        English
                      </Text>
                      <Text style={styles.langSub}>English</Text>
                    </View>
                  </View>
                  {language === 'en' && (
                    <View style={styles.checkBadge}>
                      <Ionicons name="checkmark" size={16} color="#ffffff" />
                    </View>
                  )}
                </TouchableOpacity>
              </View>
            </View>

            {/* Divider */}
            <View style={styles.divider} />

            {/* Log Out Button */}
            <View style={styles.section}>
              <TouchableOpacity
                style={styles.logoutBtn}
                onPress={handleConfirmLogout}
                activeOpacity={0.8}
              >
                <Ionicons name="log-out-outline" size={18} color="#ef4444" />
                <Text style={styles.logoutBtnText}>{t('settings_logout')}</Text>
              </TouchableOpacity>
            </View>
          </LinearGradient>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(3, 7, 18, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(99, 102, 241, 0.25)',
    shadowColor: '#6366f1',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 20,
    elevation: 10,
  },
  cardGradient: {
    padding: 22,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(99, 102, 241, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.3)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1.2,
  },
  subtitle: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: {
    marginBottom: 8,
  },
  sectionHeader: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.2,
    marginBottom: 4,
  },
  sectionHint: {
    color: '#64748b',
    fontSize: 12,
    marginBottom: 14,
  },
  languageOptions: {
    gap: 10,
  },
  langOption: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  langOptionActive: {
    backgroundColor: 'rgba(99, 102, 241, 0.14)',
    borderColor: '#6366f1',
    shadowColor: '#6366f1',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  langLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  langFlag: {
    fontSize: 24,
  },
  langText: {
    color: '#94a3b8',
    fontSize: 15,
    fontWeight: '700',
  },
  langTextActive: {
    color: '#ffffff',
    fontWeight: '900',
  },
  langSub: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  checkBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#6366f1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    marginVertical: 18,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderRadius: 14,
    paddingVertical: 13,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  logoutBtnText: {
    color: '#ef4444',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
});
