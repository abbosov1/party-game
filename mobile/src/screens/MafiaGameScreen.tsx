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
import { MafiaGameState, Player, MafiaRole } from '../types';
import { Avatar } from '../components/Avatar';
import { RoleBadge } from '../components/RoleBadge';
import { wsService } from '../services/websocket';

interface MafiaGameScreenProps {
  gameState: MafiaGameState;
  myPlayerId: string;
  isHost: boolean;
}

export const MafiaGameScreen: React.FC<MafiaGameScreenProps> = ({
  gameState,
  myPlayerId,
  isHost,
}) => {
  const [selectedTarget, setSelectedTarget] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [showChatModal, setShowChatModal] = useState(false);
  const [lastPhase, setLastPhase] = useState<string>('');
  const [mutedPlayersForMe, setMutedPlayersForMe] = useState<Set<string>>(new Set());

  // Haptics on phase transition
  useEffect(() => {
    if (gameState.phase !== lastPhase) {
      setLastPhase(gameState.phase);
      setSelectedTarget(null);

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

  const sendAction = (action: string, payload: Record<string, any> = {}) => {
    wsService.send({
      type: 'game_action',
      action,
      payload,
    });
  };

  const handleToggleMic = () => {
    wsService.send({ type: 'toggle_mic' });
  };

  const handleToggleDeafen = () => {
    wsService.send({ type: 'toggle_deafen' });
  };

  const handleToggleMuteUser = (targetId: string) => {
    setMutedPlayersForMe((prev) => {
      const next = new Set(prev);
      if (next.has(targetId)) next.delete(targetId);
      else next.add(targetId);
      return next;
    });
  };

  const handleSendChat = () => {
    if (!chatInput.trim()) return;
    sendAction('send_chat', { message: chatInput.trim() });
    setChatInput('');
  };

  const handleSkipLastWord = () => {
    sendAction('skip_last_word');
  };

  const handleReturnToLobby = () => {
    wsService.send({ type: 'reset_game' });
  };

  const me = gameState.players.find((p) => p.id === myPlayerId);
  const isAlive = gameState.is_alive;
  const alivePlayers = gameState.players.filter((p) => p.is_alive);

  // Helper for Phase Headers and Subtitles
  const getPhaseMeta = () => {
    switch (gameState.phase) {
      case 'role_reveal':
        return {
          step: 'ШАГ 1',
          title: 'РАЗДАЧА РОЛЕЙ',
          color: '#6366f1',
          icon: 'eye',
          desc: 'Запомните свою роль и задачи на игру',
        };
      case 'night':
        return {
          step: 'ШАГ 2',
          title: 'НОЧНАЯ ФАЗА',
          color: '#38bdf8',
          icon: 'moon',
          desc: 'Параллельный выбор. Телефон держите экраном к себе.',
        };
      case 'day_announcement':
        return {
          step: 'ШАГ 3',
          title: 'УТРО И ИТОГИ НОЧИ',
          color: '#ef4444',
          icon: 'newspaper',
          desc: 'Сводка ночных происшествий в кампусе',
        };
      case 'last_word_night':
        return {
          step: 'ШАГ 4',
          title: 'ПОСЛЕДНЕЕ СЛОВО УБИТОГО',
          color: '#dc2626',
          icon: 'microphone',
          desc: 'Прощальная минута для погибшего ночью студента',
        };
      case 'day_discussion':
        return {
          step: 'ШАГ 5',
          title: 'ДНЕВНЫЕ ДЕБАТЫ',
          color: '#f59e0b',
          icon: 'comments',
          desc: 'Общее обсуждение. Ищите нестыковки в речах!',
        };
      case 'day_voting':
        return {
          step: 'ШАГ 6',
          title: 'ГОЛОСОВАНИЕ (ВЫБОР КАНДИДАТА)',
          color: '#ec4899',
          icon: 'gavel',
          desc: 'Нажмите на подозрительного студента, чтобы выдвинуть на суд',
        };
      case 'day_defense':
        return {
          step: 'ШАГ 7',
          title: 'ОПРАВДАНИЯ КАНДИДАТА',
          color: '#eab308',
          icon: 'shield-alt',
          desc: 'Кандидат на исключение держит защитное слово',
        };
      case 'day_revote':
        return {
          step: 'ШАГ 8',
          title: 'КАЗНИТЬ ИЛИ НЕТ (ВЕРДИКТ)',
          color: '#b91c1c',
          icon: 'skull',
          desc: 'Финальный приговор студенческого суда',
        };
      case 'last_word_day':
        return {
          step: 'ШАГ 9',
          title: 'ПОСЛЕДНЕЕ СЛОВО КАЗНЕННОГО',
          color: '#7c3aed',
          icon: 'microphone-alt',
          desc: 'Исключенный студент прощается с городом',
        };
      case 'game_over':
        return {
          step: 'ШАГ 10',
          title: 'КОНЕЦ ИГРЫ',
          color: '#10b981',
          icon: 'trophy',
          desc: 'Итоги партии и раскрытие карт',
        };
      default:
        return {
          step: '',
          title: 'МАФИЯ',
          color: '#ffffff',
          icon: 'gamepad',
          desc: '',
        };
    }
  };

  const meta = getPhaseMeta();

  return (
    <View style={styles.container}>
      {/* 1. PERMANENT ROLE VISIBILITY (Rule 1) */}
      <RoleBadge role={gameState.my_role} size="banner" />

      {/* 2. Top Phase Info Bar & Audio Controls */}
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

        {/* Audio Quick Bar */}
        <View style={styles.hudAudio}>
          <TouchableOpacity
            style={[styles.hudAudioBtn, me?.mic_muted && styles.hudAudioBtnMuted]}
            onPress={handleToggleMic}
            disabled={!isAlive} // Dead are auto-muted for living
          >
            <Ionicons
              name={!isAlive || me?.mic_muted ? 'mic-off' : 'mic'}
              size={16}
              color={!isAlive || me?.mic_muted ? '#f87171' : '#4ade80'}
            />
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.hudAudioBtn, me?.deafened && styles.hudAudioBtnMuted]}
            onPress={handleToggleDeafen}
          >
            <Ionicons
              name={me?.deafened ? 'volume-mute' : 'volume-high'}
              size={16}
              color={me?.deafened ? '#f87171' : '#38bdf8'}
            />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.chatToggleBtn}
            onPress={() => setShowChatModal(true)}
          >
            <Ionicons name="chatbubbles" size={16} color="#c084fc" />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* ================= STEP 1: ROLE REVEAL (10s) ================= */}
        {gameState.phase === 'role_reveal' && (
          <View style={styles.centerCard}>
            <Text style={styles.subtext}>РАЗДАЧА РОЛЕЙ (10 СЕКУНД)</Text>
            <RoleBadge role={gameState.my_role} size="large" showDescription={true} />

            {/* Show Mafia Teammates to each other */}
            {(gameState.my_role === 'mafia' || gameState.my_role === 'don') && (
              <View style={styles.teammatesBox}>
                <Text style={styles.teammatesTitle}>ВАША ЧЕРНАЯ КОМАНДА:</Text>
                {gameState.players
                  .filter((p) => (p.role === 'mafia' || p.role === 'don') && p.id !== myPlayerId)
                  .map((t) => (
                    <Text key={t.id} style={styles.teammateName}>
                      🕵️ {t.nickname} ({t.role === 'don' ? 'Дон' : 'Мафия'})
                    </Text>
                  ))}
                {gameState.players.filter((p) => (p.role === 'mafia' || p.role === 'don') && p.id !== myPlayerId).length === 0 && (
                  <Text style={styles.teammateName}>Вы — единственный представитель мафии!</Text>
                )}
              </View>
            )}
            <Text style={styles.autoAdvanceHint}>Игра начнется автоматически через {gameState.time_left} сек...</Text>
          </View>
        )}

        {/* ================= STEP 2: NIGHT PHASE (20s) ================= */}
        {gameState.phase === 'night' && (
          <View>
            <View style={styles.nightBanner}>
              <FontAwesome5 name="moon" size={26} color="#38bdf8" />
              <Text style={styles.nightBannerTitle}>ГОРОД ЗАСЫПАЕТ...</Text>
              <Text style={styles.nightBannerDesc}>
                Все активные роли делают выбор одновременно прямо на экране.
              </Text>
            </View>

            {/* If player is dead */}
            {!isAlive && (
              <View style={styles.graveyardCard}>
                <MaterialCommunityIcons name="ghost" size={28} color="#c084fc" />
                <Text style={styles.graveyardTitle}>Вы в загробном мире</Text>
                <Text style={styles.graveyardDesc}>
                  Живые игроки вас не слышат. Общайтесь в чате усопших!
                </Text>
              </View>
            )}

            {/* 1. MAFIA or DON: Choose kill target */}
            {isAlive && (gameState.my_role === 'mafia' || gameState.my_role === 'don') && (
              <View style={styles.actionCard}>
                <Text style={styles.actionPrompt}>ВЫСТРЕЛ МАФИИ (ВЫБЕРИТЕ ЖЕРТВУ):</Text>
                <View style={styles.targetGrid}>
                  {alivePlayers
                    .filter((p) => p.role !== 'mafia' && p.role !== 'don')
                    .map((target) => {
                      const isSelected = selectedTarget === target.id;
                      return (
                        <TouchableOpacity
                          key={target.id}
                          style={[styles.targetBtn, isSelected && styles.targetBtnMafiaSelected]}
                          onPress={() => {
                            setSelectedTarget(target.id);
                            sendAction('night_action', { action_type: 'kill', target_id: target.id });
                          }}
                        >
                          <Avatar name={target.nickname} color={target.avatar_color} size={40} />
                          <Text style={styles.targetName}>{target.nickname}</Text>
                          {isSelected && <Text style={styles.selectedTag}>ЦЕЛЬ ВЫСТРЕЛА</Text>}
                        </TouchableOpacity>
                      );
                    })}
                </View>

                {/* DON SPECIAL ACTION: Search for Sheriff */}
                {gameState.my_role === 'don' && (
                  <View style={{ marginTop: 16 }}>
                    <Text style={[styles.actionPrompt, { color: '#fbbf24' }]}>
                      ПОИСК ШЕРИФА (ОСОБОЕ ДЕЙСТВИЕ ДОНА):
                    </Text>
                    <View style={styles.targetGrid}>
                      {alivePlayers
                        .filter((p) => p.id !== myPlayerId)
                        .map((target) => {
                          const donRes = gameState.don_results?.[target.id];
                          return (
                            <TouchableOpacity
                              key={target.id}
                              style={styles.donSearchBtn}
                              onPress={() => {
                                sendAction('night_action', {
                                  action_type: 'don_search',
                                  target_id: target.id,
                                });
                              }}
                            >
                              <Text style={styles.donSearchName}>{target.nickname}</Text>
                              {donRes ? (
                                <Text
                                  style={[
                                    styles.investigationResult,
                                    { color: donRes === 'SHERIFF' ? '#10b981' : '#94a3b8' },
                                  ]}
                                >
                                  {donRes === 'SHERIFF' ? 'ШЕРИФ!' : 'НЕ ШЕРИФ'}
                                </Text>
                              ) : (
                                <Text style={styles.donSearchAction}>Проверить</Text>
                              )}
                            </TouchableOpacity>
                          );
                        })}
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* 2. SHERIFF (EXPANDED RULE 6: CHECK OR KILL!) */}
            {isAlive && gameState.my_role === 'sheriff' && (
              <View style={styles.actionCard}>
                <Text style={styles.actionPrompt}>ДЕЙСТВИЕ ШЕРИФА (ПРОВЕРКА ИЛИ ВЫСТРЕЛ):</Text>
                <View style={styles.targetGrid}>
                  {alivePlayers
                    .filter((p) => p.id !== myPlayerId)
                    .map((target) => {
                      const isSelected = selectedTarget === target.id;
                      const checkResult = gameState.sheriff_results?.[target.id];

                      return (
                        <View key={target.id} style={[styles.targetBtn, isSelected && styles.targetBtnSheriff]}>
                          <Avatar name={target.nickname} color={target.avatar_color} size={38} />
                          <Text style={styles.targetName}>{target.nickname}</Text>

                          {checkResult ? (
                            <Text
                              style={[
                                styles.investigationResult,
                                { color: checkResult === 'MAFIA' ? '#ef4444' : '#10b981' },
                              ]}
                            >
                              {checkResult === 'MAFIA' ? 'МАФИЯ (ЧЕРНЫЙ)' : 'МИРНЫЙ (КРАСНЫЙ)'}
                            </Text>
                          ) : (
                            <View style={styles.sheriffBtnRow}>
                              <TouchableOpacity
                                style={styles.sheriffCheckBtn}
                                onPress={() => {
                                  setSelectedTarget(target.id);
                                  sendAction('night_action', { action_type: 'check', target_id: target.id });
                                }}
                              >
                                <Ionicons name="search" size={13} color="#ffffff" />
                                <Text style={styles.sheriffBtnText}>ПРОВЕРИТЬ</Text>
                              </TouchableOpacity>

                              <TouchableOpacity
                                style={styles.sheriffKillBtn}
                                onPress={() => {
                                  Alert.alert(
                                    'Выстрел Шерифа',
                                    `Вы уверены, что хотите застрелить ${target.nickname}? Если ошибетесь, погибнет мирный!`,
                                    [
                                      { text: 'Отмена', style: 'cancel' },
                                      {
                                        text: 'СТРЕЛЯТЬ',
                                        style: 'destructive',
                                        onPress: () => {
                                          setSelectedTarget(target.id);
                                          sendAction('night_action', {
                                            action_type: 'kill',
                                            target_id: target.id,
                                          });
                                        },
                                      },
                                    ]
                                  );
                                }}
                              >
                                <FontAwesome5 name="crosshairs" size={12} color="#ffffff" />
                                <Text style={styles.sheriffBtnText}>ВЫСТРЕЛ</Text>
                              </TouchableOpacity>
                            </View>
                          )}
                        </View>
                      );
                    })}
                </View>
              </View>
            )}

            {/* 3. DOCTOR: Heals one player */}
            {isAlive && gameState.my_role === 'doctor' && (
              <View style={styles.actionCard}>
                <Text style={styles.actionPrompt}>ЛЕЧЕНИЕ ДОКТОРА:</Text>
                <Text style={styles.docRules}>
                  Себя можно лечить 1 раз за игру ({gameState.doctor_self_heals_used || 0}/1 использовано). Нельзя лечить одного и того же студента подряд.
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
                          (cannotHealSelf || isLastTarget) && { opacity: 0.4 },
                        ]}
                        onPress={() => {
                          setSelectedTarget(target.id);
                          sendAction('night_action', { action_type: 'heal', target_id: target.id });
                        }}
                      >
                        <Avatar name={target.nickname} color={target.avatar_color} size={40} />
                        <Text style={styles.targetName}>
                          {target.nickname} {isSelf && '(Вы)'}
                        </Text>
                        {isLastTarget ? (
                          <Text style={styles.disabledReason}>Лечили прошлой ночью</Text>
                        ) : cannotHealSelf ? (
                          <Text style={styles.disabledReason}>Лимит самолечения</Text>
                        ) : isSelected ? (
                          <Text style={styles.selectedTag}>ВЫЛЕЧЕН</Text>
                        ) : null}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* 4. CIVILIAN OR JESTER DURING NIGHT */}
            {isAlive && (gameState.my_role === 'civilian' || gameState.my_role === 'jester') && (
              <View style={styles.actionCard}>
                <FontAwesome5 name="bed" size={32} color="#64748b" style={{ alignSelf: 'center', marginBottom: 12 }} />
                <Text style={styles.sleepingTitle}>Вы мирно спите...</Text>
                <Text style={styles.sleepingDesc}>
                  Ночью происходят выстрелы и проверки. Прислушайтесь к шорохам и готовьте аргументы для утренних дебатов!
                </Text>
              </View>
            )}
          </View>
        )}

        {/* ================= STEP 3: DAY ANNOUNCEMENT (15s) ================= */}
        {gameState.phase === 'day_announcement' && (
          <View style={styles.centerCard}>
            <FontAwesome5 name="newspaper" size={48} color="#ef4444" style={{ marginBottom: 16 }} />
            <Text style={styles.headlineLabel}>УТРЕННЯЯ СВОДКА НОЧИ</Text>
            <Text style={styles.headlineText}>{gameState.announcement}</Text>
          </View>
        )}

        {/* ================= STEP 4: LAST WORD NIGHT (60s) ================= */}
        {gameState.phase === 'last_word_night' && (
          <View style={styles.centerCard}>
            <MaterialCommunityIcons name="microphone-message" size={48} color="#f87171" style={{ marginBottom: 12 }} />
            <Text style={styles.headlineLabel}>ПОСЛЕДНЕЕ СЛОВО УБИТОГО (60 СЕК)</Text>
            <Text style={styles.headlineText}>{gameState.announcement}</Text>

            {myPlayerId === gameState.night_casualty && (
              <TouchableOpacity style={styles.skipSpeechBtn} onPress={handleSkipLastWord}>
                <Ionicons name="play-skip-forward" size={16} color="#ffffff" />
                <Text style={styles.skipSpeechText}>ЗАВЕРШИТЬ РЕЧЬ ДОСРОЧНО</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* ================= STEP 5: DAY DISCUSSION (20s) ================= */}
        {gameState.phase === 'day_discussion' && (
          <View>
            <View style={styles.discussionCard}>
              <FontAwesome5 name="comments" size={26} color="#f59e0b" />
              <Text style={styles.discussionTitle}>ДНЕВНЫЕ ДЕБАТЫ (20 СЕКУНД)</Text>
              <Text style={styles.discussionDesc}>
                Студенты обсуждают подозрения в голосовом и текстовом чатах. Готовьтесь голосовать!
              </Text>
            </View>

            <Text style={styles.rosterTitle}>ЖИВЫЕ СТУДЕНТЫ ({alivePlayers.length})</Text>
            <View style={styles.targetGrid}>
              {alivePlayers.map((player) => {
                const isMutedByMe = mutedPlayersForMe.has(player.id);
                return (
                  <View key={player.id} style={styles.playerCardStatic}>
                    <Avatar
                      name={player.nickname}
                      color={player.avatar_color}
                      size={44}
                      micMuted={player.mic_muted}
                      deafened={player.deafened}
                    />
                    <Text style={styles.targetName}>{player.nickname}</Text>
                    {player.id !== myPlayerId && (
                      <TouchableOpacity
                        style={styles.muteUserBtn}
                        onPress={() => handleToggleMuteUser(player.id)}
                      >
                        <Ionicons
                          name={isMutedByMe ? 'volume-mute' : 'volume-high'}
                          size={14}
                          color={isMutedByMe ? '#f87171' : '#94a3b8'}
                        />
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        )}

        {/* ================= STEP 6: DAY VOTING (20s) ================= */}
        {gameState.phase === 'day_voting' && (
          <View>
            <Text style={styles.voteHeading}>ГОЛОСОВАНИЕ: ВЫБОР ПОДОЗРЕВАЕМОГО</Text>
            <Text style={styles.voteSubheading}>
              Нажмите на кандидата, чтобы отправить его на суд (20 сек)
            </Text>

            {isAlive ? (
              <View style={styles.targetGrid}>
                {alivePlayers.map((target) => {
                  const isSelected = selectedTarget === target.id;
                  const votesCount = Object.values(gameState.day_votes || {}).filter(
                    (tid) => tid === target.id
                  ).length;

                  return (
                    <TouchableOpacity
                      key={target.id}
                      style={[styles.voteTargetBtn, isSelected && styles.voteTargetSelected]}
                      onPress={() => {
                        setSelectedTarget(target.id);
                        sendAction('day_vote', { target_id: target.id });
                      }}
                    >
                      <Avatar name={target.nickname} color={target.avatar_color} size={42} />
                      <Text style={styles.targetName}>{target.nickname}</Text>
                      {votesCount > 0 && (
                        <View style={styles.voteBadge}>
                          <Text style={styles.voteBadgeText}>{votesCount} гол.</Text>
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
                  <Text style={styles.targetName}>Воздержаться</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View style={styles.graveyardCard}>
                <Text style={styles.graveyardDesc}>
                  Вы выбыли из игры и не можете голосовать.
                </Text>
              </View>
            )}
          </View>
        )}

        {/* ================= STEP 7: DEFENSE (20s) ================= */}
        {gameState.phase === 'day_defense' && (
          <View style={styles.centerCard}>
            <FontAwesome5 name="shield-alt" size={44} color="#eab308" style={{ marginBottom: 12 }} />
            <Text style={styles.headlineLabel}>ОПРАВДАНИЯ КАНДИДАТА (20 СЕК)</Text>
            {gameState.current_defense_player_id && (
              <Text style={styles.defenseCandidateText}>
                Защищается: {gameState.players.find((p) => p.id === gameState.current_defense_player_id)?.nickname}
              </Text>
            )}
            <Text style={styles.sleepingDesc}>
              Кандидат объясняет, почему он мирный житель и кого на самом деле стоит проверить.
            </Text>
          </View>
        )}

        {/* ================= STEP 8: REVOTE / EXECUTION (10s) ================= */}
        {gameState.phase === 'day_revote' && (
          <View>
            <Text style={styles.voteHeading}>ФИНАЛЬНЫЙ ВЕРДИКТ: КАЗНИТЬ?</Text>
            <Text style={styles.voteSubheading}>
              Подтвердите исключение кандидата (10 секунд)
            </Text>

            {isAlive && (
              <View style={styles.targetGrid}>
                {alivePlayers.map((target) => {
                  const isSelected = selectedTarget === target.id;
                  const votesCount = Object.values(gameState.day_votes || {}).filter(
                    (tid) => tid === target.id
                  ).length;

                  return (
                    <TouchableOpacity
                      key={target.id}
                      style={[styles.voteTargetBtn, isSelected && styles.voteTargetSelected]}
                      onPress={() => {
                        setSelectedTarget(target.id);
                        sendAction('day_vote', { target_id: target.id });
                      }}
                    >
                      <Avatar name={target.nickname} color={target.avatar_color} size={42} />
                      <Text style={styles.targetName}>{target.nickname}</Text>
                      {votesCount > 0 && (
                        <View style={styles.voteBadge}>
                          <Text style={styles.voteBadgeText}>{votesCount} гол.</Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        )}

        {/* ================= STEP 9: LAST WORD DAY (60s) ================= */}
        {gameState.phase === 'last_word_day' && (
          <View style={styles.centerCard}>
            <FontAwesome5 name="gavel" size={44} color="#dc2626" style={{ marginBottom: 12 }} />
            <Text style={styles.headlineLabel}>РЕЗУЛЬТАТ СУДА И ПОСЛЕДНЕЕ СЛОВО</Text>
            <Text style={styles.headlineText}>{gameState.announcement}</Text>

            {myPlayerId === gameState.day_casualty && (
              <TouchableOpacity style={styles.skipSpeechBtn} onPress={handleSkipLastWord}>
                <Ionicons name="play-skip-forward" size={16} color="#ffffff" />
                <Text style={styles.skipSpeechText}>ЗАВЕРШИТЬ РЕЧЬ ДОСРОЧНО</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* ================= STEP 10: GAME OVER (20s) ================= */}
        {gameState.phase === 'game_over' && (
          <View style={styles.centerCard}>
            {/* Rule 5: Personalized Win/Loss outcome for dead players */}
            {gameState.personal_outcome === 'lost_early' ? (
              <View style={styles.lostEarlyBanner}>
                <FontAwesome5 name="skull-crossbones" size={44} color="#f87171" style={{ marginBottom: 10 }} />
                <Text style={styles.lostEarlyTitle}>ВЫ ПРОИГРАЛИ / ВЫБЫЛИ ДОСРОЧНО</Text>
                <Text style={styles.lostEarlyDesc}>
                  Вы погибли во время партии и не дожили до финала активным участником. Победа засчитана только выжившим!
                </Text>
              </View>
            ) : gameState.personal_outcome === 'won' ? (
              <View style={styles.wonBanner}>
                <FontAwesome5 name="trophy" size={48} color="#fbbf24" style={{ marginBottom: 10 }} />
                <Text style={styles.wonTitle}>ПОБЕДА!</Text>
                <Text style={styles.wonDesc}>
                  Вы выжили до финала и привели свою команду к триумфу!
                </Text>
              </View>
            ) : (
              <View style={styles.lostBanner}>
                <FontAwesome5 name="times-circle" size={48} color="#ef4444" style={{ marginBottom: 10 }} />
                <Text style={styles.lostTitle}>ПОРАЖЕНИЕ</Text>
                <Text style={styles.lostDesc}>Ваша фракция потерпела поражение в этой игре.</Text>
              </View>
            )}

            <Text style={styles.teamWinnerLabel}>
              {gameState.winner === 'mafia'
                ? 'Победа Черных (Мафия)'
                : gameState.winner === 'jester'
                ? 'Победа Шута'
                : 'Победа Красных (Мирные)'}
            </Text>

            {/* Complete Role Roster Reveal */}
            <Text style={[styles.rosterTitle, { marginTop: 18 }]}>РАСКРЫТИЕ ВСЕХ РОЛЕЙ:</Text>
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
                <Text style={styles.playAgainText}>ВЕРНУТЬСЯ В ЛОББИ</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </ScrollView>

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
                {isAlive ? 'ОБЩИЙ ЧАТ (ЖИВЫЕ)' : 'ЧАТ УСОПШИХ (ТОЛЬКО МЕРТВЫЕ)'}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setShowChatModal(false)}>
              <Ionicons name="close" size={24} color="#ffffff" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.chatMessages}>
            {gameState.chat_messages?.map((msg, index) => (
              <View key={index} style={styles.chatMsgItem}>
                <Text style={[styles.chatSender, { color: msg.is_ghost ? '#c084fc' : '#38bdf8' }]}>
                  {msg.sender_name}:
                </Text>
                <Text style={styles.chatMsgText}>{msg.text}</Text>
              </View>
            ))}
            {(!gameState.chat_messages || gameState.chat_messages.length === 0) && (
              <Text style={styles.noChatMsg}>
                {isAlive ? 'Сообщений пока нет. Напишите первым!' : 'Здесь общаются духи выбывших игроков.'}
              </Text>
            )}
          </ScrollView>

          <View style={styles.chatInputRow}>
            <TextInput
              style={styles.chatTextInput}
              value={chatInput}
              onChangeText={setChatInput}
              placeholder={isAlive ? 'Написать живым...' : 'Написать в чат призраков...'}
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
    backgroundColor: '#050811',
    paddingTop: 45,
  },
  topHud: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: '#0a0f1d',
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
  },
  phaseInfo: {
    flex: 1,
  },
  phaseStep: {
    color: '#94a3b8',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1,
  },
  phaseTitle: {
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#1e293b',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 14,
    marginHorizontal: 8,
  },
  timerText: {
    color: '#fbbf24',
    fontSize: 13,
    fontWeight: '800',
  },
  hudAudio: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  hudAudioBtn: {
    backgroundColor: '#1e293b',
    borderRadius: 14,
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#334155',
  },
  hudAudioBtnMuted: {
    borderColor: '#f87171',
    backgroundColor: 'rgba(248, 113, 113, 0.15)',
  },
  chatToggleBtn: {
    backgroundColor: 'rgba(192, 132, 252, 0.15)',
    borderRadius: 14,
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#c084fc',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 60,
  },
  centerCard: {
    backgroundColor: '#0d1527',
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1e293b',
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
    borderRadius: 12,
    padding: 14,
    width: '100%',
    marginVertical: 12,
    borderWidth: 1,
    borderColor: '#ef4444',
  },
  teammatesTitle: {
    color: '#ef4444',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 4,
  },
  teammateName: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    marginTop: 2,
  },
  nightBanner: {
    backgroundColor: '#0d1527',
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#38bdf8',
    marginBottom: 16,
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
    lineHeight: 16,
  },
  actionCard: {
    backgroundColor: '#0d1527',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1e293b',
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
    backgroundColor: '#131e36',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  targetBtnMafiaSelected: {
    borderColor: '#ef4444',
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
  },
  targetBtnDoctorSelected: {
    borderColor: '#10b981',
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
  },
  targetBtnSheriff: {
    borderColor: '#3b82f6',
    backgroundColor: 'rgba(59, 130, 246, 0.15)',
  },
  targetName: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '700',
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
  sheriffBtnRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 8,
  },
  sheriffCheckBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#3b82f6',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  sheriffKillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#dc2626',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  sheriffBtnText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
  },
  donSearchBtn: {
    width: '48%',
    backgroundColor: '#1e293b',
    borderRadius: 10,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#fbbf24',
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
  },
  graveyardCard: {
    backgroundColor: 'rgba(192, 132, 252, 0.1)',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#c084fc',
    marginVertical: 10,
  },
  graveyardTitle: {
    color: '#c084fc',
    fontSize: 16,
    fontWeight: '800',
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
    fontWeight: '700',
    textAlign: 'center',
  },
  sleepingDesc: {
    color: '#94a3b8',
    fontSize: 12,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 16,
  },
  headlineLabel: {
    color: '#ef4444',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.5,
    marginBottom: 8,
  },
  headlineText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
    lineHeight: 24,
  },
  skipSpeechBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#dc2626',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 20,
    marginTop: 18,
  },
  skipSpeechText: {
    color: '#ffffff',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  discussionCard: {
    backgroundColor: '#0d1527',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#f59e0b',
    marginBottom: 16,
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
    lineHeight: 16,
  },
  defenseCandidateText: {
    color: '#fbbf24',
    fontSize: 18,
    fontWeight: '900',
    marginVertical: 8,
  },
  rosterTitle: {
    color: '#94a3b8',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 10,
  },
  playerCardStatic: {
    width: '48%',
    backgroundColor: '#0d1527',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1e293b',
    position: 'relative',
  },
  muteUserBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    padding: 4,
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
    backgroundColor: '#0d1527',
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1e293b',
  },
  voteTargetSelected: {
    borderColor: '#ec4899',
    backgroundColor: 'rgba(236, 72, 153, 0.15)',
  },
  voteBadge: {
    backgroundColor: '#ec4899',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 6,
  },
  voteBadgeText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  lostEarlyBanner: {
    backgroundColor: 'rgba(248, 113, 113, 0.15)',
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    borderWidth: 2,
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
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#10b981',
    width: '100%',
  },
  wonTitle: {
    color: '#10b981',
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
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderRadius: 16,
    padding: 18,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#ef4444',
    width: '100%',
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
    backgroundColor: '#131e36',
    borderRadius: 12,
    padding: 10,
    marginVertical: 4,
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
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 24,
    marginTop: 16,
  },
  playAgainText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 1,
  },
  chatModal: {
    flex: 1,
    backgroundColor: '#090d16',
    paddingTop: 50,
  },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#1e293b',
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
    backgroundColor: '#131b2e',
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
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
    backgroundColor: '#0f172a',
    gap: 10,
  },
  chatTextInput: {
    flex: 1,
    backgroundColor: '#1e293b',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    color: '#ffffff',
    fontSize: 14,
  },
  chatSendBtn: {
    backgroundColor: '#0284c7',
    borderRadius: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
