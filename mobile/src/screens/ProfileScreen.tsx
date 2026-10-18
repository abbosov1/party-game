import React, { useState, useEffect } from 'react';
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
import { FontAwesome5, Ionicons, AntDesign, Feather } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Clipboard from 'expo-clipboard';
import { UserProfile, GameHistoryItem } from '../types';
import { Avatar } from '../components/Avatar';
import { AVATAR_COLORS } from '../constants';
import { authService } from '../services/auth';
import { useLanguage } from '../i18n/LanguageContext';
import { formatCourse } from '../i18n/formatters';

interface ProfileScreenProps {
  user: UserProfile;
  serverHost: string;
  serverPort: string;
  onProfileUpdated: (updated: UserProfile) => void;
}

const COURSE_KEYS = [
  { key: '1 курс', labelKey: 'courses_1' },
  { key: '2 курс', labelKey: 'courses_2' },
  { key: '3 курс', labelKey: 'courses_3' },
  { key: '4 курс', labelKey: 'courses_4' },
  { key: 'Магистратура', labelKey: 'courses_master' },
  { key: 'Выпускник', labelKey: 'courses_grad' },
] as const;

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  user,
  serverHost,
  serverPort,
  onProfileUpdated,
}) => {
  const { language, t } = useLanguage();

  // Edit Mode state
  const [isEditing, setIsEditing] = useState(false);

  // Match History state
  const [historyList, setHistoryList] = useState<GameHistoryItem[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyFilter, setHistoryFilter] = useState<'all' | 'won' | 'lost'>('all');
  const [statsSummary, setStatsSummary] = useState<any>(null);

  // Form values
  const defaultCourse = user.course || formatCourse('1 курс', language);
  const [username, setUsername] = useState(user.username || '');
  const [university, setUniversity] = useState(user.university || '');
  const [faculty, setFaculty] = useState(user.faculty || '');
  const [course, setCourse] = useState(defaultCourse);
  const [bio, setBio] = useState(user.bio || '');
  const [avatarColor, setAvatarColor] = useState(user.avatar_color || AVATAR_COLORS[6]);

  // Baseline initial values to compare changes against
  const [initialData, setInitialData] = useState({
    username: user.username || '',
    university: user.university || '',
    faculty: user.faculty || '',
    course: defaultCourse,
    bio: user.bio || '',
    avatarColor: user.avatar_color || AVATAR_COLORS[6],
  });

  const [isSaving, setIsSaving] = useState(false);
  const [copiedUsername, setCopiedUsername] = useState(false);

  const loadHistory = async () => {
    setIsLoadingHistory(true);
    try {
      const res = await authService.getGameHistory(serverHost, serverPort, user.id, 30);
      setHistoryList(res.history);
      const statsRes = await authService.getGameStats(serverHost, serverPort, user.id);
      setStatsSummary(statsRes);
    } catch (e) {
      console.warn('Error loading history:', e);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, [user.id, serverHost, serverPort]);

  // Keep in sync if parent user updates
  useEffect(() => {
    const curCourse = user.course || formatCourse('1 курс', language);
    const updated = {
      username: user.username || '',
      university: user.university || '',
      faculty: user.faculty || '',
      course: curCourse,
      bio: user.bio || '',
      avatarColor: user.avatar_color || AVATAR_COLORS[6],
    };
    setInitialData(updated);
    if (!isEditing) {
      setUsername(updated.username);
      setUniversity(updated.university);
      setFaculty(updated.faculty);
      setCourse(updated.course);
      setBio(updated.bio);
      setAvatarColor(updated.avatarColor);
    }
  }, [user, language]);

  // Check if anything has been modified by the user
  const hasChanges =
    username.trim() !== initialData.username.trim() ||
    university.trim() !== initialData.university.trim() ||
    faculty.trim() !== initialData.faculty.trim() ||
    formatCourse(course, 'ru') !== formatCourse(initialData.course, 'ru') ||
    bio.trim() !== initialData.bio.trim() ||
    avatarColor !== initialData.avatarColor;

  // Validate username: only Latin letters, numbers, and underscore _
  const validateUsernameLocally = (val: string): { isValid: boolean; message: string } => {
    if (!val || val.trim().length === 0) {
      return { isValid: false, message: t('err_username_empty') };
    }
    if (val.length < 3 || val.length > 24) {
      return { isValid: false, message: t('err_username_len') };
    }
    const regex = /^[a-zA-Z0-9_]+$/;
    if (!regex.test(val)) {
      return {
        isValid: false,
        message: t('err_username_chars'),
      };
    }
    return { isValid: true, message: t('username_valid_msg') };
  };

  const usernameStatus = validateUsernameLocally(username);

  const formatMatchTime = (ts: number): string => {
    if (!ts) return '';
    const d = new Date(ts * 1000);
    const now = new Date();
    const isToday = d.toDateString() === now.toDateString();
    const hours = String(d.getHours()).padStart(2, '0');
    const minutes = String(d.getMinutes()).padStart(2, '0');
    if (isToday) {
      return `${language === 'ru' ? 'Сегодня' : 'Bugun'}, ${hours}:${minutes}`;
    }
    const monthsRu = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
    const monthsUz = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyun', 'Iyul', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek'];
    const m = language === 'ru' ? monthsRu[d.getMonth()] : monthsUz[d.getMonth()];
    return `${d.getDate()} ${m}, ${hours}:${minutes}`;
  };

  const formatDuration = (sec: number): string => {
    if (!sec || sec < 60) return `${sec || 0}s`;
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}m ${s}s`;
  };

  const filteredHistory = historyList.filter((item) => {
    if (historyFilter === 'won') return item.won;
    if (historyFilter === 'lost') return !item.won;
    return true;
  });

  const handleCopyUsername = async () => {
    const textToCopy = `@${username || user.username}`;
    await Clipboard.setStringAsync(textToCopy);
    setCopiedUsername(true);
    setTimeout(() => {
      setCopiedUsername(false);
    }, 2000);
  };

  const handleStartEditing = () => {
    setIsEditing(true);
  };

  const handleCancelEditing = () => {
    setUsername(initialData.username);
    setUniversity(initialData.university);
    setFaculty(initialData.faculty);
    setCourse(initialData.course);
    setBio(initialData.bio);
    setAvatarColor(initialData.avatarColor);
    setIsEditing(false);
  };

  const handleSave = async () => {
    if (!hasChanges) {
      return;
    }

    if (!usernameStatus.isValid) {
      Alert.alert(t('error'), usernameStatus.message);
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

      const newInitials = {
        username: updated.username,
        university: updated.university || '',
        faculty: updated.faculty || '',
        course: updated.course || formatCourse('1 курс', language),
        bio: updated.bio || '',
        avatarColor: updated.avatar_color,
      };
      setInitialData(newInitials);
      onProfileUpdated(updated);
      setIsEditing(false);
      Alert.alert(`✅ ${t('profile_saved')}`, t('profile_saved_msg'));
    } catch (err: any) {
      Alert.alert(t('error'), err.message || (language === 'ru' ? 'Не удалось обновить профиль' : 'Failed to update profile'));
    } finally {
      setIsSaving(false);
    }
  };

  const gamesPlayed = user.games_played ?? 0;
  const gamesWon = user.games_won ?? 0;
  const rating = user.rating ?? 1000;
  const level = user.level ?? Math.max(1, Math.floor(gamesPlayed / 3) + 1);
  const winRate = gamesPlayed > 0 ? Math.round((gamesWon / gamesPlayed) * 100) : 0;
  const favoriteRoles = user.favorite_roles ?? [];

  return (
    <View style={styles.rootContainer}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        {/* Top Syndicate Badge & Header */}
        <View style={styles.header}>
          <View style={styles.syndicateTag}>
            <View style={styles.pulsingRedDot} />
            <Text style={styles.syndicateTagText}>{t('dossier_tag')}</Text>
          </View>
          <Text style={styles.title}>{t('profile_title')}</Text>
          <Text style={styles.subtitle}>{t('profile_subtitle')}</Text>
        </View>

        {/* Holographic Profile Hero Card */}
        <View style={styles.profileHeroCard}>
          <LinearGradient
            colors={['rgba(49, 46, 129, 0.45)', 'rgba(30, 27, 75, 0.65)', 'rgba(13, 21, 39, 0.98)']}
            style={styles.profileHeroGrad}
          >
            {/* Avatar in Glowing Gradient Ring */}
            <View style={styles.avatarGlowWrapper}>
              <LinearGradient
                colors={['#6366f1', '#a855f7', '#ec4899']}
                style={styles.avatarRingGrad}
              >
                <Avatar name={username || 'U'} color={avatarColor} size={76} />
              </LinearGradient>
              <View style={styles.onlineBadge} />
            </View>

            <View style={{ alignItems: 'center', marginTop: 12 }}>
              {/* Username + LVL + Copy Button Row */}
              <View style={styles.heroUsernameRow}>
                <Text style={styles.heroUsername}>@{username || user.username}</Text>
                <View style={styles.rankBadge}>
                  <Text style={styles.rankBadgeText}>LVL {level}</Text>
                </View>

                {/* Copy Button */}
                <TouchableOpacity
                  style={[styles.copyBtn, copiedUsername && styles.copyBtnSuccess]}
                  onPress={handleCopyUsername}
                  activeOpacity={0.7}
                >
                  <Ionicons
                    name={copiedUsername ? 'checkmark-circle' : 'copy-outline'}
                    size={14}
                    color={copiedUsername ? '#10b981' : '#38bdf8'}
                  />
                  <Text style={[styles.copyBtnText, copiedUsername && styles.copyBtnTextSuccess]}>
                    {copiedUsername ? t('copied') : t('copy_username')}
                  </Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.heroEduText} numberOfLines={1}>
                {[university, faculty, formatCourse(course, language)].filter(Boolean).join(' • ') ||
                  t('profile_default_network')}
              </Text>

              {/* Email Pill */}
              <View style={styles.emailBadge}>
                <AntDesign name="google" size={13} color="#ea4335" />
                <Text style={styles.emailText}>{user.email}</Text>
              </View>
            </View>

            {/* Quick Stats Grid: ИГР, ПОБЕД, РЕЙТИНГ */}
            <View style={styles.statsGrid}>
              <View style={styles.statBox}>
                <Text style={styles.statLabel}>{t('stat_games')}</Text>
                <Text style={styles.statValue}>{gamesPlayed}</Text>
              </View>

              <View style={styles.statBox}>
                <Text style={styles.statLabel}>{t('stat_wins')}</Text>
                <Text style={[styles.statValue, { color: '#34d399' }]}>{winRate}%</Text>
              </View>

              <View style={styles.statBox}>
                <Text style={styles.statLabel}>{t('stat_rating')}</Text>
                <Text style={[styles.statValue, { color: '#fbbf24' }]}>{rating}</Text>
              </View>
            </View>
          </LinearGradient>
        </View>

        {/* Role Masteries (Любимые роли Mafioso) */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.sectionTitle}>{t('favorite_roles')}</Text>
            <Text style={styles.masterySub}>{t('mastery_sub')}</Text>
          </View>

          {favoriteRoles.length > 0 ? (
            favoriteRoles.map((fr, idx) => {
              const winWord = language === 'en'
                ? (fr.wins === 1 ? t('wins_1') : t('wins_many'))
                : (fr.wins === 1 ? t('wins_1') : (fr.wins >= 2 && fr.wins <= 4 ? t('wins_2_4') : t('wins_many')));

              return (
                <View key={fr.role || idx} style={{ marginBottom: idx < favoriteRoles.length - 1 ? 12 : 0 }}>
                  <View style={styles.masteryRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={styles.roleEmoji}>{fr.emoji}</Text>
                      <Text style={styles.roleName}>{fr.role_name}</Text>
                    </View>
                    <Text style={[styles.roleWinText, { color: fr.color }]}>
                      {fr.wins} {winWord} ({fr.win_rate}%)
                    </Text>
                  </View>
                  <View style={styles.progressBarTrack}>
                    <View
                      style={[
                        styles.progressBarFill,
                        { width: `${Math.max(5, Math.min(100, fr.win_rate))}%`, backgroundColor: fr.color },
                      ]}
                    />
                  </View>
                </View>
              );
            })
          ) : (
            <View style={styles.emptyMasteryBox}>
              <FontAwesome5 name="medal" size={24} color="#64748b" style={{ marginBottom: 6 }} />
              <Text style={styles.emptyMasteryTitle}>{t('no_matches')}</Text>
              <Text style={styles.emptyMasteryDesc}>
                {t('play_first_games')}
              </Text>
            </View>
          )}
        </View>

        {/* Match History (История матчей) */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <FontAwesome5 name="history" size={16} color="#38bdf8" />
              <Text style={styles.sectionTitle}>
                {language === 'ru' ? 'История матчей' : 'O\'yinlar tarixi'}
              </Text>
            </View>
            <TouchableOpacity onPress={loadHistory} disabled={isLoadingHistory} style={styles.refreshBtn}>
              <Ionicons name="refresh" size={16} color={isLoadingHistory ? '#64748b' : '#38bdf8'} />
            </TouchableOpacity>
          </View>

          {/* Quick streak and form banner */}
          {statsSummary?.recent_form && statsSummary.recent_form.length > 0 && (
            <View style={styles.formRow}>
              <Text style={styles.formLabel}>
                {language === 'ru' ? 'Форма:' : 'Forma:'}
              </Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {statsSummary.recent_form.map((f: string, i: number) => (
                  <View
                    key={i}
                    style={[
                      styles.formDot,
                      { backgroundColor: f === 'W' ? '#059669' : '#dc2626' }
                    ]}
                  >
                    <Text style={styles.formDotText}>{f}</Text>
                  </View>
                ))}
              </View>
              {statsSummary?.current_streak?.count > 1 && (
                <View style={styles.streakBadge}>
                  <Text style={styles.streakText}>
                    🔥 {statsSummary.current_streak.count} {statsSummary.current_streak.type === 'win' ? (language === 'ru' ? 'побед подряд' : 'g\'alaba seriyasi') : (language === 'ru' ? 'поражения' : 'mag\'lubiyat')}
                  </Text>
                </View>
              )}
            </View>
          )}

          {/* Filter Tabs */}
          <View style={styles.filterTabsRow}>
            {(['all', 'won', 'lost'] as const).map(tabKey => (
              <TouchableOpacity
                key={tabKey}
                style={[styles.filterTab, historyFilter === tabKey && styles.filterTabActive]}
                onPress={() => setHistoryFilter(tabKey)}
              >
                <Text style={[styles.filterTabText, historyFilter === tabKey && styles.filterTabTextActive]}>
                  {tabKey === 'all'
                    ? (language === 'ru' ? 'Все' : 'Barchasi')
                    : tabKey === 'won'
                    ? (language === 'ru' ? 'Победы' : 'G\'alabalar')
                    : (language === 'ru' ? 'Поражения' : 'Mag\'lubiyatlar')}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* History Items List */}
          {isLoadingHistory ? (
            <View style={{ paddingVertical: 24, alignItems: 'center' }}>
              <ActivityIndicator size="small" color="#38bdf8" />
              <Text style={styles.loadingHistoryText}>
                {language === 'ru' ? 'Загрузка истории игр...' : 'O\'yinlar tarixi yuklanmoqda...'}
              </Text>
            </View>
          ) : filteredHistory.length > 0 ? (
            <View style={{ gap: 10 }}>
              {filteredHistory.map((item) => {
                const isWin = item.won;
                return (
                  <View key={item.id} style={[styles.matchCard, isWin ? styles.matchWonBorder : styles.matchLostBorder]}>
                    {/* Top row: Role, Emoji, and Outcome badge */}
                    <View style={styles.matchTopRow}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                        <Text style={styles.matchEmoji}>{item.emoji || '🎭'}</Text>
                        <View>
                          <Text style={styles.matchRoleName}>{item.role_name || item.role}</Text>
                          <Text style={styles.matchMetaText}>
                            {item.game_type === 'mafia' ? '🕵️ Mafia' : item.game_type.toUpperCase()} • #{item.room_code}
                          </Text>
                        </View>
                      </View>

                      <View style={[styles.outcomeBadge, isWin ? styles.outcomeBadgeWon : styles.outcomeBadgeLost]}>
                        <Text style={[styles.outcomeText, isWin ? styles.outcomeTextWon : styles.outcomeTextLost]}>
                          {isWin ? (language === 'ru' ? '+25 ПОБЕДА' : '+25 G\'ALABA') : (language === 'ru' ? '-15 ПОРАЖЕНИЕ' : '-15 MAG\'LUBIYAT')}
                        </Text>
                      </View>
                    </View>

                    {/* Bottom details row */}
                    <View style={styles.matchDetailsRow}>
                      <View style={styles.detailItem}>
                        <Ionicons name={item.survived ? 'shield-checkmark' : 'skull-outline'} size={13} color={item.survived ? '#34d399' : '#94a3b8'} />
                        <Text style={styles.detailText}>
                          {item.survived
                            ? (language === 'ru' ? 'Выжил' : 'Tirik qoldi')
                            : (language === 'ru' ? 'Выбыл' : 'Chiqib ketdi')}
                        </Text>
                      </View>

                      <View style={styles.detailItem}>
                        <Ionicons name="time-outline" size={13} color="#94a3b8" />
                        <Text style={styles.detailText}>{formatDuration(item.duration_seconds)}</Text>
                      </View>

                      <View style={styles.detailItem}>
                        <Ionicons name="people-outline" size={13} color="#94a3b8" />
                        <Text style={styles.detailText}>{item.total_players} {language === 'ru' ? 'игр.' : 'o\'yinchi'}</Text>
                      </View>

                      <Text style={styles.matchDateText}>{formatMatchTime(item.played_at)}</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : (
            <View style={styles.emptyMasteryBox}>
              <FontAwesome5 name="ghost" size={24} color="#64748b" style={{ marginBottom: 6 }} />
              <Text style={styles.emptyMasteryTitle}>
                {language === 'ru' ? 'Нет сыгранных матчей' : 'Hozircha o\'yinlar yo\'q'}
              </Text>
              <Text style={styles.emptyMasteryDesc}>
                {language === 'ru'
                  ? 'Сыграйте свой первый матч в Мафию, чтобы открыть историю достижений!'
                  : 'Do\'stlaringiz bilan birinchi o\'yiningizni o\'ynang va tarixingizni yarating!'}
              </Text>
            </View>
          )}
        </View>

        {/* Choose Avatar Color */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.sectionTitle}>{t('avatar_color')}</Text>
            {!isEditing && (
              <Text style={styles.readOnlyBadge}>{t('read_only')}</Text>
            )}
          </View>
          <View style={styles.colorsRow}>
            {AVATAR_COLORS.map((col) => (
              <TouchableOpacity
                key={col}
                onPress={() => isEditing && setAvatarColor(col)}
                disabled={!isEditing}
                style={[
                  styles.colorDot,
                  { backgroundColor: col },
                  avatarColor === col && styles.colorDotSelected,
                  !isEditing && avatarColor !== col && { opacity: 0.4 },
                ]}
              />
            ))}
          </View>
        </View>

        {/* Profile Editing Form */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <Text style={styles.sectionTitle}>{t('profile_data')}</Text>
            {isEditing ? (
              <View style={styles.editingModeBadge}>
                <Feather name="edit-2" size={12} color="#38bdf8" />
                <Text style={styles.editingModeBadgeText}>{t('edit_mode')}</Text>
              </View>
            ) : (
              <View style={styles.viewModeBadge}>
                <Ionicons name="lock-closed" size={12} color="#64748b" />
                <Text style={styles.viewModeBadgeText}>{t('view_mode')}</Text>
              </View>
            )}
          </View>

          {/* Username */}
          <View style={styles.fieldGroup}>
            <View style={styles.fieldHeaderRow}>
              <Text style={styles.fieldLabel}>{t('unique_username')}</Text>
              {isEditing && (
                <Text
                  style={[
                    styles.validationText,
                    { color: usernameStatus.isValid ? '#10b981' : '#f87171' },
                  ]}
                >
                  {usernameStatus.isValid ? t('valid') : t('invalid')}
                </Text>
              )}
            </View>
            <View style={[styles.inputWithIcon, !isEditing && styles.inputReadOnly]}>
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
                editable={isEditing}
              />
            </View>
            {isEditing && (
              <Text style={styles.fieldHint}>
                {t('username_hint')}
              </Text>
            )}
          </View>

          {/* University */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>{t('university_label')}</Text>
            <TextInput
              style={[styles.textInput, !isEditing && styles.inputReadOnly]}
              value={university}
              onChangeText={setUniversity}
              placeholder={t('university_placeholder')}
              placeholderTextColor="#64748b"
              maxLength={40}
              editable={isEditing}
            />
          </View>

          {/* Faculty */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>{t('faculty_label')}</Text>
            <TextInput
              style={[styles.textInput, !isEditing && styles.inputReadOnly]}
              value={faculty}
              onChangeText={setFaculty}
              placeholder={t('faculty_placeholder')}
              placeholderTextColor="#64748b"
              maxLength={40}
              editable={isEditing}
            />
          </View>

          {/* Course */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>{t('course_label')}</Text>
            <View style={styles.courseChipsRow}>
              {COURSE_KEYS.map((item) => {
                const isSelected = formatCourse(course, 'ru') === formatCourse(item.key, 'ru');
                return (
                  <TouchableOpacity
                    key={item.key}
                    style={[
                      styles.courseChip,
                      isSelected && styles.courseChipActive,
                      !isEditing && !isSelected && styles.courseChipDisabled,
                    ]}
                    onPress={() => isEditing && setCourse(formatCourse(item.key, language))}
                    disabled={!isEditing}
                  >
                    <Text
                      style={[
                        styles.courseChipText,
                        isSelected && styles.courseChipTextActive,
                      ]}
                    >
                      {t(item.labelKey as any)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Bio */}
          <View style={styles.fieldGroup}>
            <Text style={styles.fieldLabel}>{t('bio_label')}</Text>
            <TextInput
              style={[styles.textInput, styles.bioInput, !isEditing && styles.inputReadOnly]}
              value={bio}
              onChangeText={setBio}
              placeholder={t('bio_placeholder')}
              placeholderTextColor="#64748b"
              multiline
              numberOfLines={3}
              maxLength={120}
              editable={isEditing}
            />
          </View>
        </View>

        {/* Action Buttons Area: Toggle between "Edit Profile" and "Save Profile" */}
        {!isEditing ? (
          /* "ИЗМЕНИТЬ ДАННЫЕ" Button */
          <TouchableOpacity
            style={styles.editBtnWrapper}
            onPress={handleStartEditing}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={['#4f46e5', '#6366f1', '#4338ca']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.actionBtnGrad}
            >
              <Feather name="edit-3" size={18} color="#ffffff" />
              <Text style={styles.actionBtnText}>{t('btn_edit_profile')}</Text>
            </LinearGradient>
          </TouchableOpacity>
        ) : (
          /* "СОХРАНИТЬ ПРОФИЛЬ" (Disabled until changes made) + "ОТМЕНА" */
          <View style={styles.editActionsRow}>
            {/* Cancel Button */}
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={handleCancelEditing}
              disabled={isSaving}
              activeOpacity={0.8}
            >
              <Text style={styles.cancelBtnText}>{t('btn_cancel_edit')}</Text>
            </TouchableOpacity>

            {/* Save Button (Disabled if !hasChanges) */}
            <TouchableOpacity
              style={[
                styles.saveBtnWrapper,
                (!hasChanges || !usernameStatus.isValid || isSaving) && styles.saveBtnDisabled,
              ]}
              onPress={handleSave}
              disabled={!hasChanges || !usernameStatus.isValid || isSaving}
              activeOpacity={0.85}
            >
              <LinearGradient
                colors={
                  hasChanges && usernameStatus.isValid && !isSaving
                    ? ['#059669', '#0d9488', '#0f766e']
                    : ['#1e293b', '#1e293b', '#0f172a']
                }
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.actionBtnGrad}
              >
                {isSaving ? (
                  <ActivityIndicator color="#ffffff" size="small" />
                ) : (
                  <>
                    <Ionicons
                      name="checkmark-circle-outline"
                      size={20}
                      color={hasChanges && usernameStatus.isValid ? '#ffffff' : '#64748b'}
                    />
                    <Text
                      style={[
                        styles.actionBtnText,
                        (!hasChanges || !usernameStatus.isValid) && styles.actionBtnTextDisabled,
                      ]}
                    >
                      {t('btn_save_profile')}
                    </Text>
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  rootContainer: {
    flex: 1,
    backgroundColor: '#060b14',
  },
  container: {
    padding: 18,
    paddingTop: 50,
    paddingBottom: 40,
  },
  header: {
    alignItems: 'center',
    marginBottom: 16,
  },
  syndicateTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
    gap: 8,
    marginBottom: 12,
  },
  pulsingRedDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ef4444',
  },
  syndicateTagText: {
    color: '#f87171',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  title: {
    fontSize: 26,
    fontWeight: '900',
    color: '#ffffff',
    letterSpacing: 2,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 13,
    color: '#94a3b8',
    marginTop: 4,
    textAlign: 'center',
    fontWeight: '600',
  },
  profileHeroCard: {
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(99, 102, 241, 0.3)',
    marginBottom: 20,
  },
  profileHeroGrad: {
    padding: 22,
    alignItems: 'center',
  },
  avatarGlowWrapper: {
    position: 'relative',
  },
  avatarRingGrad: {
    padding: 3,
    borderRadius: 44,
  },
  onlineBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#10b981',
    borderWidth: 3,
    borderColor: '#0b1120',
  },
  heroUsernameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
  heroUsername: {
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  rankBadge: {
    backgroundColor: 'rgba(99, 102, 241, 0.25)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.5)',
  },
  rankBadgeText: {
    color: '#a5b4fc',
    fontSize: 11,
    fontWeight: '900',
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
  },
  copyBtnSuccess: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderColor: 'rgba(16, 185, 129, 0.4)',
  },
  copyBtnText: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '800',
  },
  copyBtnTextSuccess: {
    color: '#10b981',
  },
  heroEduText: {
    color: '#38bdf8',
    fontSize: 12,
    marginTop: 6,
    fontWeight: '700',
    textAlign: 'center',
  },
  emailBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 20,
    marginTop: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  emailText: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '600',
  },
  statsGrid: {
    flexDirection: 'row',
    width: '100%',
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    justifyContent: 'space-around',
  },
  statBox: {
    alignItems: 'center',
  },
  statLabel: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 4,
  },
  statValue: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '900',
  },
  card: {
    backgroundColor: '#0d1527',
    borderRadius: 22,
    padding: 20,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 20,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  sectionTitle: {
    color: '#38bdf8',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  masterySub: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '700',
  },
  readOnlyBadge: {
    color: '#64748b',
    fontSize: 10,
    fontWeight: '700',
  },
  editingModeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
  },
  editingModeBadgeText: {
    color: '#38bdf8',
    fontSize: 10,
    fontWeight: '800',
  },
  viewModeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  viewModeBadgeText: {
    color: '#64748b',
    fontSize: 10,
    fontWeight: '700',
  },
  masteryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  roleEmoji: {
    fontSize: 16,
  },
  roleName: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
  },
  roleWinText: {
    fontSize: 12,
    fontWeight: '800',
  },
  progressBarTrack: {
    height: 6,
    backgroundColor: '#1e293b',
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  emptyMasteryBox: {
    alignItems: 'center',
    paddingVertical: 14,
  },
  emptyMasteryTitle: {
    color: '#94a3b8',
    fontSize: 13,
    fontWeight: '800',
  },
  emptyMasteryDesc: {
    color: '#64748b',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 16,
  },
  colorsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  colorDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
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
    marginBottom: 8,
  },
  fieldLabel: {
    color: '#cbd5e1',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 6,
  },
  validationText: {
    fontSize: 11,
    fontWeight: '800',
  },
  inputWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0a1020',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 14,
  },
  inputReadOnly: {
    backgroundColor: '#070c17',
    borderColor: 'rgba(255, 255, 255, 0.04)',
    opacity: 0.85,
  },
  atSign: {
    color: '#6366f1',
    fontSize: 16,
    fontWeight: '900',
    marginRight: 4,
  },
  textInputWithPrefix: {
    flex: 1,
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    paddingVertical: 12,
  },
  fieldHint: {
    color: '#64748b',
    fontSize: 11,
    marginTop: 6,
    lineHeight: 15,
  },
  textInput: {
    backgroundColor: '#0a1020',
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 14,
    paddingVertical: 12,
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  bioInput: {
    minHeight: 70,
    textAlignVertical: 'top',
  },
  courseChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  courseChip: {
    backgroundColor: '#0a1020',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  courseChipActive: {
    backgroundColor: 'rgba(99, 102, 241, 0.2)',
    borderColor: '#6366f1',
  },
  courseChipDisabled: {
    opacity: 0.4,
  },
  courseChipText: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '700',
  },
  courseChipTextActive: {
    color: '#ffffff',
    fontWeight: '900',
  },
  editBtnWrapper: {
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#4f46e5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 4,
  },
  actionBtnGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 16,
    borderRadius: 16,
  },
  actionBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1,
  },
  actionBtnTextDisabled: {
    color: '#64748b',
  },
  editActionsRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  cancelBtn: {
    backgroundColor: '#1e293b',
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  cancelBtnText: {
    color: '#94a3b8',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  saveBtnWrapper: {
    flex: 1,
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 4,
  },
  saveBtnDisabled: {
    shadowOpacity: 0,
    elevation: 0,
    opacity: 0.65,
  },
  refreshBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(56, 189, 248, 0.1)',
  },
  formRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    flexWrap: 'wrap',
    gap: 8,
  },
  formLabel: {
    fontSize: 12,
    color: '#94a3b8',
    fontWeight: '600',
  },
  formDot: {
    width: 22,
    height: 22,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formDotText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  streakBadge: {
    marginLeft: 'auto',
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  streakText: {
    color: '#f59e0b',
    fontSize: 11,
    fontWeight: '700',
  },
  filterTabsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  filterTab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#0a1020',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  filterTabActive: {
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderColor: '#38bdf8',
  },
  filterTabText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#94a3b8',
  },
  filterTabTextActive: {
    color: '#38bdf8',
  },
  loadingHistoryText: {
    marginTop: 8,
    color: '#94a3b8',
    fontSize: 12,
  },
  matchCard: {
    backgroundColor: '#0a1020',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  matchWonBorder: {
    borderLeftWidth: 3,
    borderLeftColor: '#10b981',
  },
  matchLostBorder: {
    borderLeftWidth: 3,
    borderLeftColor: '#ef4444',
  },
  matchTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  matchEmoji: {
    fontSize: 22,
  },
  matchRoleName: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
  },
  matchMetaText: {
    color: '#64748b',
    fontSize: 11,
    marginTop: 2,
  },
  outcomeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  outcomeBadgeWon: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  outcomeBadgeLost: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  outcomeText: {
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  outcomeTextWon: {
    color: '#34d399',
  },
  outcomeTextLost: {
    color: '#f87171',
  },
  matchDetailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.05)',
  },
  detailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  detailText: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '500',
  },
  matchDateText: {
    marginLeft: 'auto',
    color: '#64748b',
    fontSize: 10,
  },
});
