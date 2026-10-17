import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { FontAwesome5, Ionicons, AntDesign, MaterialIcons } from '@expo/vector-icons';
import { UserProfile } from '../types';
import { Avatar } from '../components/Avatar';
import { AVATAR_COLORS } from '../constants';
import { authService } from '../services/auth';

interface ProfileScreenProps {
  user: UserProfile;
  serverHost: string;
  serverPort: string;
  onProfileUpdated: (updated: UserProfile) => void;
  onLogout: () => void;
}

const COURSES = ['1 курс', '2 курс', '3 курс', '4 курс', 'Магистратура', 'Выпускник'];

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  user,
  serverHost,
  serverPort,
  onProfileUpdated,
  onLogout,
}) => {
  const [username, setUsername] = useState(user.username || '');
  const [university, setUniversity] = useState(user.university || '');
  const [faculty, setFaculty] = useState(user.faculty || '');
  const [course, setCourse] = useState(user.course || '1 курс');
  const [bio, setBio] = useState(user.bio || '');
  const [avatarColor, setAvatarColor] = useState(user.avatar_color || AVATAR_COLORS[6]);
  const [isSaving, setIsSaving] = useState(false);

  // Validate username: only Latin letters, numbers, and underscore _
  const validateUsernameLocally = (val: string): { isValid: boolean; message: string } => {
    if (!val || val.trim().length === 0) {
      return { isValid: false, message: 'Username не может быть пустым' };
    }
    if (val.length < 3 || val.length > 24) {
      return { isValid: false, message: 'Длина от 3 до 24 символов' };
    }
    const regex = /^[a-zA-Z0-9_]+$/;
    if (!regex.test(val)) {
      return {
        isValid: false,
        message: 'Только латинские буквы (a-z), цифры (0-9) и символ подчеркивания (_)',
      };
    }
    return { isValid: true, message: 'Username корректен' };
  };

  const usernameStatus = validateUsernameLocally(username);

  const handleSave = async () => {
    if (!usernameStatus.isValid) {
      Alert.alert('Некорректный username', usernameStatus.message);
      return;
    }

    setIsSaving(true);
    try {
      const updated = await authService.updateProfile(serverHost, serverPort, {
        user_id: user.id,
        username: username.trim(),
        university: university.trim(),
        faculty: faculty.trim(),
        course: course.trim(),
        bio: bio.trim(),
        avatar_color: avatarColor,
      });
      onProfileUpdated(updated);
      Alert.alert('✅ Успешно', 'Данные вашего профиля сохранены!');
    } catch (err: any) {
      Alert.alert('Ошибка сохранения', err.message || 'Не удалось обновить профиль');
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmLogout = () => {
    Alert.alert('Выход из профиля', 'Вы уверены, что хотите выйти из аккаунта?', [
      { text: 'Отмена', style: 'cancel' },
      {
        text: 'Выйти',
        style: 'destructive',
        onPress: () => {
          authService.clearUserSession();
          onLogout();
        },
      },
    ]);
  };

  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>ПРОФИЛЬ СТУДЕНТА</Text>
        <Text style={styles.subtitle}>Персональные данные и настройки аккаунта</Text>
      </View>

      {/* Avatar & Account Banner */}
      <View style={styles.avatarSection}>
        <Avatar name={username || 'U'} color={avatarColor} size={84} />
        <View style={styles.emailBadge}>
          <AntDesign name="google" size={14} color="#ea4335" />
          <Text style={styles.emailText}>{user.email}</Text>
        </View>
        <Text style={styles.userIdText}>ID: {user.id.slice(0, 8)}...</Text>
      </View>

      {/* Choose Avatar Color */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>ЦВЕТ АВАТАРА</Text>
        <View style={styles.colorsRow}>
          {AVATAR_COLORS.map((col) => (
            <TouchableOpacity
              key={col}
              onPress={() => setAvatarColor(col)}
              style={[
                styles.colorDot,
                { backgroundColor: col },
                avatarColor === col && styles.colorDotSelected,
              ]}
            />
          ))}
        </View>
      </View>

      {/* Student Profile Info Form */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>ДАННЫЕ ПРОФИЛЯ</Text>

        {/* Username */}
        <View style={styles.fieldGroup}>
          <View style={styles.fieldHeaderRow}>
            <Text style={styles.fieldLabel}>Уникальный Username</Text>
            <Text
              style={[
                styles.validationText,
                { color: usernameStatus.isValid ? '#10b981' : '#f87171' },
              ]}
            >
              {usernameStatus.isValid ? '✓ Допустимо' : '⚠ Ошибка'}
            </Text>
          </View>
          <View style={styles.inputWithIcon}>
            <Text style={styles.atSign}>@</Text>
            <TextInput
              style={styles.textInputWithPrefix}
              value={username}
              onChangeText={setUsername}
              placeholder="alex_99"
              placeholderTextColor="#64748b"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={24}
            />
          </View>
          <Text style={styles.fieldHint}>
            Только латинские буквы, цифры и символ подчеркивания (_). Без пробелов и точек.
          </Text>
        </View>

        {/* University */}
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Где учится (ВУЗ / University)</Text>
          <TextInput
            style={styles.textInput}
            value={university}
            onChangeText={setUniversity}
            placeholder="Например: ТУИТ, МГУ, НИУ ВШЭ, Inha..."
            placeholderTextColor="#64748b"
            maxLength={40}
          />
        </View>

        {/* Faculty */}
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>Факультет / Направление</Text>
          <TextInput
            style={styles.textInput}
            value={faculty}
            onChangeText={setFaculty}
            placeholder="Например: Компьютерная инженерия, Экономика..."
            placeholderTextColor="#64748b"
            maxLength={40}
          />
        </View>

        {/* Course */}
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>На каком курсе</Text>
          <View style={styles.courseChipsRow}>
            {COURSES.map((c) => (
              <TouchableOpacity
                key={c}
                style={[styles.courseChip, course === c && styles.courseChipActive]}
                onPress={() => setCourse(c)}
              >
                <Text
                  style={[styles.courseChipText, course === c && styles.courseChipTextActive]}
                >
                  {c}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Bio */}
        <View style={styles.fieldGroup}>
          <Text style={styles.fieldLabel}>О себе (Bio)</Text>
          <TextInput
            style={[styles.textInput, styles.bioInput]}
            value={bio}
            onChangeText={setBio}
            placeholder="Расскажите пару слов о себе однокурсникам..."
            placeholderTextColor="#64748b"
            multiline
            numberOfLines={3}
            maxLength={120}
          />
        </View>
      </View>

      {/* Save Button */}
      <TouchableOpacity
        style={[styles.saveBtn, isSaving && styles.btnDisabled]}
        onPress={handleSave}
        disabled={isSaving}
      >
        {isSaving ? (
          <ActivityIndicator color="#ffffff" />
        ) : (
          <>
            <Ionicons name="checkmark-circle-outline" size={20} color="#ffffff" />
            <Text style={styles.saveBtnText}>СОХРАНИТЬ ПРОФИЛЬ</Text>
          </>
        )}
      </TouchableOpacity>

      {/* Logout Button */}
      <TouchableOpacity style={styles.logoutBtn} onPress={handleConfirmLogout}>
        <Ionicons name="log-out-outline" size={18} color="#ef4444" />
        <Text style={styles.logoutBtnText}>Выйти из аккаунта</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    padding: 20,
    paddingTop: 54,
    paddingBottom: 40,
    backgroundColor: '#090d16',
  },
  header: {
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 1.5,
  },
  subtitle: {
    fontSize: 13,
    color: '#94a3b8',
    marginTop: 4,
  },
  avatarSection: {
    alignItems: 'center',
    marginBottom: 20,
  },
  emailBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#131b2e',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginTop: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  emailText: {
    color: '#cbd5e1',
    fontSize: 13,
    fontWeight: '600',
  },
  userIdText: {
    color: '#64748b',
    fontSize: 11,
    marginTop: 4,
  },
  card: {
    backgroundColor: '#131b2e',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#1e293b',
    marginBottom: 16,
  },
  sectionTitle: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
    marginBottom: 14,
  },
  colorsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  colorDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  colorDotSelected: {
    borderWidth: 3,
    borderColor: '#ffffff',
    transform: [{ scale: 1.15 }],
  },
  fieldGroup: {
    marginBottom: 16,
  },
  fieldHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  fieldLabel: {
    color: '#cbd5e1',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 6,
  },
  validationText: {
    fontSize: 11,
    fontWeight: '700',
  },
  inputWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#090d16',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 12,
  },
  atSign: {
    color: '#6366f1',
    fontSize: 18,
    fontWeight: '800',
    marginRight: 4,
  },
  textInputWithPrefix: {
    flex: 1,
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
    paddingVertical: 12,
  },
  textInput: {
    backgroundColor: '#090d16',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
    borderWidth: 1,
    borderColor: '#334155',
  },
  bioInput: {
    height: 70,
    textAlignVertical: 'top',
  },
  fieldHint: {
    color: '#64748b',
    fontSize: 11,
    marginTop: 4,
  },
  courseChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  courseChip: {
    backgroundColor: '#090d16',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
  },
  courseChipActive: {
    backgroundColor: '#6366f1',
    borderColor: '#818cf8',
  },
  courseChipText: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '700',
  },
  courseChipTextActive: {
    color: '#ffffff',
  },
  saveBtn: {
    backgroundColor: '#6366f1',
    borderRadius: 14,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: '#6366f1',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
    marginBottom: 12,
  },
  saveBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    gap: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    backgroundColor: 'rgba(239, 68, 68, 0.05)',
  },
  logoutBtnText: {
    color: '#ef4444',
    fontSize: 14,
    fontWeight: '700',
  },
  btnDisabled: {
    opacity: 0.6,
  },
});
