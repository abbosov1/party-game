import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  TextInput,
  Modal,
  Alert,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { FontAwesome5, Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { MafiaGameState, Player, MafiaRole } from '../types';
import { Avatar } from '../components/Avatar';
import { RoleBadge } from '../components/RoleBadge';
import { InGameVoiceHUD } from '../components/InGameVoiceHUD';
import { VoiceModerationModal } from '../components/VoiceModerationModal';
import { VoiceSpeakingWaves } from '../components/VoiceSpeakingWaves';
import { wsService } from '../services/websocket';
import { voiceService, VoiceState } from '../services/voice';
import { useLanguage } from '../i18n/LanguageContext';

interface MafiaGameScreenProps {
  gameState: MafiaGameState;
  myPlayerId: string;
  isHost: boolean;
  roomCode?: string;
  serverHost?: string;
  serverPort?: string;
  onLeaveGame?: () => void;
}

export const MafiaGameScreen: React.FC<MafiaGameScreenProps> = ({
  gameState,
  myPlayerId,
  isHost,
  roomCode = 'MAFIA',
  serverHost = 'localhost',
  serverPort = '8001',
  onLeaveGame,
}) => {
  const { language, t } = useLanguage();
  const isRu = language === 'ru';
  const [selectedTarget, setSelectedTarget] = useState<string | null>(null);
  const [investigatorSelectedTarget, setInvestigatorSelectedTarget] = useState<Player | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [lastWordsDraft, setLastWordsDraft] = useState('');
  const [showChatModal, setShowChatModal] = useState(false);
  const [showModerationModal, setShowModerationModal] = useState(false);
  const [lastPhase, setLastPhase] = useState<string>('');
  const [voiceState, setVoiceState] = useState<VoiceState>(voiceService.getState());
  const [activeToast, setActiveToast] = useState<{ author: string; text: string; timestamp: number } | null>(null);
  const [lastSeenToastTime, setLastSeenToastTime] = useState<number>(0);

  useEffect(() => {
    return voiceService.subscribe(setVoiceState);
  }, []);

  // Floating Toast for Last Words (2.5 - 3 seconds)
  useEffect(() => {
    if (gameState.latest_last_words && gameState.latest_last_words.timestamp > lastSeenToastTime) {
      setLastSeenToastTime(gameState.latest_last_words.timestamp);
      setActiveToast(gameState.latest_last_words);
      try {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      } catch (e) {}
      const timer = setTimeout(() => {
        setActiveToast(null);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [gameState.latest_last_words, lastSeenToastTime]);

  const handleConfirmLeaveGame = () => {
    Alert.alert(
      isRu ? 'Покинуть игру?' : 'Leave Game?',
      isRu
        ? 'Вы уверены, что хотите выйти из игры? Вы будете исключены из текущего матча.'
        : 'Are you sure you want to leave the game? You will be removed from the ongoing match.',
      [
        { text: isRu ? 'Отмена' : 'Cancel', style: 'cancel' },
        {
          text: isRu ? 'Выйти' : 'Leave',
          style: 'destructive',
          onPress: () => {
            wsService.send({ type: 'leave_room' });
            if (onLeaveGame) {
              onLeaveGame();
            }
          },
        },
      ]
    );
  };

  // Haptic feedback on phase transitions
  useEffect(() => {
    if (gameState.phase !== lastPhase) {
      setLastPhase(gameState.phase);
      setSelectedTarget(null);
      setInvestigatorSelectedTarget(null);

      try {
        if (gameState.phase === 'night') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        } else if (gameState.phase === 'day_announcement' || gameState.phase === 'last_word_day') {
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        } else {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        }
      } catch (e) {}
    }
  }, [gameState.phase]);

  // Sync initial last words draft if player is the author
  useEffect(() => {
    if (gameState.is_last_words_author && gameState.my_last_words !== undefined) {
      setLastWordsDraft(gameState.my_last_words || '');
    }
  }, [gameState.is_last_words_author, gameState.my_last_words]);

  const sendAction = (action: string, payload: Record<string, any> = {}) => {
    wsService.send({
      type: 'game_action',
      action,
      payload,
    });
  };

  const handleSendChat = () => {
    if (!chatInput.trim()) return;
    sendAction('send_chat', { message: chatInput.trim() });
    setChatInput('');
  };

  const handleSaveLastWords = (revealNow: boolean) => {
    if (!lastWordsDraft.trim()) {
      Alert.alert(
        isRu ? 'Пустое сообщение' : 'Empty Message',
        isRu ? 'Пожалуйста, введите текст последнего слова перед отправкой.' : 'Please enter your last words before sending.'
      );
      return;
    }
    sendAction('submit_last_words', {
      text: lastWordsDraft.trim(),
      reveal_now: revealNow,
    });
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch (e) {}
    if (revealNow) {
      Alert.alert(
        isRu ? '🕊️ Опубликовано!' : 'Revealed!',
        isRu ? 'Ваше последнее слово услышал весь город.' : 'Your final words have been published to the main chat.'
      );
    } else {
      Alert.alert(
        isRu ? 'Сохранено!' : 'Saved!',
        isRu ? 'Ваш черновик сохранен.' : 'Your draft is saved.'
      );
    }
  };

  const handleReturnToLobby = () => {
    wsService.send({ type: 'reset_game' });
  };

  const isAlive = gameState.is_alive;
  const alivePlayers = gameState.players.filter((p) => p.is_alive);
  const myPlayer = gameState.players.find((p) => p.id === myPlayerId);
  const myNickname = myPlayer?.nickname || 'Player';

  // Phase Metadata in Russian & English
  const getPhaseMeta = () => {
    switch (gameState.phase) {
      case 'role_reveal':
        return {
          step: isRu ? 'ЭТАП 1' : 'STEP 1',
          title: isRu ? 'РАЗДАЧА РОЛЕЙ' : 'ROLE REVEAL',
          color: '#6366f1',
          icon: 'eye',
          desc: isRu ? 'Запомните свою тайную роль и цели' : 'Memorize your identity and game objectives',
        };
      case 'night':
        return {
          step: isRu ? 'ЭТАП 2' : 'STEP 2',
          title: isRu ? 'НОЧНЫЕ ДЕЙСТВИЯ' : 'NIGHT ACTIONS',
          color: '#38bdf8',
          icon: 'moon',
          desc: isRu ? 'Активные роли действуют одновременно' : 'Active roles act simultaneously on their screens',
        };
      case 'day_announcement':
        return {
          step: isRu ? 'ЭТАП 3' : 'STEP 3',
          title: isRu ? 'УТРЕННИЙ ОТЧЕТ' : 'MORNING REPORT',
          color: '#ef4444',
          icon: 'newspaper',
          desc: isRu ? 'Сводка ночных происшествий в городе' : 'Summary of nocturnal events',
        };
      case 'last_word_night':
        return {
          step: isRu ? 'ЭТАП 4' : 'STEP 4',
          title: isRu ? 'ПОСЛЕДНЕЕ СЛОВО ЖЕРТВЫ' : "NIGHT VICTIM'S LAST WORDS",
          color: '#dc2626',
          icon: 'microphone',
          desc: isRu ? '60 секунд для прощального послания городу' : '60 seconds for the casualty to draft their final message',
        };
      case 'day_discussion':
        return {
          step: isRu ? 'ЭТАП 5' : 'STEP 5',
          title: isRu ? 'ДНЕВНЫЕ ДЕБАТЫ' : 'DAY DEBATES',
          color: '#f59e0b',
          icon: 'comments',
          desc: isRu ? 'Обсуждайте подозрения и выдвигайте кандидатов!' : 'Open discussion. Look for contradictions and suspicious claims!',
        };
      case 'day_voting':
        return {
          step: isRu ? 'ЭТАП 6' : 'STEP 6',
          title: isRu ? 'ГОЛОСОВАНИЕ И ОБВИНЕНИЯ' : 'VOTING & ACCUSATIONS',
          color: '#ec4899',
          icon: 'gavel',
          desc: isRu ? 'Выберите подозреваемого для выдвижения на суд' : 'Tap a suspect to nominate them for the city court',
        };
      case 'day_defense':
        return {
          step: isRu ? 'ЭТАП 7' : 'STEP 7',
          title: isRu ? 'ЗАЩИТНАЯ РЕЧЬ' : 'CANDIDATE DEFENSE',
          color: '#eab308',
          icon: 'shield-alt',
          desc: isRu ? 'Обвиняемый произносит защитную речь' : 'The accused player delivers their defense speech',
        };
      case 'day_revote':
        return {
          step: isRu ? 'ЭТАП 8' : 'STEP 8',
          title: isRu ? 'СУДЕБНЫЙ ВЕРДИКТ' : 'EXECUTION VERDICT',
          color: '#b91c1c',
          icon: 'skull',
          desc: isRu ? 'Финальное голосование города за казнь' : 'Final court vote: confirm execution',
        };
      case 'last_word_day':
        return {
          step: isRu ? 'ЭТАП 9' : 'STEP 9',
          title: isRu ? 'ПОСЛЕДНЕЕ СЛОВО КАЗНЕННОГО' : "EXECUTED PLAYER'S LAST WORDS",
          color: '#7c3aed',
          icon: 'microphone-alt',
          desc: isRu ? 'Казненный игрок прощается с городом' : 'The executed player bids farewell to the players',
        };
      case 'game_over':
        return {
          step: isRu ? 'ЭТАП 10' : 'STEP 10',
          title: isRu ? 'ИТОГИ МАТЧА' : 'MATCH RESULTS',
          color: '#10b981',
          icon: 'trophy',
          desc: isRu ? 'Итоговая статистика и раскрытие всех ролей' : 'Final statistics and complete role reveals',
        };
      default:
        return {
          step: '',
          title: 'MAFIA ONLINE',
          color: '#ffffff',
          icon: 'gamepad',
          desc: '',
        };
    }
  };

  const meta = getPhaseMeta();

  return (
    <View style={styles.container}>
      {/* Ambient Top Glow */}
      <LinearGradient
        colors={['rgba(220, 38, 38, 0.16)', 'rgba(99, 102, 241, 0.08)', 'transparent']}
        style={styles.ambientTopGlow}
        pointerEvents="none"
      />

      {/* 1. PERSISTENT ROLE VISIBILITY (Rule 1) */}
      <RoleBadge role={gameState.my_role} size="banner" />

      {/* 2. Top Phase Info Bar */}
      {/* 2. Top Phase Info Bar */}
      <View style={styles.topHud}>
        <View style={styles.phaseInfo}>
          <Text style={styles.phaseStep}>{meta.step}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <FontAwesome5 name={meta.icon as any} size={13} color={meta.color} />
            <Text style={[styles.phaseTitle, { color: meta.color }]}>{meta.title}</Text>
          </View>
        </View>

        <View style={styles.timerPill}>
          <Ionicons name="timer-outline" size={15} color="#fbbf24" />
          <Text style={styles.timerText}>{gameState.time_left}s</Text>
        </View>

        {/* Clean Chat Toggle Button */}
        <TouchableOpacity
          style={styles.chatToggleBtn}
          onPress={() => setShowChatModal(true)}
        >
          <Ionicons name="chatbubbles" size={16} color="#c084fc" />
          <Text style={styles.chatToggleText}>CHAT</Text>
        </TouchableOpacity>

        {/* In-Game Leave Room Button */}
        <TouchableOpacity
          style={styles.hudLeaveBtn}
          onPress={handleConfirmLeaveGame}
        >
          <Ionicons name="log-out-outline" size={16} color="#f87171" />
          <Text style={styles.hudLeaveText}>{isRu ? 'ВЫЙТИ' : 'LEAVE'}</Text>
        </TouchableOpacity>
      </View>

      {/* Floating 2-3s Toast for Latest Last Words */}
      {activeToast && (
        <View style={styles.floatingToastOverlay} pointerEvents="box-none">
          <LinearGradient
            colors={['rgba(220, 38, 38, 0.95)', 'rgba(30, 27, 75, 0.98)']}
            style={styles.floatingToastCard}
          >
            <View style={styles.floatingToastHeader}>
              <View style={styles.floatingToastBadge}>
                <FontAwesome5 name="dove" size={12} color="#fbbf24" />
                <Text style={styles.floatingToastBadgeText}>{isRu ? 'ПОСЛЕДНЕЕ СЛОВО' : 'LAST WORDS'}</Text>
              </View>
              <Text style={styles.floatingToastAuthor} numberOfLines={1}>
                💀 {activeToast.author}
              </Text>
            </View>
            <Text style={styles.floatingToastText}>"{activeToast.text}"</Text>
          </LinearGradient>
        </View>
      )}

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Dead Player Non-blocking Last Words Compose Box */}
        {!isAlive && gameState.can_submit_last_words && (
          <View style={styles.deadComposerBox}>
            <LinearGradient
              colors={['rgba(239, 68, 68, 0.18)', 'rgba(13, 21, 39, 0.95)']}
              style={styles.deadComposerGrad}
            >
              <View style={styles.deadComposerHeader}>
                <FontAwesome5 name="dove" size={15} color="#fbbf24" />
                <Text style={styles.deadComposerTitle}>{isRu ? 'ВАШЕ ПОСЛЕДНЕЕ СЛОВО ГОРОДУ' : 'YOUR LAST WORDS TO TOWN'}</Text>
              </View>
              <Text style={styles.deadComposerSub}>
                {isRu
                  ? 'Напишите свои подозрения или подсказки. Ваше сообщение появится в чате и высветится на экранах всех живых игроков!'
                  : 'Draft your suspicions or clues. Your message will be announced to all living players!'}
              </Text>
              <TextInput
                style={styles.deadComposerInput}
                value={lastWordsDraft}
                onChangeText={setLastWordsDraft}
                placeholder={isRu ? 'Не доверяйте Студенту 3, он странно вел себя ночью...' : "Don't trust player 3, they acted suspicious during night..."}
                placeholderTextColor="#64748b"
                maxLength={250}
                multiline={true}
              />
              <TouchableOpacity
                style={styles.deadComposerSendBtn}
                onPress={() => {
                  if (!lastWordsDraft.trim()) {
                    Alert.alert(
                      isRu ? 'Пустое сообщение' : 'Empty Message',
                      isRu ? 'Пожалуйста, введите текст последнего слова.' : 'Please enter your last words.'
                    );
                    return;
                  }
                  sendAction('submit_last_words', { text: lastWordsDraft.trim() });
                  setLastWordsDraft('');
                  Alert.alert(
                    isRu ? '🕊️ Отправлено!' : '🕊️ Sent!',
                    isRu ? 'Ваше последнее слово услышал весь город.' : 'Your last words were announced to the town.'
                  );
                }}
              >
                <LinearGradient
                  colors={['#ef4444', '#dc2626']}
                  style={styles.deadComposerSendBtnGrad}
                >
                  <Ionicons name="send" size={14} color="#ffffff" />
                  <Text style={styles.deadComposerSendBtnText}>{isRu ? 'ОТПРАВИТЬ ГОРОДУ' : 'REVEAL TO TOWN'}</Text>
                </LinearGradient>
              </TouchableOpacity>
            </LinearGradient>
          </View>
        )}
        {/* ================= STEP 1: ROLE REVEAL (10s) ================= */}
        {gameState.phase === 'role_reveal' && (
          <View style={styles.centerCard}>
            <Text style={styles.subtext}>{isRu ? 'РАЗДАЧА РОЛЕЙ (10 СЕКУНД)' : 'ROLE ASSIGNMENT (10 SECONDS)'}</Text>
            <RoleBadge role={gameState.my_role} size="large" showDescription={true} />

            {/* Show Mafia Teammates to each other */}
            {(gameState.my_role === 'mafia' || gameState.my_role === 'don' || gameState.my_role === 'lawyer' || gameState.my_role === 'don_wife') && (
              <View style={styles.teammatesBox}>
                <Text style={styles.teammatesTitle}>{isRu ? 'СИНДИКАТ МАФИИ (ВАША КОМАНДА):' : 'MAFIA SYNDICATE (YOUR TEAM):'}</Text>
                {gameState.players
                  .filter((p) => (p.role === 'mafia' || p.role === 'don' || p.role === 'lawyer' || p.role === 'don_wife') && p.id !== myPlayerId)
                  .map((t) => (
                    <Text key={t.id} style={styles.teammateName}>
                      🕵️ {t.nickname} ({t.role?.toUpperCase()})
                    </Text>
                  ))}
                {gameState.players.filter((p) => (p.role === 'mafia' || p.role === 'don' || p.role === 'lawyer' || p.role === 'don_wife') && p.id !== myPlayerId).length === 0 && (
                  <Text style={styles.teammateName}>{isRu ? '👑 Вы единственный представитель мафии в городе!' : '👑 You are the lone mafia member in town!'}</Text>
                )}

                {/* SECRET MAFIA VOICE RADIO CALLOUT */}
                <View style={styles.mafiaVoiceCallout}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <Ionicons name="radio" size={16} color="#ef4444" />
                    <Text style={styles.mafiaVoiceCalloutTitle}>{isRu ? 'СЕКРЕТНАЯ РАЦИЯ МАФИИ' : 'SECRET MAFIA VOICE RADIO'}</Text>
                  </View>
                  <Text style={styles.mafiaVoiceCalloutDesc}>
                    {isRu
                      ? 'Если вы хотите координировать ночные действия, переключитесь на канал '
                      : 'If you want to coordinate your night hits without anyone knowing, switch to the '}
                    <Text style={{ color: '#ef4444', fontWeight: '800' }}>TEAM</Text>{' '}
                    {isRu
                      ? '. Мирные жители никогда не услышат ваш тайный разговор!'
                      : 'voice channel. Innocent town members will NEVER hear your conversations!'}
                  </Text>
                  {voiceState.channel !== 'team' ? (
                    <TouchableOpacity
                      style={styles.switchTeamBtn}
                      onPress={() => {
                        try {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                        } catch (e) {}
                        voiceService.setChannel('team');
                      }}
                    >
                      <Ionicons name="radio-outline" size={14} color="#ffffff" />
                      <Text style={styles.switchTeamBtnText}>
                        {isRu ? 'ПЕРЕКЛЮЧИТЬ НА КАНАЛ TEAM' : 'SWITCH TO TEAM VOICE NOW'}
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={styles.teamActiveBadge}>
                      <Ionicons name="shield-checkmark" size={14} color="#10b981" />
                      <Text style={styles.teamActiveBadgeText}>
                        {isRu ? 'СЕКРЕТНЫЙ КАНАЛ МАФИИ АКТИВЕН (TEAM)' : 'SECURE MAFIA RADIO ACTIVE (TEAM)'}
                      </Text>
                    </View>
                  )}
                </View>
              </View>
            )}
            <Text style={styles.autoAdvanceHint}>
              {isRu ? `Игра начнется автоматически через ${gameState.time_left}с...` : `Game starts automatically in ${gameState.time_left}s...`}
            </Text>
          </View>
        )}

        {/* ================= STEP 2: NIGHT PHASE (20s) ================= */}
        {gameState.phase === 'night' && (
          <View>
            <LinearGradient
              colors={['rgba(12, 74, 110, 0.45)', 'rgba(30, 27, 75, 0.55)', 'rgba(13, 21, 39, 0.95)']}
              style={styles.nightBanner}
            >
              <FontAwesome5 name="moon" size={26} color="#38bdf8" />
              <Text style={styles.nightBannerTitle}>
                {isRu ? 'ГОРОД ЗАСЫПАЕТ, НАСТУПАЕТ НОЧЬ...' : 'NIGHT HAS FALLEN...'}
              </Text>
              <Text style={styles.nightBannerDesc}>
                {isRu
                  ? 'Держите телефон ближе к себе. Активные роли делают выбор одновременно.'
                  : 'Keep your phone screen close. Active roles make decisions simultaneously.'}
              </Text>
            </LinearGradient>

            {/* If player is dead */}
            {!isAlive && (
              <View style={styles.graveyardCard}>
                <MaterialCommunityIcons name="ghost" size={28} color="#c084fc" />
                <Text style={styles.graveyardTitle}>
                  {isRu ? 'Вы на городском кладбище' : 'You are in the Graveyard'}
                </Text>
                <Text style={styles.graveyardDesc}>
                  {isRu
                    ? 'Живые игроки не видят ваши сообщения. Общайтесь с павшими духами в чате кладбища!'
                    : 'Living players cannot see your messages. Chat with fellow fallen spirits in Graveyard Chat!'}
                </Text>
              </View>
            )}

            {/* 1. MAFIA or DON: Choose kill target & Secret Voice Radio */}
            {isAlive && (gameState.my_role === 'mafia' || gameState.my_role === 'don') && (
              <View>
                {/* Secret Voice Callout */}
                <View style={styles.nightVoiceCallout}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons name="radio" size={16} color="#ef4444" />
                      <Text style={styles.nightVoiceCalloutTitle}>
                        {isRu ? 'СЕКРЕТНАЯ ЧАСТОТА МАФИИ' : 'MAFIA SECRET FREQUENCY'}
                      </Text>
                    </View>
                    <View style={[styles.channelStatusPill, voiceState.channel === 'team' ? styles.channelStatusTeam : styles.channelStatusAll]}>
                      <Text style={[styles.channelStatusText, voiceState.channel === 'team' ? styles.channelStatusTextTeam : styles.channelStatusTextAll]}>
                        {voiceState.channel === 'team'
                          ? (isRu ? 'TEAM (ПРИВАТНЫЙ)' : 'TEAM (PRIVATE)')
                          : (isRu ? 'ALL (ОБЩИЙ)' : 'ALL (PUBLIC)')}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.nightVoiceCalloutDesc}>
                    {voiceState.channel === 'team'
                      ? (isRu
                          ? '🔒 Защищенный канал: Только живые члены синдиката мафии слышат ваш голос.'
                          : '🔒 Protected channel: Only living Mafia syndicate members hear your voice.')
                      : (isRu
                          ? '⚠️ Внимание: Вы в ОБЩЕМ ЧАТЕ! Переключитесь на TEAM, чтобы мирные жители не слышали план.'
                          : '⚠️ Warning: You are on ALL CHAT! Switch to TEAM so town members do not hear your plan.')}
                  </Text>
                  {voiceState.channel !== 'team' && (
                    <TouchableOpacity
                      style={styles.switchTeamSmallBtn}
                      onPress={() => {
                        try {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                        } catch (e) {}
                        voiceService.setChannel('team');
                      }}
                    >
                      <Ionicons name="radio-outline" size={14} color="#ffffff" />
                      <Text style={styles.switchTeamSmallBtnText}>
                        {isRu ? 'ВКЛЮЧИТЬ СЕКРЕТНУЮ РАЦИЮ TEAM' : 'SWITCH TO SECRET TEAM VOICE'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                {/* Night Hit Action Card */}
                <View style={styles.actionCard}>
                  {gameState.my_role === 'don' ? (
                    <View style={{ marginBottom: 12, alignItems: 'center' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={styles.donCrown}>👑</Text>
                        <Text style={[styles.actionPrompt, { color: '#fbbf24', marginBottom: 0 }]}>
                          {isRu ? 'НОЧНОЙ ВЫСТРЕЛ МАФИИ (РЕШАЮЩИЙ ВЫБОР ДОНА)' : "MAFIA NIGHT HIT (DON'S DECISIVE STRIKE)"}
                        </Text>
                      </View>
                      <Text style={styles.donSubtitle}>
                        {isRu
                          ? 'Вы Дон Мафии. Ваш выбор цели определяет жертву этой ночи!'
                          : "You are the Mafia Don. Your victim selection determines tonight's kill!"}
                      </Text>
                    </View>
                  ) : (
                    <View style={{ marginBottom: 12, alignItems: 'center' }}>
                      <Text style={[styles.actionPrompt, { color: '#ef4444', marginBottom: 2 }]}>
                        {isRu ? 'НОЧНОЙ ВЫСТРЕЛ МАФИИ (ПРЕДЛОЖИТЕ ЦЕЛЬ)' : 'MAFIA NIGHT HIT (SUGGEST TARGET)'}
                      </Text>
                      <Text style={styles.donSubtitle}>
                        {gameState.is_don_alive && gameState.don_nickname
                          ? (isRu
                              ? `Дон ${gameState.don_nickname} делает финальный выстрел. Предложите жертву или обсудите по рации TEAM!`
                              : `Don ${gameState.don_nickname} decides the kill. Suggest a victim or talk via TEAM voice!`)
                          : (isRu
                              ? 'Предложите цель ликвидации для синдиката мафии!'
                              : 'Suggest an assassination target for the syndicate!')}
                      </Text>
                      {gameState.is_don_alive && gameState.don_victim_target && (
                        <View style={styles.donTargetIndicator}>
                          <Text style={styles.donTargetIndicatorText}>
                            {isRu ? '👑 Текущая цель Дона: ' : "👑 Don's Current Target: "}
                            {gameState.players.find((p) => p.id === gameState.don_victim_target)?.nickname || (isRu ? 'Выбрана' : 'Selected')}
                          </Text>
                        </View>
                      )}
                    </View>
                  )}

                  <View style={styles.targetGrid}>
                    {alivePlayers
                      .filter((p) => p.role !== 'mafia' && p.role !== 'don' && p.role !== 'lawyer' && p.role !== 'don_wife')
                      .map((target) => {
                        const isSelected = selectedTarget === target.id;
                        const isDonTarget = gameState.don_victim_target === target.id;
                        return (
                          <TouchableOpacity
                            key={target.id}
                            style={[
                              styles.targetBtn,
                              isSelected && styles.targetBtnMafiaSelected,
                              isDonTarget && !isSelected && styles.targetBtnDonSelected,
                            ]}
                            onPress={() => {
                              setSelectedTarget(target.id);
                              sendAction('night_action', { action_type: 'kill', target_id: target.id });
                            }}
                          >
                            <Avatar
                              name={target.nickname}
                              color={target.avatar_color}
                              size={40}
                              isSpeaking={voiceState.speakingPlayerIds.includes(target.id)}
                              isMutedLocally={voiceState.localMutedPlayerIds.includes(target.id)}
                            />
                            <Text style={styles.targetName}>{target.nickname}</Text>
                            {isSelected && (
                              <Text style={styles.selectedTag}>
                                {gameState.my_role === 'don'
                                  ? (isRu ? '👑 ЦЕЛЬ ВЫБРАНА' : '👑 TARGET LOCKED')
                                  : (isRu ? 'ПРЕДЛОЖЕНО' : 'SUGGESTED')}
                              </Text>
                            )}
                            {isDonTarget && !isSelected && (
                              <Text style={styles.donTargetTag}>
                                {isRu ? '👑 ВЫБОР ДОНА' : "👑 DON'S CHOICE"}
                              </Text>
                            )}
                          </TouchableOpacity>
                        );
                      })}
                  </View>
                </View>
              </View>
            )}

            {/* 2. KOMISSAR (SHERIFF) 2-STEP WORKFLOW */}
            {isAlive && gameState.my_role === 'sheriff' && (
              <View style={styles.actionCard}>
                {gameState.sheriff_action ? (
                  /* LOCKED STATE: Action already submitted for tonight */
                  <View style={styles.investigatorLockedBox}>
                    <Ionicons name="lock-closed" size={24} color="#10b981" />
                    <Text style={styles.investigatorLockedTitle}>
                      {isRu ? 'ДЕЙСТВИЕ НА НОЧЬ ЗАФИКСИРОВАНО' : 'NIGHT ACTION LOCKED'}
                    </Text>
                    {gameState.sheriff_action.type === 'kill' ? (
                      <View style={{ alignItems: 'center', marginTop: 6 }}>
                        <Text style={styles.lockedTargetText}>
                          {isRu ? '🎯 Цель выбрана для выстрела: ' : '🎯 Target Marked for Lethal Strike: '}
                          <Text style={{ fontWeight: '800', color: '#ef4444' }}>
                            {gameState.sheriff_action.target_name || (isRu ? 'Подозреваемый' : 'Suspect')}
                          </Text>
                        </Text>
                        <Text style={styles.lockedDetailDesc}>
                          {isRu
                            ? 'Смертельный выстрел зафиксирован! Игрок погибнет на рассвете.'
                            : 'Your lethal shot is locked in! This player will be eliminated at dawn, exactly like a Mafia hit.'}
                        </Text>
                      </View>
                    ) : (
                      <View style={{ alignItems: 'center', marginTop: 6 }}>
                        <Text style={styles.lockedTargetText}>
                          {isRu ? '🔍 Проверенный подозреваемый: ' : '🔍 Investigated Suspect: '}
                          <Text style={{ fontWeight: '800', color: '#38bdf8' }}>
                            {gameState.sheriff_action.target_name || (isRu ? 'Подозреваемый' : 'Suspect')}
                          </Text>
                        </Text>
                        <Text
                          style={[
                            styles.lockedResultBadge,
                            {
                              backgroundColor: gameState.sheriff_action.result?.includes('BLACK')
                                ? '#450a0a'
                                : '#064e3b',
                              color: gameState.sheriff_action.result?.includes('BLACK')
                                ? '#ef4444'
                                : '#10b981',
                            },
                          ]}
                        >
                          {isRu ? 'Цвет: ' : 'Alignment: '}{gameState.sheriff_action.result}
                        </Text>
                      </View>
                    )}
                    <Text style={styles.lockedFooterHint}>
                      {isRu
                        ? 'Ваш выбор подтвержден. Вы не можете изменить действие этой ночью.'
                        : 'Your choice is locked. You cannot select or act on anyone else tonight.'}
                    </Text>
                  </View>
                ) : (
                  /* ACTIVE SELECTION: Choose only 1 player */
                  <>
                    <Text style={styles.actionPrompt}>
                      {isRu ? 'ДЕЙСТВИЕ КОМИССАРА (ВЫБЕРИТЕ 1 ИГРОКА):' : 'KOMISSAR ACTION (SELECT 1 SUSPECT):'}
                    </Text>
                    <Text style={styles.docRules}>
                      {isRu
                        ? 'Выберите одного игрока, чтобы проверить его статус или сделать смертельный выстрел.'
                        : 'Select only one player to either investigate their alignment or fire your lethal shot.'}
                    </Text>

                    <View style={styles.targetGrid}>
                      {alivePlayers
                        .filter((p) => p.id !== myPlayerId)
                        .map((target) => {
                          const isSelected = investigatorSelectedTarget?.id === target.id;
                          const checkResult = gameState.sheriff_results?.[target.id];

                          return (
                            <TouchableOpacity
                              key={target.id}
                              style={[styles.targetBtn, isSelected && styles.targetBtnSheriff]}
                              onPress={() => setInvestigatorSelectedTarget(target)}
                            >
                              <Avatar
                                name={target.nickname}
                                color={target.avatar_color}
                                size={38}
                                isSpeaking={voiceState.speakingPlayerIds.includes(target.id)}
                                isMutedLocally={voiceState.localMutedPlayerIds.includes(target.id)}
                              />
                              <Text style={styles.targetName}>{target.nickname}</Text>

                              {checkResult ? (
                                <Text
                                  style={[
                                    styles.investigationResult,
                                    { color: checkResult.includes('BLACK') ? '#ef4444' : '#10b981' },
                                  ]}
                                >
                                  {checkResult}
                                </Text>
                              ) : isSelected ? (
                                <Text style={styles.selectedTag}>{isRu ? 'ВЫБРАН' : 'SELECTED'}</Text>
                              ) : null}
                            </TouchableOpacity>
                          );
                        })}
                    </View>

                    {/* 2-STEP ACTION CARD: Appears only AFTER selecting a player */}
                    {investigatorSelectedTarget && (
                      <View style={styles.investigatorActionBox}>
                        <Text style={styles.actionPrompt}>
                          {isRu ? `ПОДОЗРЕВАЕМЫЙ: ${investigatorSelectedTarget.nickname}` : `SUSPECT: ${investigatorSelectedTarget.nickname}`}
                        </Text>
                        <Text style={styles.subtext}>
                          {isRu ? 'ВЫБЕРИТЕ ОДНО ДЕЙСТВИЕ НА ЭТУ НОЧЬ:' : 'CHOOSE ONLY ONE ACTION FOR TONIGHT:'}
                        </Text>

                        <View style={styles.investigatorChoiceRow}>
                          {/* Option A: Investigate Alignment */}
                          <TouchableOpacity
                            style={styles.optionABtn}
                            onPress={() => {
                              sendAction('night_action', {
                                action_type: 'check',
                                target_id: investigatorSelectedTarget.id,
                              });
                              setInvestigatorSelectedTarget(null);
                            }}
                          >
                            <Ionicons name="search" size={16} color="#ffffff" />
                            <Text style={styles.optionBtnTitle}>
                              {isRu ? 'ВАРИАНТ А: ПРОВЕРКА' : 'OPTION A: INVESTIGATE'}
                            </Text>
                            <Text style={styles.optionBtnDesc}>
                              {isRu ? 'Узнать цвет: Красный или Черный' : 'Check Red (Civilian) or Black (Mafia)'}
                            </Text>
                          </TouchableOpacity>

                          {/* Option B: Execute Suspect */}
                          <TouchableOpacity
                            style={styles.optionBBtn}
                            onPress={() => {
                              Alert.alert(
                                isRu ? 'Смертельный выстрел Комиссара' : "Komissar's Lethal Shot",
                                isRu
                                  ? `Вы уверены, что хотите застрелить ${investigatorSelectedTarget.nickname}? Этот игрок погибнет на рассвете!`
                                  : `Are you certain you want to shoot ${investigatorSelectedTarget.nickname}? This player will be eliminated at dawn, exactly like a Mafia hit!`,
                                [
                                  { text: isRu ? 'Отмена' : 'Cancel', style: 'cancel' },
                                  {
                                    text: isRu ? 'ЗАСТРЕЛИТЬ' : 'SHOOT & ELIMINATE',
                                    style: 'destructive',
                                    onPress: () => {
                                      sendAction('night_action', {
                                        action_type: 'kill',
                                        target_id: investigatorSelectedTarget.id,
                                      });
                                      setInvestigatorSelectedTarget(null);
                                    },
                                  },
                                ]
                              );
                            }}
                          >
                            <FontAwesome5 name="crosshairs" size={15} color="#ffffff" />
                            <Text style={styles.optionBtnTitle}>
                              {isRu ? 'ВАРИАНТ Б: ВЫСТРЕЛ' : 'OPTION B: SHOOT'}
                            </Text>
                            <Text style={styles.optionBtnDesc}>
                              {isRu ? 'Ликвидировать игрока на рассвете' : 'Eliminate suspect at dawn'}
                            </Text>
                          </TouchableOpacity>
                        </View>

                        <TouchableOpacity
                          style={styles.cancelSelectionBtn}
                          onPress={() => setInvestigatorSelectedTarget(null)}
                        >
                          <Text style={styles.cancelSelectionText}>
                            {isRu ? 'Отмена / Выбрать другого игрока' : 'Cancel / Choose Another Player'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </>
                )}
              </View>
            )}

            {/* 3. DOCTOR: Heals one player */}
            {isAlive && gameState.my_role === 'doctor' && (
              <View style={styles.actionCard}>
                <Text style={styles.actionPrompt}>
                  {isRu ? 'ЗАЩИТА ДОКТОРА:' : "DOCTOR'S PROTECTION:"}
                </Text>
                <Text style={styles.docRules}>
                  {isRu
                    ? `Лечение себя: 1 раз за игру (использовано ${gameState.doctor_self_heals_used || 0}/1). Нельзя лечить одного игрока две ночи подряд.`
                    : `Self-heal limit: 1 time per game (${gameState.doctor_self_heals_used || 0}/1 used). Cannot heal the same player consecutive nights.`}
                </Text>
                <View style={styles.targetGrid}>
                  {alivePlayers.map((target) => {
                    const isSelected = selectedTarget === target.id;
                    const isSelf = target.id === myPlayerId;
                    const cannotHealSelf = isSelf && (gameState.doctor_self_heals_used || 0) >= 1;
                    const isLastTarget = target.id === gameState.last_doctor_target;

                    return (
                      <TouchableOpacity
                        key={target.id}
                        disabled={cannotHealSelf || isLastTarget}
                        style={[
                          styles.targetBtn,
                          isSelected && styles.targetBtnDoctorSelected,
                          (cannotHealSelf || isLastTarget) && { opacity: 0.35 },
                        ]}
                        onPress={() => {
                          setSelectedTarget(target.id);
                          sendAction('night_action', { action_type: 'heal', target_id: target.id });
                        }}
                      >
                        <Avatar
                          name={target.nickname}
                          color={target.avatar_color}
                          size={40}
                          isSpeaking={voiceState.speakingPlayerIds.includes(target.id)}
                          isMutedLocally={voiceState.localMutedPlayerIds.includes(target.id)}
                        />
                        <Text style={styles.targetName}>
                          {target.nickname} {isSelf && (isRu ? '(Вы)' : '(You)')}
                        </Text>
                        {isLastTarget ? (
                          <Text style={styles.disabledReason}>
                            {isRu ? 'Лечили прошлую ночь' : 'Protected last night'}
                          </Text>
                        ) : cannotHealSelf ? (
                          <Text style={styles.disabledReason}>
                            {isRu ? 'Лимит самолечения исчерпан' : 'Self-heal limit reached'}
                          </Text>
                        ) : isSelected ? (
                          <Text style={styles.selectedTag}>
                            {isRu ? 'ЛЕЧИМ' : 'SHIELDED'}
                          </Text>
                        ) : null}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* 4. MISTRESS (Любовница) */}
            {isAlive && gameState.my_role === 'mistress' && (
              <View style={styles.actionCard}>
                <Text style={[styles.actionPrompt, { color: '#ec4899' }]}>
                  {isRu ? 'ЛЮБОВНИЦА: ВЫБЕРИТЕ ЦЕЛЬ ДЛЯ СНОТВОРНОГО' : 'MISTRESS: CHOOSE TARGET TO SEDATE'}
                </Text>
                <Text style={styles.docRules}>
                  {isRu
                    ? 'Опоите жителя сильным снотворным. Цель потеряет ночное действие и право голоса днём. Нельзя выбирать одного игрока 2 ночи подряд.'
                    : 'Sedate a citizen. The target loses their night action and daytime vote. Cannot choose the same player two nights in a row.'}
                </Text>
                <View style={styles.targetGrid}>
                  {alivePlayers
                    .filter((p) => p.id !== myPlayerId)
                    .map((target) => {
                      const isSelected = selectedTarget === target.id;
                      const isLastTarget = target.id === gameState.last_mistress_target;
                      return (
                        <TouchableOpacity
                          key={target.id}
                          disabled={isLastTarget}
                          style={[
                            styles.targetBtn,
                            isSelected && { borderColor: '#ec4899', backgroundColor: 'rgba(236, 72, 153, 0.2)' },
                            isLastTarget && { opacity: 0.35 },
                          ]}
                          onPress={() => {
                            setSelectedTarget(target.id);
                            sendAction('night_action', { target_id: target.id });
                          }}
                        >
                          <Avatar name={target.nickname} color={target.avatar_color} size={40} />
                          <Text style={styles.targetName}>{target.nickname}</Text>
                          {isLastTarget ? (
                            <Text style={styles.disabledReason}>{isRu ? 'Были прошлую ночь' : 'Visited last night'}</Text>
                          ) : isSelected ? (
                            <Text style={[styles.selectedTag, { color: '#ec4899' }]}>{isRu ? 'ОПОИТЬ' : 'SEDUCE'}</Text>
                          ) : null}
                        </TouchableOpacity>
                      );
                    })}
                </View>
              </View>
            )}

            {/* 5. LAWYER (Адвокат) */}
            {isAlive && gameState.my_role === 'lawyer' && (
              <View style={styles.actionCard}>
                <Text style={[styles.actionPrompt, { color: '#b91c1c' }]}>
                  {isRu ? 'АДВОКАТ: ЗАЩИТИТЕ СОЮЗНИКА' : 'LAWYER: PROTECT ALLY'}
                </Text>
                <Text style={styles.docRules}>
                  {isRu
                    ? 'Обеспечьте поддельными документами от проверки Комиссара и алиби от дневной казни. Нельзя защищать одного игрока 2 ночи подряд.'
                    : 'Provide forged documents against Sheriff checks and an alibi from execution. Cannot protect the same player two nights in a row.'}
                </Text>
                <View style={styles.targetGrid}>
                  {alivePlayers.map((target) => {
                    const isSelected = selectedTarget === target.id;
                    const isLastTarget = target.id === gameState.last_lawyer_target;
                    return (
                      <TouchableOpacity
                        key={target.id}
                        disabled={isLastTarget}
                        style={[
                          styles.targetBtn,
                          isSelected && { borderColor: '#b91c1c', backgroundColor: 'rgba(185, 28, 28, 0.2)' },
                          isLastTarget && { opacity: 0.35 },
                        ]}
                        onPress={() => {
                          setSelectedTarget(target.id);
                          sendAction('night_action', { target_id: target.id });
                        }}
                      >
                        <Avatar name={target.nickname} color={target.avatar_color} size={40} />
                        <Text style={styles.targetName}>{target.nickname} {target.id === myPlayerId && (isRu ? '(Вы)' : '(You)')}</Text>
                        {isLastTarget ? (
                          <Text style={styles.disabledReason}>{isRu ? 'Защищали прошлую ночь' : 'Protected last night'}</Text>
                        ) : isSelected ? (
                          <Text style={[styles.selectedTag, { color: '#b91c1c' }]}>{isRu ? 'АЛИБИ ВЫДАНО' : 'ALIBI GRANTED'}</Text>
                        ) : null}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* 6. DON'S WIFE (Жена Дона) */}
            {isAlive && gameState.my_role === 'don_wife' && (
              <View style={styles.actionCard}>
                <Text style={[styles.actionPrompt, { color: '#f43f5e' }]}>
                  {isRu ? 'ЖЕНА ДОНА: ВЫЯВЛЕНИЕ РОЛЕЙ ИЛИ ПОХИЩЕНИЕ' : "DON'S WIFE: REVEAL ROLES OR ABDUCT"}
                </Text>
                <Text style={styles.docRules}>
                  {isRu
                    ? 'Проверьте игрока или используйте 1 раз за игру абсолютное похищение, лишающее цель всех дневных и ночных действий.'
                    : 'Inspect a player or use a once-per-game absolute abduction, silencing the target from all actions.'}
                </Text>
                <View style={styles.targetGrid}>
                  {alivePlayers
                    .filter((p) => p.id !== myPlayerId)
                    .map((target) => {
                      const isSelected = selectedTarget === target.id;
                      const wifeRes = gameState.don_wife_results?.[target.id];
                      return (
                        <TouchableOpacity
                          key={target.id}
                          style={[
                            styles.targetBtn,
                            isSelected && { borderColor: '#f43f5e', backgroundColor: 'rgba(244, 63, 94, 0.2)' },
                          ]}
                          onPress={() => {
                            setSelectedTarget(target.id);
                            sendAction('night_action', { action_type: 'check', target_id: target.id });
                          }}
                        >
                          <Avatar name={target.nickname} color={target.avatar_color} size={40} />
                          <Text style={styles.targetName}>{target.nickname}</Text>
                          {wifeRes ? (
                            <Text style={[styles.investigationResult, { color: '#f43f5e' }]}>{wifeRes}</Text>
                          ) : isSelected ? (
                            <Text style={[styles.selectedTag, { color: '#f43f5e' }]}>{isRu ? 'ПРОВЕРЕНО' : 'INSPECTED'}</Text>
                          ) : null}
                        </TouchableOpacity>
                      );
                    })}
                </View>
                {!gameState.don_wife_silence_used && selectedTarget && (
                  <TouchableOpacity
                    style={[styles.switchTeamSmallBtn, { backgroundColor: '#be123c', marginTop: 12 }]}
                    onPress={() => {
                      sendAction('night_action', { action_type: 'silence', target_id: selectedTarget });
                      Alert.alert(
                        isRu ? 'Похищение!' : 'Abduction!',
                        isRu ? 'Цель абсолютно заглушена и лишена всех действий.' : 'Target is silenced and stripped of all actions.'
                      );
                    }}
                  >
                    <FontAwesome5 name="user-slash" size={14} color="#ffffff" />
                    <Text style={styles.switchTeamSmallBtnText}>
                      {isRu ? 'ИСПОЛЬЗОВАТЬ ПОХИЩЕНИЕ (1 РАЗ ЗА ИГРУ)' : 'USE ABDUCTION (ONCE PER GAME)'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {/* 7. HOBO (Бомж) */}
            {isAlive && gameState.my_role === 'hobo' && (
              <View style={styles.actionCard}>
                <Text style={[styles.actionPrompt, { color: '#d97706' }]}>
                  {isRu ? 'БОМЖ: ЗАЙТИ В ДОМ ЗА МЕЛОЧЬЮ (СВИДЕТЕЛЬ)' : 'HOBO: SNOOP ON HOUSE (WITNESS)'}
                </Text>
                <Text style={styles.docRules}>
                  {isRu
                    ? 'Наведайтесь к жителю и выясните, кто приходил к нему этой ночью. Нельзя навещать одного игрока 2 раза подряд.'
                    : 'Visit a resident to see who visited them tonight. Cannot visit the same player two nights in a row.'}
                </Text>
                {gameState.hobo_result && (
                  <View style={[styles.donTargetIndicator, { borderColor: '#d97706', backgroundColor: 'rgba(217, 119, 6, 0.15)', marginBottom: 12 }]}>
                    <Text style={[styles.donTargetIndicatorText, { color: '#f59e0b' }]}>
                      {isRu ? '👁️ Наблюдение: ' : '👁️ Observation: '}{gameState.hobo_result}
                    </Text>
                  </View>
                )}
                <View style={styles.targetGrid}>
                  {alivePlayers
                    .filter((p) => p.id !== myPlayerId)
                    .map((target) => {
                      const isSelected = selectedTarget === target.id;
                      const isLastTarget = target.id === gameState.last_hobo_target;
                      return (
                        <TouchableOpacity
                          key={target.id}
                          disabled={isLastTarget}
                          style={[
                            styles.targetBtn,
                            isSelected && { borderColor: '#d97706', backgroundColor: 'rgba(217, 119, 6, 0.2)' },
                            isLastTarget && { opacity: 0.35 },
                          ]}
                          onPress={() => {
                            setSelectedTarget(target.id);
                            sendAction('night_action', { target_id: target.id });
                          }}
                        >
                          <Avatar name={target.nickname} color={target.avatar_color} size={40} />
                          <Text style={styles.targetName}>{target.nickname}</Text>
                          {isLastTarget ? (
                            <Text style={styles.disabledReason}>{isRu ? 'Заходили прошлую ночь' : 'Visited last night'}</Text>
                          ) : isSelected ? (
                            <Text style={[styles.selectedTag, { color: '#d97706' }]}>{isRu ? 'НАБЛЮДАТЬ' : 'OBSERVE'}</Text>
                          ) : null}
                        </TouchableOpacity>
                      );
                    })}
                </View>
              </View>
            )}

            {/* 8. BODYGUARD (Телохранитель) */}
            {isAlive && gameState.my_role === 'bodyguard' && (
              <View style={styles.actionCard}>
                <Text style={[styles.actionPrompt, { color: '#0284c7' }]}>
                  {isRu ? 'ТЕЛОХРАНИТЕЛЬ: ОХРАНА МИРНОГО ЖИТЕЛЯ' : 'BODYGUARD: GUARD CITIZEN'}
                </Text>
                <Text style={styles.docRules}>
                  {isRu
                    ? 'Выберите игрока для ночной защиты. Если на него нападут, вы спасете его ценой собственной жизни!'
                    : 'Choose a player to guard at night. If attacked, you sacrifice your life to save theirs!'}
                </Text>
                <View style={styles.targetGrid}>
                  {alivePlayers
                    .filter((p) => p.id !== myPlayerId)
                    .map((target) => {
                      const isSelected = selectedTarget === target.id;
                      return (
                        <TouchableOpacity
                          key={target.id}
                          style={[
                            styles.targetBtn,
                            isSelected && { borderColor: '#0284c7', backgroundColor: 'rgba(2, 132, 199, 0.2)' },
                          ]}
                          onPress={() => {
                            setSelectedTarget(target.id);
                            sendAction('night_action', { target_id: target.id });
                          }}
                        >
                          <Avatar name={target.nickname} color={target.avatar_color} size={40} />
                          <Text style={styles.targetName}>{target.nickname}</Text>
                          {isSelected && <Text style={[styles.selectedTag, { color: '#0284c7' }]}>{isRu ? 'ПОД ОХРАНОЙ' : 'GUARDED'}</Text>}
                        </TouchableOpacity>
                      );
                    })}
                </View>
              </View>
            )}

            {/* 9. PAPARAZZI (Папарации) */}
            {isAlive && gameState.my_role === 'paparazzi' && (
              <View style={styles.actionCard}>
                <Text style={[styles.actionPrompt, { color: '#a855f7' }]}>
                  {isRu ? 'ПАПАРАЦИИ: СЛЕЖКА НА КАМЕРУ' : 'PAPARAZZI: CAMERA SURVEILLANCE'}
                </Text>
                <Text style={styles.docRules}>
                  {isRu
                    ? 'Проследите за жителем города и узнайте, совершил ли он убийство этой ночью. Нельзя следить 2 ночи подряд.'
                    : 'Stalk a citizen to see if they committed a murder tonight. Cannot stalk two nights in a row.'}
                </Text>
                {gameState.paparazzi_result && (
                  <View style={[styles.donTargetIndicator, { borderColor: '#a855f7', backgroundColor: 'rgba(168, 85, 247, 0.15)', marginBottom: 12 }]}>
                    <Text style={[styles.donTargetIndicatorText, { color: '#c084fc' }]}>
                      {isRu ? '📷 Фотоулика: ' : '📷 Photo Clue: '}{gameState.paparazzi_result}
                    </Text>
                  </View>
                )}
                <View style={styles.targetGrid}>
                  {alivePlayers
                    .filter((p) => p.id !== myPlayerId)
                    .map((target) => {
                      const isSelected = selectedTarget === target.id;
                      const isLastTarget = target.id === gameState.last_paparazzi_target;
                      return (
                        <TouchableOpacity
                          key={target.id}
                          disabled={isLastTarget}
                          style={[
                            styles.targetBtn,
                            isSelected && { borderColor: '#a855f7', backgroundColor: 'rgba(168, 85, 247, 0.2)' },
                            isLastTarget && { opacity: 0.35 },
                          ]}
                          onPress={() => {
                            setSelectedTarget(target.id);
                            sendAction('night_action', { target_id: target.id });
                          }}
                        >
                          <Avatar name={target.nickname} color={target.avatar_color} size={40} />
                          <Text style={styles.targetName}>{target.nickname}</Text>
                          {isLastTarget ? (
                            <Text style={styles.disabledReason}>{isRu ? 'Следили прошлую ночь' : 'Stalked last night'}</Text>
                          ) : isSelected ? (
                            <Text style={[styles.selectedTag, { color: '#a855f7' }]}>{isRu ? 'СЛЕЖКА' : 'STALK'}</Text>
                          ) : null}
                        </TouchableOpacity>
                      );
                    })}
                </View>
              </View>
            )}

            {/* 10. MANIAC (Маньяк) */}
            {isAlive && gameState.my_role === 'maniac' && (
              <View style={styles.actionCard}>
                <Text style={[styles.actionPrompt, { color: '#ef4444' }]}>
                  {isRu ? 'МАНЬЯК: КРОВОЖАДНАЯ РАСПРАВА' : 'MANIAC: BLOODY SLAUGHTER'}
                </Text>
                <Text style={styles.docRules}>
                  {isRu
                    ? 'Убейте любого жителя города. Ваша цель — уничтожить все фракции и остаться единственным выжившим!'
                    : 'Eliminate any resident. Your goal is to defeat all factions and be the last survivor!'}
                </Text>
                <View style={styles.targetGrid}>
                  {alivePlayers
                    .filter((p) => p.id !== myPlayerId)
                    .map((target) => {
                      const isSelected = selectedTarget === target.id;
                      const isLastTarget = target.id === gameState.last_maniac_target;
                      return (
                        <TouchableOpacity
                          key={target.id}
                          disabled={isLastTarget}
                          style={[
                            styles.targetBtn,
                            isSelected && { borderColor: '#ef4444', backgroundColor: 'rgba(239, 68, 68, 0.2)' },
                            isLastTarget && { opacity: 0.35 },
                          ]}
                          onPress={() => {
                            setSelectedTarget(target.id);
                            sendAction('night_action', { target_id: target.id });
                          }}
                        >
                          <Avatar name={target.nickname} color={target.avatar_color} size={40} />
                          <Text style={styles.targetName}>{target.nickname}</Text>
                          {isLastTarget ? (
                            <Text style={styles.disabledReason}>{isRu ? 'Жертва прошлой ночи' : "Last night's victim"}</Text>
                          ) : isSelected ? (
                            <Text style={[styles.selectedTag, { color: '#ef4444' }]}>{isRu ? 'ЦЕЛЬ ВЫБРАНА' : 'TARGET CHOSEN'}</Text>
                          ) : null}
                        </TouchableOpacity>
                      );
                    })}
                </View>
              </View>
            )}

            {/* 11. TERRORIST (Террорист) */}
            {isAlive && gameState.my_role === 'terrorist' && (
              <View style={styles.actionCard}>
                <Text style={[styles.actionPrompt, { color: '#f97316' }]}>
                  {isRu ? 'ТЕРРОРИСТ: МИНИРОВАНИЕ ИЛИ ДЕТОНАЦИЯ' : 'TERRORIST: PLANT BOMB OR DETONATE'}
                </Text>
                <Text style={styles.docRules}>
                  {isRu
                    ? `Закладывайте бомбы в домах ночью. В одну из ночей сдетонируйте все бомбы! Заложено бомб: ${gameState.terrorist_bombs_count || 0}. Победа при 3+ смертях!`
                    : `Plant bombs at night. On any night, detonate all planted bombs! Bombs planted: ${gameState.terrorist_bombs_count || 0}. Wins at 3+ kills!`}
                </Text>
                <View style={styles.targetGrid}>
                  {alivePlayers
                    .filter((p) => p.id !== myPlayerId)
                    .map((target) => {
                      const isSelected = selectedTarget === target.id;
                      const hasBomb = gameState.terrorist_bombs?.includes(target.id);
                      return (
                        <TouchableOpacity
                          key={target.id}
                          style={[
                            styles.targetBtn,
                            isSelected && { borderColor: '#f97316', backgroundColor: 'rgba(249, 115, 22, 0.2)' },
                            hasBomb && { borderColor: '#ef4444' },
                          ]}
                          onPress={() => {
                            setSelectedTarget(target.id);
                            sendAction('night_action', { action_type: 'plant', target_id: target.id });
                          }}
                        >
                          <Avatar name={target.nickname} color={target.avatar_color} size={40} />
                          <Text style={styles.targetName}>{target.nickname}</Text>
                          {hasBomb ? (
                            <Text style={[styles.selectedTag, { color: '#ef4444' }]}>{isRu ? '💣 БОМБА ЗАЛОЖЕНА' : '💣 BOMB PLANTED'}</Text>
                          ) : isSelected ? (
                            <Text style={[styles.selectedTag, { color: '#f97316' }]}>{isRu ? 'ЗАМИНИРОВАТЬ' : 'PLANT BOMB'}</Text>
                          ) : null}
                        </TouchableOpacity>
                      );
                    })}
                </View>
                {(gameState.terrorist_bombs_count || 0) > 0 && (
                  <TouchableOpacity
                    style={[styles.switchTeamSmallBtn, { backgroundColor: '#dc2626', marginTop: 14 }]}
                    onPress={() => {
                      Alert.alert(
                        isRu ? 'Детонация!' : 'Detonate!',
                        isRu ? 'Взорвать все заложенные бомбы из бункера?' : 'Detonate all planted bombs from the bunker?',
                        [
                          { text: isRu ? 'Отмена' : 'Cancel', style: 'cancel' },
                          {
                            text: isRu ? 'ДЕЙСТВОВАТЬ' : 'CONFIRM',
                            style: 'destructive',
                            onPress: () => sendAction('night_action', { action_type: 'detonate' }),
                          },
                        ]
                      );
                    }}
                  >
                    <FontAwesome5 name="radiation" size={14} color="#ffffff" />
                    <Text style={styles.switchTeamSmallBtnText}>
                      {isRu ? 'ПРОИЗВЕСТИ ДЕТОНАЦИЮ ИЗ БУНКЕРА' : 'DETONATE BOMBS FROM BUNKER'}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            )}

            {/* 12. BARTENDER (Бармен) */}
            {isAlive && gameState.my_role === 'bartender' && (
              <View style={styles.actionCard}>
                <Text style={[styles.actionPrompt, { color: '#06b6d4' }]}>
                  {isRu ? 'БАРМЕН: ОПОИТЬ ЖИТЕЛЯ ГОРОДА' : 'BARTENDER: GET CITIZEN DRUNK'}
                </Text>
                <Text style={styles.docRules}>
                  {isRu
                    ? 'Выберите жителя, которого опьяните. На дневном суде его голос будет перенаправлен на другого случайного кандидата!'
                    : 'Select a citizen to intoxicate. During the day court, their vote will be redirected to a random candidate!'}
                </Text>
                <View style={styles.targetGrid}>
                  {alivePlayers
                    .filter((p) => p.id !== myPlayerId)
                    .map((target) => {
                      const isSelected = selectedTarget === target.id;
                      return (
                        <TouchableOpacity
                          key={target.id}
                          style={[
                            styles.targetBtn,
                            isSelected && { borderColor: '#06b6d4', backgroundColor: 'rgba(6, 182, 212, 0.2)' },
                          ]}
                          onPress={() => {
                            setSelectedTarget(target.id);
                            sendAction('night_action', { target_id: target.id });
                          }}
                        >
                          <Avatar name={target.nickname} color={target.avatar_color} size={40} />
                          <Text style={styles.targetName}>{target.nickname}</Text>
                          {isSelected && (
                            <Text style={[styles.selectedTag, { color: '#06b6d4' }]}>
                              {isRu ? 'СПАИВАЕМ' : 'SERVE DRINK'}
                            </Text>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                </View>
              </View>
            )}

            {/* 13. JOURNALIST (Журналист) */}
            {isAlive && gameState.my_role === 'journalist' && (
              <View style={styles.actionCard}>
                <Text style={[styles.actionPrompt, { color: '#84cc16' }]}>
                  {isRu ? 'ЖУРНАЛИСТ: ИНТЕРВЬЮ ДЛЯ УТРЕННЕЙ ГАЗЕТЫ' : 'JOURNALIST: MORNING PAPER INTERVIEW'}
                </Text>
                <Text style={styles.docRules}>
                  {isRu
                    ? 'Посетите жителя города и узнайте список всех ролей, навещавших его этой ночью. Утром заметка будет опубликована в газете!'
                    : 'Visit a citizen to find out which roles visited them tonight. In the morning, an article will be published in the news!'}
                </Text>
                <View style={styles.targetGrid}>
                  {alivePlayers
                    .filter((p) => p.id !== myPlayerId)
                    .map((target) => {
                      const isSelected = selectedTarget === target.id;
                      return (
                        <TouchableOpacity
                          key={target.id}
                          style={[
                            styles.targetBtn,
                            isSelected && { borderColor: '#84cc16', backgroundColor: 'rgba(132, 204, 22, 0.2)' },
                          ]}
                          onPress={() => {
                            setSelectedTarget(target.id);
                            sendAction('night_action', { target_id: target.id });
                          }}
                        >
                          <Avatar name={target.nickname} color={target.avatar_color} size={40} />
                          <Text style={styles.targetName}>{target.nickname}</Text>
                          {isSelected && (
                            <Text style={[styles.selectedTag, { color: '#84cc16' }]}>
                              {isRu ? 'ИНТЕРВЬЮ' : 'INTERVIEW'}
                            </Text>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                </View>
              </View>
            )}

            {/* 14. PROFESSOR (Профессор) */}
            {isAlive && gameState.my_role === 'professor' && (
              <View style={styles.actionCard}>
                <Text style={[styles.actionPrompt, { color: '#8b5cf6' }]}>
                  {isRu ? 'ПРОФЕССОР: НАБОР СТУДЕНТОВ В УНИВЕРСИТЕТ' : 'PROFESSOR: UNIVERSITY ADMISSION'}
                </Text>
                <Text style={styles.docRules}>
                  {isRu
                    ? 'Ищите мирных жителей и читайте им лекции. Через 3 ночи обучения они станут Сержантами или Интернами!'
                    : 'Find peaceful citizens and teach them lectures. After 3 nights of training, they become Sergeants or Interns!'}
                </Text>
                <View style={styles.targetGrid}>
                  {alivePlayers
                    .filter((p) => p.id !== myPlayerId)
                    .map((target) => {
                      const isSelected = selectedTarget === target.id;
                      return (
                        <TouchableOpacity
                          key={target.id}
                          style={[
                            styles.targetBtn,
                            isSelected && { borderColor: '#8b5cf6', backgroundColor: 'rgba(139, 92, 246, 0.2)' },
                          ]}
                          onPress={() => {
                            setSelectedTarget(target.id);
                            sendAction('night_action', { target_id: target.id });
                          }}
                        >
                          <Avatar name={target.nickname} color={target.avatar_color} size={40} />
                          <Text style={styles.targetName}>{target.nickname}</Text>
                          {isSelected && (
                            <Text style={[styles.selectedTag, { color: '#8b5cf6' }]}>
                              {isRu ? 'ЛЕКЦИЯ' : 'LECTURE'}
                            </Text>
                          )}
                        </TouchableOpacity>
                      );
                    })}
                </View>
              </View>
            )}

            {/* 15. FAN (Фанат) */}
            {isAlive && gameState.my_role === 'fan' && (
              <View style={styles.actionCard}>
                <Text style={[styles.actionPrompt, { color: '#f97316' }]}>
                  {isRu
                    ? `ФАНАТ: ${gameState.fan_is_neutral ? 'МЕСТЬ ЗА ПОГИБШЕГО КУМИРА!' : 'ВЫБЕРИТЕ СВОЕГО КУМИРА'}`
                    : `FAN: ${gameState.fan_is_neutral ? 'AVENGE YOUR FALLEN IDOL!' : 'CHOOSE YOUR IDOL'}`}
                </Text>
                <Text style={styles.docRules}>
                  {gameState.fan_is_neutral
                    ? isRu
                      ? 'Твой кумир погиб! Теперь ты одиночка — убивай обидчиков или истреби всех!'
                      : 'Your idol has fallen! Now you are a rogue lone wolf — eliminate culprits or kill everyone!'
                    : isRu
                      ? 'Пока твой кумир жив, ты преданный мирный гражданин города.'
                      : 'As long as your idol is alive, you are a loyal citizen of the town.'}
                </Text>
                <View style={styles.targetGrid}>
                  {alivePlayers
                    .filter((p) => p.id !== myPlayerId)
                    .map((target) => {
                      const isSelected = selectedTarget === target.id;
                      const isIdol = target.id === gameState.fan_idol_id;
                      return (
                        <TouchableOpacity
                          key={target.id}
                          style={[
                            styles.targetBtn,
                            isSelected && { borderColor: '#f97316', backgroundColor: 'rgba(249, 115, 22, 0.2)' },
                            isIdol && { borderColor: '#fbbf24' },
                          ]}
                          onPress={() => {
                            setSelectedTarget(target.id);
                            sendAction('night_action', { target_id: target.id });
                          }}
                        >
                          <Avatar name={target.nickname} color={target.avatar_color} size={40} />
                          <Text style={styles.targetName}>{target.nickname}</Text>
                          {isIdol ? (
                            <Text style={[styles.selectedTag, { color: '#fbbf24' }]}>
                              {isRu ? '⭐ ВАШ КУМИР' : '⭐ YOUR IDOL'}
                            </Text>
                          ) : isSelected ? (
                            <Text style={[styles.selectedTag, { color: '#f97316' }]}>
                              {isRu ? 'ВЫБРАТЬ' : 'SELECT'}
                            </Text>
                          ) : null}
                        </TouchableOpacity>
                      );
                    })}
                </View>
              </View>
            )}

            {/* 16. SPY (Шпион) */}
            {isAlive && gameState.my_role === 'spy' && (
              <View style={styles.actionCard}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8, justifyContent: 'center' }}>
                  <FontAwesome5 name="user-secret" size={20} color="#6366f1" />
                  <Text style={[styles.actionPrompt, { color: '#6366f1', marginBottom: 0 }]}>
                    {isRu ? 'ШПИОН: ПРОСЛУШКА СИНДИКАТА МАФИИ' : 'SPY: MAFIA WIRETRAP'}
                  </Text>
                </View>
                <Text style={styles.docRules}>
                  {isRu
                    ? 'Вы внедрены в мафию. Вы слышите их голосовой чат TEAM и видите их ночной выбор цели!'
                    : 'You have infiltrated the Mafia. You hear their TEAM voice channel and see their target choice tonight!'}
                </Text>
                {gameState.mafia_votes && Object.keys(gameState.mafia_votes).length > 0 && (
                  <View style={[styles.donTargetIndicator, { borderColor: '#6366f1', backgroundColor: 'rgba(99, 102, 241, 0.15)', marginTop: 8 }]}>
                    <Text style={[styles.donTargetIndicatorText, { color: '#818cf8' }]}>
                      {isRu ? '📡 Перехваченный выбор мафии: ' : '📡 Intercepted Mafia target: '}
                      {Object.values(gameState.mafia_votes).map((tid) => gameState.players.find((p) => p.id === tid)?.nickname || (isRu ? 'Цель' : 'Target')).join(', ')}
                    </Text>
                  </View>
                )}
              </View>
            )}

            {/* 17. SERGEANT (Сержант) */}
            {isAlive && gameState.my_role === 'sergeant' && (
              <View style={styles.actionCard}>
                <FontAwesome5 name="user-shield" size={30} color="#2563eb" style={{ alignSelf: 'center', marginBottom: 8 }} />
                <Text style={[styles.actionPrompt, { color: '#2563eb', marginBottom: 4 }]}>
                  {isRu ? 'СЕРЖАНТ: ПОСТ НАБЛЮДЕНИЯ' : 'SERGEANT: WATCH POST'}
                </Text>
                <Text style={styles.docRules}>
                  {isRu
                    ? 'Вы помощник Комиссара. В случае его гибели вы немедленно займете его пост!'
                    : 'You are the Detective\'s assistant. If he dies, you will immediately take over his duties!'}
                </Text>
                {gameState.sheriff_results && Object.keys(gameState.sheriff_results).length > 0 && (
                  <View style={{ marginTop: 10 }}>
                    <Text style={[styles.subtext, { marginBottom: 6 }]}>
                      {isRu ? 'ОТЧЁТЫ ПРОВЕРОК КОМИССАРА:' : 'DETECTIVE INVESTIGATION LOGS:'}
                    </Text>
                    {Object.entries(gameState.sheriff_results).map(([pid, res]) => (
                      <Text key={pid} style={{ color: res.includes('BLACK') ? '#ef4444' : '#10b981', fontWeight: '700', fontSize: 12 }}>
                        🔍 {gameState.players.find((p) => p.id === pid)?.nickname || pid}: {res}
                      </Text>
                    ))}
                  </View>
                )}
              </View>
            )}

            {/* 18. KAMIKAZE (Смертник) */}
            {isAlive && gameState.my_role === 'kamikaze' && (
              <View style={styles.actionCard}>
                <FontAwesome5 name="skull-crossbones" size={30} color="#f43f5e" style={{ alignSelf: 'center', marginBottom: 8 }} />
                <Text style={[styles.actionPrompt, { color: '#f43f5e', marginBottom: 4 }]}>
                  {isRu ? 'СМЕРТНИК: ХЛАДНОКРОВНАЯ ЗАПАДНЯ' : 'KAMIKAZE: RETALIATION TRAP'}
                </Text>
                <Text style={styles.docRules}>
                  {isRu
                    ? 'Если на вас нападут этой ночью, нападающий погибнет вместе с вами в ответной схватке!'
                    : 'If anyone attacks you tonight, the attacker dies with you in a mutual fatal struggle!'}
                </Text>
              </View>
            )}

            {/* 19. PRESIDENT (Президент) */}
            {isAlive && gameState.my_role === 'president' && (
              <View style={styles.actionCard}>
                <FontAwesome5 name="landmark" size={30} color="#eab308" style={{ alignSelf: 'center', marginBottom: 8 }} />
                <Text style={[styles.actionPrompt, { color: '#eab308', marginBottom: 4 }]}>
                  {isRu ? 'ПРЕЗИДЕНТ: ГОРОДСКОЙ ПРАВИТЕЛЬ' : 'PRESIDENT: CITY RULER'}
                </Text>
                <Text style={styles.docRules}>
                  {isRu
                    ? 'Вас нельзя повесить на дневном голосовании! Ваш голос имеет двойную силу при голосовании.'
                    : 'You cannot be executed by day vote! Your vote counts double in all voting.'}
                </Text>
              </View>
            )}

            {/* 20. LUCKY (Счастливчик) */}
            {isAlive && gameState.my_role === 'lucky' && (
              <View style={styles.actionCard}>
                <FontAwesome5 name="dice" size={30} color="#14b8a6" style={{ alignSelf: 'center', marginBottom: 8 }} />
                <Text style={[styles.actionPrompt, { color: '#14b8a6', marginBottom: 4 }]}>
                  {isRu ? 'СЧАСТЛИВЧИК: РОДИЛСЯ В РУБАШКЕ' : 'LUCKY: BLESSED LIFE'}
                </Text>
                <Text style={styles.docRules}>
                  {isRu
                    ? 'При любом покушении ночью у вас есть 50% шанс выжить и продолжить борьбу за город!'
                    : 'When attacked at night, you have a 50% chance to survive and keep fighting!'}
                </Text>
              </View>
            )}

            {/* 21. SLEEPING ROLES (Мирные граждане, Студенты, Интерны, Самоубийца) */}
            {isAlive && ['civilian', 'suicide', 'jester', 'student', 'intern'].includes(gameState.my_role) && (
              <View style={styles.actionCard}>
                <FontAwesome5 name="bed" size={32} color="#64748b" style={{ alignSelf: 'center', marginBottom: 12 }} />
                <Text style={styles.sleepingTitle}>
                  {isRu ? 'Вы мирно спите...' : 'You are peacefully asleep...'}
                </Text>
                <Text style={styles.sleepingDesc}>
                  {gameState.my_role === 'suicide' || gameState.my_role === 'jester'
                    ? isRu
                      ? 'Спите и продумывайте подозрительное поведение на завтра, чтобы город решил повесить именно вас!'
                      : 'Rest and plan suspicious behavior for tomorrow so the town chooses to execute you!'
                    : gameState.my_role === 'student'
                    ? isRu
                      ? 'Вы учитесь в университете Профессора. Набирайтесь сил к дневным дебатам!'
                      : 'You study at the Professor\'s university. Gather your strength for day debates!'
                    : gameState.my_role === 'intern'
                    ? isRu
                      ? 'Вы проходите практику у Доктора. Готовьтесь при необходимости занять его место!'
                      : 'You are interning under the Doctor. Be ready to replace him if needed!'
                    : isRu
                      ? 'В городе идут ночные операции. Прислушивайтесь к шорохам и готовьте аргументы для утреннего суда!'
                      : 'Night operations are underway in town. Listen carefully and prepare arguments for morning court!'}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* ================= STEP 3: DAY ANNOUNCEMENT (15s) ================= */}
        {gameState.phase === 'day_announcement' && (
          <View style={styles.centerCard}>
            <LinearGradient
              colors={['rgba(153, 27, 27, 0.45)', 'rgba(30, 27, 75, 0.55)', 'rgba(13, 21, 39, 0.98)']}
              style={styles.morningReportGrad}
            >
              <View style={styles.morningHeaderRow}>
                <FontAwesome5 name="newspaper" size={28} color="#ef4444" />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.morningBadge}>
                    {isRu ? 'ЭКСТРЕННЫЙ ВЫПУСК' : 'BREAKING NEWS'}
                  </Text>
                  <Text style={styles.headlineLabel}>
                    {isRu ? 'УТРЕННЯЯ ГОРОДСКАЯ СВОДКА' : 'MORNING TOWN REPORT'}
                  </Text>
                </View>
              </View>
              <View style={styles.morningDivider} />
              <Text style={styles.headlineText}>{gameState.announcement}</Text>
            </LinearGradient>
          </View>
        )}

        {/* ================= STEP 4 & 9: LAST WORDS (NON-BLOCKING) ================= */}
        {(gameState.phase === 'last_word_night' || gameState.phase === 'last_word_day') && gameState.is_last_words_author && (
          <View style={styles.centerCard}>
            <MaterialCommunityIcons name="microphone-message" size={48} color="#f87171" style={{ marginBottom: 12 }} />
            <Text style={styles.headlineLabel}>
              {isRu ? 'ПОСЛЕДНЕЕ СЛОВО ПОГИБШЕГО' : "FALLEN PLAYER'S LAST WORDS"}
            </Text>

            <View style={styles.lastWordsAuthorBox}>
              <Text style={styles.lastWordsPrompt}>
                {isRu
                  ? 'Напишите свои подозрения или прощальное слово. Город увидит ваше сообщение прямо на экране!'
                  : 'Write down your suspicions or parting words. The town will see your message directly on screen!'}
              </Text>

              <TextInput
                style={styles.lastWordsInput}
                value={lastWordsDraft}
                onChangeText={setLastWordsDraft}
                placeholder={
                  isRu
                    ? 'Оставьте свои подозрения, улики или прощание...'
                    : 'Leave your suspicions, clues, or final farewell...'
                }
                placeholderTextColor="#64748b"
                multiline={true}
                numberOfLines={4}
                maxLength={250}
              />

              <View style={styles.lastWordsBtnRow}>
                <TouchableOpacity
                  style={styles.revealNowBtn}
                  onPress={() => handleSaveLastWords(true)}
                >
                  <Ionicons name="send" size={16} color="#ffffff" />
                  <Text style={styles.revealNowText}>
                    {isRu ? 'ОТПРАВИТЬ ГОРОДУ' : 'SEND TO TOWN'}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {/* ================= STEP 5: DAY DISCUSSION (20s) ================= */}
        {gameState.phase === 'day_discussion' && (
          <View>
            <View style={styles.discussionCard}>
              <FontAwesome5 name="comments" size={26} color="#f59e0b" />
              <Text style={styles.discussionTitle}>
                {isRu ? 'ДНЕВНЫЕ ДЕБАТЫ (20 СЕКУНД)' : 'DAY DEBATES (20 SECONDS)'}
              </Text>
              <Text style={styles.discussionDesc}>
                {isRu
                  ? 'Обсуждайте подозрения в голосовом и текстовом чате. Готовьте своих кандидатов на суд!'
                  : 'Discuss suspicions with players in voice & text chat. Prepare your nominations!'}
              </Text>
            </View>

            <Text style={styles.rosterTitle}>
              {isRu ? `ЖИВЫЕ ИГРОКИ (${alivePlayers.length})` : `LIVING PLAYERS (${alivePlayers.length})`}
            </Text>
            <View style={styles.targetGrid}>
              {alivePlayers.map((player) => (
                <View key={player.id} style={styles.playerCardStatic}>
                  <Avatar
                    name={player.nickname}
                    color={player.avatar_color}
                    size={44}
                    isSpeaking={voiceState.speakingPlayerIds.includes(player.id)}
                    isMutedLocally={voiceState.localMutedPlayerIds.includes(player.id)}
                  />
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Text style={styles.targetName}>{player.nickname}</Text>
                    <VoiceSpeakingWaves
                      isSpeaking={voiceState.speakingPlayerIds.includes(player.id)}
                      size="small"
                    />
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* ================= STEP 6: DAY VOTING (20s) ================= */}
        {gameState.phase === 'day_voting' && (
          <View>
            <Text style={styles.voteHeading}>
              {isRu ? 'ГОЛОСОВАНИЕ: ВЫДВИЖЕНИЕ ПОДОЗРЕВАЕМОГО' : 'VOTING: NOMINATE A SUSPECT'}
            </Text>
            <Text style={styles.voteSubheading}>
              {isRu
                ? 'Нажмите на кандидата, чтобы выставить его на суд (20с)'
                : 'Tap a candidate to nominate them for court (20s)'}
            </Text>

            {gameState.is_silenced && (
              <View style={[styles.donTargetIndicator, { borderColor: '#ef4444', backgroundColor: 'rgba(239, 68, 68, 0.2)', marginBottom: 12, padding: 12 }]}>
                <Text style={[styles.donTargetIndicatorText, { color: '#ef4444', fontSize: 13, textAlign: 'center' }]}>
                  {isRu
                    ? '🔇 ВЫ ЗАГЛУШЕНЫ (SILENCED)! Вас опоили снотворным или похитили — вы не можете голосовать сегодня.'
                    : '🔇 YOU ARE SILENCED! You were drugged or kidnapped — you cannot vote today.'}
                </Text>
              </View>
            )}

            {isAlive ? (
              <View style={styles.targetGrid}>
                {alivePlayers
                  .filter((target) => target.id !== myPlayerId)
                  .map((target) => {
                  const isSelected = selectedTarget === target.id;
                  const votesCount = Object.values(gameState.day_votes || {}).filter(
                    (tid) => tid === target.id
                  ).length;

                  return (
                    <TouchableOpacity
                      key={target.id}
                      disabled={gameState.is_silenced}
                      style={[
                        styles.voteTargetBtn,
                        isSelected && styles.voteTargetSelected,
                        gameState.is_silenced && { opacity: 0.4 },
                      ]}
                      onPress={() => {
                        setSelectedTarget(target.id);
                        sendAction('day_vote', { target_id: target.id });
                      }}
                    >
                      <Avatar
                        name={target.nickname}
                        color={target.avatar_color}
                        size={42}
                        isSpeaking={voiceState.speakingPlayerIds.includes(target.id)}
                        isMutedLocally={voiceState.localMutedPlayerIds.includes(target.id)}
                      />
                      <Text style={styles.targetName}>{target.nickname}</Text>
                      {votesCount > 0 && (
                        <View style={styles.voteBadge}>
                          <Text style={styles.voteBadgeText}>
                            {isRu ? `${votesCount} гол.` : `${votesCount} votes`}
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}

                {/* Skip vote */}
                <TouchableOpacity
                  style={[
                    styles.voteTargetBtn,
                    selectedTarget === 'skip' && styles.voteTargetSelected,
                  ]}
                  onPress={() => {
                    setSelectedTarget('skip');
                    sendAction('day_vote', { target_id: 'skip' });
                  }}
                >
                  <FontAwesome5 name="ban" size={22} color="#94a3b8" />
                  <Text style={styles.targetName}>
                    {isRu ? 'Воздержаться / Пропуск' : 'Abstain / Skip'}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.graveyardCard}>
                <Text style={styles.graveyardDesc}>
                  {isRu
                    ? 'Вы выбыли из игры и не можете голосовать в судебном процессе.'
                    : 'You have been eliminated and cannot vote in tribunal proceedings.'}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* ================= STEP 7: DEFENSE (20s) ================= */}
        {gameState.phase === 'day_defense' && (
          <View style={styles.centerCard}>
            <FontAwesome5 name="shield-alt" size={44} color="#eab308" style={{ marginBottom: 12 }} />
            <Text style={styles.headlineLabel}>
              {isRu ? 'ЗАЩИТНАЯ РЕЧЬ КАНДИДАТА (20 СЕКУНД)' : 'CANDIDATE DEFENSE (20 SECONDS)'}
            </Text>
            {gameState.current_defense_player_id && (
              <View style={{ alignItems: 'center', marginVertical: 10 }}>
                {(() => {
                  const defCandidate = gameState.players.find(
                    (p) => p.id === gameState.current_defense_player_id
                  );
                  return (
                    <>
                        <Avatar
                          name={defCandidate?.nickname || '?'}
                          color={defCandidate?.avatar_color || '#fbbf24'}
                          size={60}
                          isSpeaking={defCandidate ? voiceState.speakingPlayerIds.includes(defCandidate.id) : false}
                          isMutedLocally={defCandidate ? voiceState.localMutedPlayerIds.includes(defCandidate.id) : false}
                        />
                      <Text style={styles.defenseCandidateText}>
                        {isRu ? `Обвиняемый игрок: ${defCandidate?.nickname}` : `Accused Player: ${defCandidate?.nickname}`}
                      </Text>
                    </>
                  );
                })()}
              </View>
            )}
            <Text style={styles.sleepingDesc}>
              {isRu
                ? 'Выдвинутый игрок произносит защитную речь, чтобы убедить город в своей невиновности.'
                : 'The nominated player delivers their defense to persuade the city of their innocence.'}
            </Text>
          </View>
        )}

        {/* ================= STEP 8: REVOTE / VERDICT (10s) ================= */}
        {gameState.phase === 'day_revote' && (
          <View>
            <Text style={styles.voteHeading}>
              {isRu ? 'ФИНАЛЬНЫЙ ВЕРДИКТ: КАЗНЬ КАНДИДАТА' : 'FINAL VERDICT: CONFIRM EXECUTION'}
            </Text>
            <Text style={styles.voteSubheading}>
              {isRu
                ? 'Отдайте решающий голос по кандидату (10 секунд)'
                : 'Cast your decisive vote on the candidate (10 seconds)'}
            </Text>

            {gameState.is_silenced && (
              <View style={[styles.donTargetIndicator, { borderColor: '#ef4444', backgroundColor: 'rgba(239, 68, 68, 0.2)', marginBottom: 12, padding: 12 }]}>
                <Text style={[styles.donTargetIndicatorText, { color: '#ef4444', fontSize: 13, textAlign: 'center' }]}>
                  {isRu
                    ? '🔇 ВЫ ЗАГЛУШЕНЫ (SILENCED)! Вы не можете голосовать на финальном суде.'
                    : '🔇 YOU ARE SILENCED! You cannot vote in the final tribunal.'}
                </Text>
              </View>
            )}

            {isAlive && (
              <View style={styles.targetGrid}>
                {alivePlayers
                  .filter((target) => target.id !== myPlayerId)
                  .map((target) => {
                  const isSelected = selectedTarget === target.id;
                  const votesCount = Object.values(gameState.day_votes || {}).filter(
                    (tid) => tid === target.id
                  ).length;

                  return (
                    <TouchableOpacity
                      key={target.id}
                      disabled={gameState.is_silenced}
                      style={[
                        styles.voteTargetBtn,
                        isSelected && styles.voteTargetSelected,
                        gameState.is_silenced && { opacity: 0.4 },
                      ]}
                      onPress={() => {
                        setSelectedTarget(target.id);
                        sendAction('day_vote', { target_id: target.id });
                      }}
                    >
                      <Avatar name={target.nickname} color={target.avatar_color} size={42} />
                      <Text style={styles.targetName}>{target.nickname}</Text>
                      {votesCount > 0 && (
                        <View style={styles.voteBadge}>
                          <Text style={styles.voteBadgeText}>
                            {isRu ? `${votesCount} гол.` : `${votesCount} votes`}
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        )}

        {/* ================= STEP 10: GAME OVER (20s) ================= */}
        {gameState.phase === 'game_over' && (
          <View style={styles.centerCard}>
            {/* Rule 5: Personalized Win/Loss outcome for dead players */}
            {gameState.personal_outcome === 'lost_early' ? (
              <LinearGradient
                colors={['rgba(100, 116, 139, 0.35)', 'rgba(13, 21, 39, 0.95)']}
                style={styles.lostEarlyBanner}
              >
                <FontAwesome5 name="skull-crossbones" size={44} color="#f87171" style={{ marginBottom: 10 }} />
                <Text style={styles.lostEarlyTitle}>
                  {isRu ? 'ВЫ ВЫБЫЛИ РАНЬШЕ / ПОРАЖЕНИЕ' : 'YOU LOST / ELIMINATED EARLY'}
                </Text>
                <Text style={styles.lostEarlyDesc}>
                  {isRu
                    ? 'Вы выбыли по ходу матча и не дожили до финала. Победа засчитывается только выжившим игрокам!'
                    : 'You were eliminated during the match and did not survive until the finale. Victory is only awarded to surviving players!'}
                </Text>
              </LinearGradient>
            ) : gameState.personal_outcome === 'won' ? (
              <LinearGradient
                colors={['rgba(245, 158, 11, 0.35)', 'rgba(30, 27, 75, 0.6)', 'rgba(13, 21, 39, 0.98)']}
                style={styles.wonBanner}
              >
                <FontAwesome5 name="trophy" size={48} color="#fbbf24" style={{ marginBottom: 10 }} />
                <Text style={styles.wonTitle}>{isRu ? 'ПОБЕДА!' : 'VICTORY!'}</Text>
                <Text style={styles.wonDesc}>
                  {isRu
                    ? 'Вы дожили до финала и привели свою команду к триумфу!'
                    : 'You survived until the finale and led your team to triumph!'}
                </Text>
              </LinearGradient>
            ) : (
              <LinearGradient
                colors={['rgba(239, 68, 68, 0.35)', 'rgba(13, 21, 39, 0.98)']}
                style={styles.lostBanner}
              >
                <FontAwesome5 name="times-circle" size={48} color="#ef4444" style={{ marginBottom: 10 }} />
                <Text style={styles.lostTitle}>{isRu ? 'ПОРАЖЕНИЕ' : 'DEFEAT'}</Text>
                <Text style={styles.lostDesc}>
                  {isRu ? 'Ваша команда потерпела поражение в этом матче.' : 'Your team suffered defeat in this match.'}
                </Text>
              </LinearGradient>
            )}

            <Text style={styles.teamWinnerLabel}>
              {gameState.winner === 'mafia'
                ? (isRu ? 'Победа Черных (Мафия)' : 'Black Team (Mafia) Victory')
                : gameState.winner === 'jester'
                ? (isRu ? 'Самоубийца выиграл в одиночку' : 'The Jester Won Alone')
                : (isRu ? 'Победа Красных (Мирные)' : 'Red Team (Civilians) Victory')}
            </Text>

            {/* Complete Role Roster Reveal */}
            <Text style={[styles.rosterTitle, { marginTop: 18 }]}>
              {isRu ? 'ВСЕ РОЛИ РАСКРЫТЫ:' : 'ALL ROLES REVEALED:'}
            </Text>
            <View style={{ width: '100%', marginVertical: 8 }}>
              {gameState.players.map((p) => (
                <View key={p.id} style={styles.roleRevealRow}>
                  <Avatar name={p.nickname} color={p.avatar_color} size={36} isDead={!p.is_alive} />
                  <Text style={styles.revealName}>{p.nickname}</Text>
                  <RoleBadge role={p.role || 'civilian'} size="small" />
                </View>
              ))}
            </View>

            {isHost && (
              <TouchableOpacity style={styles.playAgainBtn} onPress={handleReturnToLobby}>
                <Text style={styles.playAgainText}>
                  {isRu ? 'ВЕРНУТЬСЯ В ЛОББИ' : 'RETURN TO LOBBY'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>

      {/* In-Game Voice HUD */}
      <View style={styles.voiceBarWrapper}>
        <InGameVoiceHUD
          myRole={gameState.my_role}
          onOpenModeration={() => setShowModerationModal(true)}
        />
      </View>

      {/* Voice Moderation & Player List Modal */}
      <VoiceModerationModal
        visible={showModerationModal}
        onClose={() => setShowModerationModal(false)}
        players={gameState.players}
        myPlayerId={myPlayerId}
        myRole={gameState.my_role}
      />

      {/* ================= CHAT MODAL (MAIN vs GRAVEYARD) ================= */}
      <Modal visible={showChatModal} animationType="slide" transparent={false}>
        <View style={styles.chatModal}>
          <View style={styles.chatHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <MaterialCommunityIcons
                name={isAlive ? 'chat-processing' : 'ghost'}
                size={22}
                color={isAlive ? '#38bdf8' : '#c084fc'}
              />
              <Text style={styles.chatTitle}>
                {isAlive
                  ? (isRu ? 'ОБЩИЙ ЧАТ (ЖИВЫЕ ИГРОКИ)' : 'MAIN CHAT (LIVING PLAYERS)')
                  : (isRu ? 'КЛАДБИЩЕНСКИЙ ЧАТ (ТОЛЬКО МЁРТВЫЕ)' : 'GRAVEYARD CHAT (DEAD ONLY)')}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setShowChatModal(false)}>
              <Ionicons name="close" size={24} color="#ffffff" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.chatMessages}>
            {gameState.chat_messages?.map((msg, index) => (
              <View
                key={index}
                style={[
                  styles.chatMsgItem,
                  msg.is_last_words && styles.lastWordsMsgItem,
                ]}
              >
                <Text
                  style={[
                    styles.chatSender,
                    {
                      color: msg.is_last_words
                        ? '#fbbf24'
                        : msg.is_ghost
                        ? '#c084fc'
                        : '#38bdf8',
                    },
                  ]}
                >
                  {msg.sender_name}:
                </Text>
                <Text style={styles.chatMsgText}>{msg.text}</Text>
              </View>
            ))}
            {(!gameState.chat_messages || gameState.chat_messages.length === 0) && (
              <Text style={styles.noChatMsg}>
                {isAlive
                  ? (isRu ? 'Пока нет сообщений. Напишите в чат, чтобы обсудить подозреваемых!' : 'No messages yet. Send a message to discuss suspects!')
                  : (isRu ? 'Духи павших собираются здесь.' : 'Fallen spirits gather here.')}
              </Text>
            )}
          </ScrollView>

          <View style={styles.chatInputRow}>
            <TextInput
              style={styles.chatTextInput}
              value={chatInput}
              onChangeText={setChatInput}
              placeholder={
                isAlive
                  ? (isRu ? 'Сообщение живым игрокам...' : 'Message living players...')
                  : (isRu ? 'Сообщение павшим духам...' : 'Message fellow spirits...')
              }
              placeholderTextColor="#64748b"
            />
            <TouchableOpacity style={styles.chatSendBtn} onPress={handleSendChat}>
              <Ionicons name="send" size={17} color="#ffffff" />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#060b14',
    paddingTop: 45,
  },
  ambientTopGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 240,
  },
  topHud: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#0a0f1d',
    borderBottomWidth: 1.5,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  phaseInfo: {
    flex: 1,
  },
  phaseStep: {
    color: '#64748b',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  phaseTitle: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(251, 191, 36, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.3)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
    marginHorizontal: 8,
  },
  timerText: {
    color: '#fbbf24',
    fontSize: 13,
    fontWeight: '800',
  },
  chatToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(192, 132, 252, 0.12)',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: 'rgba(192, 132, 252, 0.35)',
  },
  chatToggleText: {
    color: '#c084fc',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 60,
  },
  centerCard: {
    backgroundColor: '#0d1527',
    borderRadius: 22,
    padding: 22,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 4,
  },
  subtext: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  autoAdvanceHint: {
    color: '#64748b',
    fontSize: 12,
    marginTop: 12,
  },
  teammatesBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    borderRadius: 14,
    padding: 14,
    width: '100%',
    marginVertical: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  teammatesTitle: {
    color: '#ef4444',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1,
    marginBottom: 4,
  },
  teammateName: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  mafiaVoiceCallout: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
    borderWidth: 1.5,
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  mafiaVoiceCalloutTitle: {
    color: '#ef4444',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  mafiaVoiceCalloutDesc: {
    color: '#cbd5e1',
    fontSize: 11,
    lineHeight: 16,
    marginBottom: 8,
  },
  switchTeamBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ef4444',
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
    shadowColor: '#ef4444',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  switchTeamBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  teamActiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#10b981',
    gap: 6,
  },
  teamActiveBadgeText: {
    color: '#10b981',
    fontSize: 11,
    fontWeight: '800',
  },
  nightVoiceCallout: {
    backgroundColor: '#0d1527',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  nightVoiceCalloutTitle: {
    color: '#ef4444',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  nightVoiceCalloutDesc: {
    color: '#94a3b8',
    fontSize: 11,
    lineHeight: 16,
  },
  channelStatusPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  channelStatusTeam: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderColor: '#ef4444',
  },
  channelStatusAll: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderColor: '#10b981',
  },
  channelStatusText: {
    fontSize: 10,
    fontWeight: '900',
  },
  channelStatusTextTeam: {
    color: '#ef4444',
  },
  channelStatusTextAll: {
    color: '#10b981',
  },
  switchTeamSmallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ef4444',
    paddingVertical: 8,
    borderRadius: 10,
    marginTop: 8,
    gap: 6,
  },
  switchTeamSmallBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  donCrown: {
    fontSize: 16,
  },
  donSubtitle: {
    color: '#94a3b8',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 2,
    lineHeight: 16,
  },
  donTargetIndicator: {
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
    borderWidth: 1,
    borderColor: '#fbbf24',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 5,
    marginTop: 8,
  },
  donTargetIndicatorText: {
    color: '#fbbf24',
    fontSize: 11,
    fontWeight: '800',
  },
  targetBtnDonSelected: {
    borderColor: '#fbbf24',
    backgroundColor: 'rgba(251, 191, 36, 0.2)',
    shadowColor: '#fbbf24',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 6,
  },
  donTargetTag: {
    color: '#fbbf24',
    fontSize: 9,
    fontWeight: '900',
    marginTop: 4,
  },
  nightBanner: {
    backgroundColor: '#0d1527',
    borderRadius: 22,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(56, 189, 248, 0.35)',
    marginBottom: 16,
    shadowColor: '#38bdf8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 4,
  },
  nightBannerTitle: {
    color: '#38bdf8',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 1,
    marginTop: 6,
  },
  nightBannerDesc: {
    color: '#cbd5e1',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 17,
  },
  actionCard: {
    backgroundColor: '#0d1527',
    borderRadius: 22,
    padding: 18,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
  actionPrompt: {
    color: '#e2e8f0',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 12,
    textAlign: 'center',
  },
  docRules: {
    color: '#94a3b8',
    fontSize: 11,
    textAlign: 'center',
    marginBottom: 12,
  },
  targetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'space-between',
  },
  targetBtn: {
    width: '48%',
    backgroundColor: '#10172a',
    borderRadius: 18,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  targetBtnMafiaSelected: {
    borderColor: '#ef4444',
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    shadowColor: '#ef4444',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 6,
  },
  targetBtnDoctorSelected: {
    borderColor: '#10b981',
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    shadowColor: '#10b981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 6,
  },
  targetBtnSheriff: {
    borderColor: '#3b82f6',
    backgroundColor: 'rgba(59, 130, 246, 0.2)',
    shadowColor: '#3b82f6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 6,
  },
  targetName: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 6,
  },
  selectedTag: {
    color: '#fbbf24',
    fontSize: 10,
    fontWeight: '900',
    marginTop: 4,
  },
  disabledReason: {
    color: '#f87171',
    fontSize: 9,
    fontWeight: '700',
    marginTop: 4,
    textAlign: 'center',
  },
  investigatorActionBox: {
    backgroundColor: '#0a1020',
    borderRadius: 18,
    padding: 16,
    marginTop: 16,
    borderWidth: 1.5,
    borderColor: '#3b82f6',
    alignItems: 'center',
  },
  investigatorChoiceRow: {
    width: '100%',
    gap: 10,
    marginVertical: 12,
  },
  optionABtn: {
    backgroundColor: '#1d4ed8',
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    shadowColor: '#1d4ed8',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
  },
  optionBBtn: {
    backgroundColor: '#b91c1c',
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    shadowColor: '#b91c1c',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
  },
  optionBtnTitle: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  optionBtnDesc: {
    color: '#e2e8f0',
    fontSize: 11,
    marginTop: 2,
  },
  cancelSelectionBtn: {
    padding: 8,
  },
  cancelSelectionText: {
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '600',
  },
  donSearchBtn: {
    width: '48%',
    backgroundColor: '#10172a',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(251, 191, 36, 0.4)',
  },
  donSearchName: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
  },
  donSearchAction: {
    color: '#fbbf24',
    fontSize: 10,
    fontWeight: '800',
    marginTop: 4,
  },
  investigationResult: {
    fontSize: 11,
    fontWeight: '900',
    marginTop: 4,
    textAlign: 'center',
  },
  graveyardCard: {
    backgroundColor: 'rgba(192, 132, 252, 0.1)',
    borderRadius: 18,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(192, 132, 252, 0.4)',
    marginVertical: 10,
  },
  graveyardTitle: {
    color: '#c084fc',
    fontSize: 16,
    fontWeight: '900',
    marginTop: 4,
  },
  graveyardDesc: {
    color: '#e2e8f0',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 16,
  },
  sleepingTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  sleepingDesc: {
    color: '#94a3b8',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 17,
  },
  morningReportGrad: {
    padding: 18,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: 'rgba(239, 68, 68, 0.4)',
    borderLeftWidth: 5,
    borderLeftColor: '#ef4444',
    shadowColor: '#ef4444',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 8,
    width: '100%',
  },
  morningHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  morningBadge: {
    color: '#ef4444',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  morningDivider: {
    height: 1,
    backgroundColor: 'rgba(239, 68, 68, 0.25)',
    marginVertical: 10,
  },
  headlineSub: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '600',
  },
  headlineLabel: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  headlineText: {
    color: '#f8fafc',
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 22,
  },
  lastWordsAuthorBox: {
    width: '100%',
    marginTop: 10,
  },
  lastWordsPrompt: {
    color: '#e2e8f0',
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 10,
    lineHeight: 17,
  },
  lastWordsInput: {
    backgroundColor: '#0a1020',
    borderRadius: 14,
    padding: 14,
    color: '#ffffff',
    fontSize: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(56, 189, 248, 0.3)',
    textAlignVertical: 'top',
    minHeight: 85,
  },
  lastWordsBtnRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  saveDraftBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#10172a',
    borderRadius: 14,
    paddingVertical: 13,
    borderWidth: 1.5,
    borderColor: '#38bdf8',
  },
  saveDraftText: {
    color: '#38bdf8',
    fontSize: 12,
    fontWeight: '800',
  },
  revealNowBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#dc2626',
    borderRadius: 14,
    paddingVertical: 13,
    shadowColor: '#dc2626',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
  },
  revealNowText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '900',
  },
  lastWordsWaitingBox: {
    backgroundColor: 'rgba(251, 191, 36, 0.1)',
    borderRadius: 18,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(251, 191, 36, 0.4)',
    marginTop: 12,
    width: '100%',
  },
  lastWordsWaitingTitle: {
    color: '#fbbf24',
    fontSize: 15,
    fontWeight: '900',
    textAlign: 'center',
  },
  lastWordsWaitingDesc: {
    color: '#cbd5e1',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 17,
  },
  discussionCard: {
    backgroundColor: '#0d1527',
    borderRadius: 22,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(245, 158, 11, 0.35)',
    marginBottom: 16,
    shadowColor: '#f59e0b',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 4,
  },
  discussionTitle: {
    color: '#f59e0b',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.5,
    marginTop: 6,
  },
  discussionDesc: {
    color: '#cbd5e1',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 17,
  },
  defenseCandidateText: {
    color: '#fbbf24',
    fontSize: 18,
    fontWeight: '900',
    marginVertical: 8,
  },
  rosterTitle: {
    color: '#64748b',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
    marginBottom: 10,
  },
  playerCardStatic: {
    width: '48%',
    backgroundColor: '#0d1527',
    borderRadius: 18,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  voteHeading: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  voteSubheading: {
    color: '#94a3b8',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 16,
  },
  voteTargetBtn: {
    width: '48%',
    backgroundColor: '#10172a',
    borderRadius: 18,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.07)',
  },
  voteTargetSelected: {
    borderColor: '#ec4899',
    backgroundColor: 'rgba(236, 72, 153, 0.2)',
    shadowColor: '#ec4899',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 6,
  },
  voteBadge: {
    backgroundColor: '#ec4899',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 3,
    marginTop: 6,
  },
  voteBadgeText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
  },
  lostEarlyBanner: {
    borderRadius: 22,
    overflow: 'hidden',
    padding: 22,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#f87171',
    width: '100%',
  },
  lostEarlyTitle: {
    color: '#f87171',
    fontSize: 18,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 1,
  },
  lostEarlyDesc: {
    color: '#cbd5e1',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  wonBanner: {
    borderRadius: 24,
    overflow: 'hidden',
    padding: 24,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#fbbf24',
    width: '100%',
    shadowColor: '#fbbf24',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 8,
  },
  wonTitle: {
    color: '#fbbf24',
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: 1,
  },
  wonDesc: {
    color: '#cbd5e1',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
  },
  lostBanner: {
    borderRadius: 24,
    overflow: 'hidden',
    padding: 24,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#ef4444',
    width: '100%',
    shadowColor: '#ef4444',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 8,
  },
  lostTitle: {
    color: '#ef4444',
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: 1,
  },
  lostDesc: {
    color: '#cbd5e1',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
  },
  teamWinnerLabel: {
    color: '#fbbf24',
    fontSize: 16,
    fontWeight: '800',
    marginTop: 14,
  },
  roleRevealRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0d1527',
    borderRadius: 14,
    padding: 12,
    marginVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  revealName: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
    marginLeft: 10,
  },
  playAgainBtn: {
    backgroundColor: '#10b981',
    borderRadius: 18,
    paddingVertical: 16,
    paddingHorizontal: 28,
    marginTop: 18,
    shadowColor: '#10b981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 10,
    elevation: 6,
  },
  playAgainText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1,
  },
  chatModal: {
    flex: 1,
    backgroundColor: '#060b14',
    paddingTop: 50,
  },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1.5,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
    backgroundColor: '#0a0f1d',
  },
  chatTitle: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  chatMessages: {
    flex: 1,
    padding: 16,
  },
  chatMsgItem: {
    backgroundColor: '#0d1527',
    borderRadius: 14,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  lastWordsMsgItem: {
    backgroundColor: 'rgba(251, 191, 36, 0.12)',
    borderLeftWidth: 3,
    borderLeftColor: '#fbbf24',
    borderColor: 'rgba(251, 191, 36, 0.25)',
  },
  chatSender: {
    fontSize: 11,
    fontWeight: '800',
    marginBottom: 2,
  },
  chatMsgText: {
    color: '#ffffff',
    fontSize: 13,
  },
  noChatMsg: {
    color: '#64748b',
    fontSize: 13,
    textAlign: 'center',
    marginTop: 40,
  },
  chatInputRow: {
    flexDirection: 'row',
    padding: 14,
    backgroundColor: '#0a0f1d',
    borderTopWidth: 1.5,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
    gap: 10,
  },
  chatTextInput: {
    flex: 1,
    backgroundColor: '#10172a',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: '#ffffff',
    fontSize: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  chatSendBtn: {
    backgroundColor: '#0284c7',
    borderRadius: 14,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0284c7',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
  },
  voiceBarWrapper: {
    paddingHorizontal: 14,
    paddingBottom: 8,
    backgroundColor: '#060b14',
  },
  investigatorLockedBox: {
    backgroundColor: '#0a1020',
    borderRadius: 18,
    padding: 18,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#10b981',
    marginVertical: 4,
    shadowColor: '#10b981',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
  },
  investigatorLockedTitle: {
    color: '#10b981',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1,
    marginTop: 4,
  },
  lockedTargetText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 4,
  },
  lockedDetailDesc: {
    color: '#fca5a5',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 15,
  },
  lockedResultBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 8,
    fontWeight: '900',
    fontSize: 12,
    marginTop: 6,
    overflow: 'hidden',
  },
  lockedFooterHint: {
    color: '#64748b',
    fontSize: 11,
    fontStyle: 'italic',
    marginTop: 10,
  },
  hudLeaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 10,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  hudLeaveText: {
    color: '#ef4444',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  floatingToastOverlay: {
    position: 'absolute',
    top: 110,
    left: 16,
    right: 16,
    zIndex: 9999,
    elevation: 10,
  },
  floatingToastCard: {
    borderRadius: 18,
    padding: 14,
    borderWidth: 1.5,
    borderColor: '#ef4444',
    shadowColor: '#ef4444',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 14,
  },
  floatingToastHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  floatingToastBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(251, 191, 36, 0.18)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  floatingToastBadgeText: {
    color: '#fbbf24',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  floatingToastAuthor: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
  },
  floatingToastText: {
    color: '#f8fafc',
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
    fontStyle: 'italic',
  },
  deadComposerBox: {
    borderRadius: 18,
    overflow: 'hidden',
    marginBottom: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(239, 68, 68, 0.4)',
  },
  deadComposerGrad: {
    padding: 14,
  },
  deadComposerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  deadComposerTitle: {
    color: '#fbbf24',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  deadComposerSub: {
    color: '#cbd5e1',
    fontSize: 11,
    lineHeight: 15,
    marginBottom: 10,
  },
  deadComposerInput: {
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 12,
    color: '#ffffff',
    padding: 10,
    fontSize: 12,
    minHeight: 55,
    textAlignVertical: 'top',
    marginBottom: 10,
  },
  deadComposerSendBtn: {
    borderRadius: 12,
    overflow: 'hidden',
    alignSelf: 'flex-end',
  },
  deadComposerSendBtnGrad: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  deadComposerSendBtnText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
});
