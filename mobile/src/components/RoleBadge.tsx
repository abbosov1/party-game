import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { FontAwesome5, MaterialCommunityIcons } from '@expo/vector-icons';
import { MafiaRole } from '../types';
import { useLanguage } from '../i18n/LanguageContext';

interface RoleBadgeProps {
  role: MafiaRole | string;
  size?: 'small' | 'large' | 'banner';
  showDescription?: boolean;
}

export const RoleBadge: React.FC<RoleBadgeProps> = ({
  role,
  size = 'small',
  showDescription = false,
}) => {
  const { language } = useLanguage();
  const isRu = language === 'ru';

  const getRoleConfig = (r: string) => {
    switch (r.toLowerCase()) {
      // ================= 🦹‍♂️ МАФИЯ =================
      case 'don':
        return {
          title: isRu ? 'ДОН МАФИИ' : 'MAFIA DON',
          team: isRu ? 'МАФИЯ' : 'MAFIA',
          color: '#dc2626',
          bgColor: 'rgba(220, 38, 38, 0.2)',
          icon: <FontAwesome5 name="crown" size={size === 'large' ? 32 : 14} color="#dc2626" />,
          desc: isRu
            ? 'Босс мафии. Твой выбор является решающим при ночной атаке клана на мирных жителей.'
            : 'Syndicate boss. Has the decisive vote during the nightly kill target selection.',
        };
      case 'mafia':
        return {
          title: isRu ? 'МАФИЯ' : 'MAFIA',
          team: isRu ? 'МАФИЯ' : 'MAFIA',
          color: '#ef4444',
          bgColor: 'rgba(239, 68, 68, 0.15)',
          icon: <FontAwesome5 name="user-secret" size={size === 'large' ? 32 : 14} color="#ef4444" />,
          desc: isRu
            ? 'Член мафии. Голосуй ночью за жертву нападения вместе с кланом. В случае гибели Дона занимаешь его место.'
            : 'Syndicate fighter. Votes at night for the common elimination target. Replaces Don if he falls.',
        };
      case 'lawyer':
        return {
          title: isRu ? 'АДВОКАТ' : 'LAWYER',
          team: isRu ? 'МАФИЯ' : 'MAFIA',
          color: '#b91c1c',
          bgColor: 'rgba(185, 28, 28, 0.2)',
          icon: <FontAwesome5 name="balance-scale" size={size === 'large' ? 30 : 14} color="#b91c1c" />,
          desc: isRu
            ? 'Юрист мафии. Защищает союзника поддельными документами от проверки Комиссара и выдаёт алиби от дневной казни.'
            : 'Protects mafia with forged papers: appears innocent when checked by Sheriff and grants court alibi.',
        };
      case 'don_wife':
        return {
          title: isRu ? 'ЖЕНА ДОНА' : "DON'S WIFE",
          team: isRu ? 'МАФИЯ' : 'MAFIA',
          color: '#f43f5e',
          bgColor: 'rgba(244, 63, 94, 0.2)',
          icon: <FontAwesome5 name="female" size={size === 'large' ? 32 : 14} color="#f43f5e" />,
          desc: isRu
            ? 'Супруга Дона. Ночью может проверить соответствие игрока конкретной роли или 1 раз за игру применить глушение.'
            : "Reveals a player's exact role, or once per game silences Sheriff abilities.",
        };

      // ================= 🕊️ МИРНЫЕ =================
      case 'sheriff':
      case 'detective':
      case 'komissar':
        return {
          title: isRu ? 'КОМИССАР' : 'KOMISSAR / SHERIFF',
          team: isRu ? 'МИРНЫЕ' : 'CITIZENS',
          color: '#3b82f6',
          bgColor: 'rgba(59, 130, 246, 0.15)',
          icon: <FontAwesome5 name="shield-alt" size={size === 'large' ? 30 : 14} color="#3b82f6" />,
          desc: isRu
            ? 'Главный городской защитник. Ночью имеет 2 действия: проверка роли подозреваемого или смертельный выстрел.'
            : "Town defender. Choice: check suspected player's faction OR take a lethal shot.",
        };
      case 'doctor':
        return {
          title: isRu ? 'ДОКТОР' : 'DOCTOR',
          team: isRu ? 'МИРНЫЕ' : 'CITIZENS',
          color: '#10b981',
          bgColor: 'rgba(16, 185, 129, 0.15)',
          icon: <FontAwesome5 name="user-md" size={size === 'large' ? 32 : 14} color="#10b981" />,
          desc: isRu
            ? 'Спасает любого жителя от ночной смерти и снимает снотворное Любовницы. Себя можно спасти 1 раз за игру.'
            : 'Heals one resident from death tonight and cures Mistress sedation. Can self-heal once per game.',
        };
      case 'mistress':
        return {
          title: isRu ? 'ЛЮБОВНИЦА' : 'MISTRESS',
          team: isRu ? 'МИРНЫЕ' : 'CITIZENS',
          color: '#ec4899',
          bgColor: 'rgba(236, 72, 153, 0.15)',
          icon: <FontAwesome5 name="heart" size={size === 'large' ? 30 : 14} color="#ec4899" />,
          desc: isRu
            ? 'Опаивает жителя сильным снотворным. Блокирует ночное действие цели и лишает права голоса на дневном собрании.'
            : 'Sedates a player. Blocks their night action and strips their daytime tribunal vote.',
        };
      case 'hobo':
        return {
          title: isRu ? 'БОМЖ (СВИДЕТЕЛЬ)' : 'HOBO (WITNESS)',
          team: isRu ? 'МИРНЫЕ' : 'CITIZENS',
          color: '#d97706',
          bgColor: 'rgba(217, 119, 6, 0.15)',
          icon: <FontAwesome5 name="eye" size={size === 'large' ? 30 : 14} color="#d97706" />,
          desc: isRu
            ? 'Ночной скиталец. Заходит к жителю и видит всех, кто навещал или атаковал этого игрока ночью. Не видит Террориста.'
            : 'Night wanderer. Visits a resident and sees all roles that visited or attacked them tonight.',
        };
      case 'lucky':
        return {
          title: isRu ? 'СЧАСТЛИВЧИК' : 'LUCKY',
          team: isRu ? 'МИРНЫЕ' : 'CITIZENS',
          color: '#14b8a6',
          bgColor: 'rgba(20, 184, 166, 0.15)',
          icon: <FontAwesome5 name="dice" size={size === 'large' ? 30 : 14} color="#14b8a6" />,
          desc: isRu
            ? 'Родился в рубашке. Имеет 50% шанс выжить при ночном покушении на свою жизнь.'
            : 'Blessed life. 50% passive chance to survive any assassination attempt at night.',
        };
      case 'spy':
        return {
          title: isRu ? 'ШПИОН' : 'SPY',
          team: isRu ? 'МИРНЫЕ' : 'CITIZENS',
          color: '#6366f1',
          bgColor: 'rgba(99, 102, 241, 0.15)',
          icon: <FontAwesome5 name="user-secret" size={size === 'large' ? 30 : 14} color="#6366f1" />,
          desc: isRu
            ? 'Агент мирных в рядах мафии. Прослушивает ночной чат мафии и видит их выбор жертвы. Может писать в чат мафии.'
            : 'Infiltrator inside Mafia syndicate. Eavesdrops on night Mafia team radio and target votes.',
        };
      case 'sergeant':
        return {
          title: isRu ? 'СЕРЖАНТ' : 'SERGEANT',
          team: isRu ? 'МИРНЫЕ' : 'CITIZENS',
          color: '#2563eb',
          bgColor: 'rgba(37, 99, 235, 0.15)',
          icon: <FontAwesome5 name="user-shield" size={size === 'large' ? 30 : 14} color="#2563eb" />,
          desc: isRu
            ? 'Помощник Комиссара. Получает результаты всех проверок Комиссара. Если Комиссар погибает, занимает его пост.'
            : "Assistant to Sheriff. Sees all investigation reports and inherits the badge upon Sheriff's demise.",
        };
      case 'president':
        return {
          title: isRu ? 'ПРЕЗИДЕНТ' : 'PRESIDENT',
          team: isRu ? 'МИРНЫЕ' : 'CITIZENS',
          color: '#eab308',
          bgColor: 'rgba(234, 179, 8, 0.15)',
          icon: <FontAwesome5 name="landmark" size={size === 'large' ? 30 : 14} color="#eab308" />,
          desc: isRu
            ? 'Глава города. Не может быть казнён на дневном суде! Твой голос считается за два голоса на голосовании.'
            : 'City ruler. Immune to daytime execution! Vote counts double in all voting proceedings.',
        };
      case 'bodyguard':
        return {
          title: isRu ? 'ТЕЛОХРАНИТЕЛЬ' : 'BODYGUARD',
          team: isRu ? 'МИРНЫЕ' : 'CITIZENS',
          color: '#0284c7',
          bgColor: 'rgba(2, 132, 199, 0.15)',
          icon: <FontAwesome5 name="shield-alt" size={size === 'large' ? 30 : 14} color="#0284c7" />,
          desc: isRu
            ? 'Защищает выбранного мирного жителя ночью. При нападении спасает цель, погибая вместо неё.'
            : 'Guards a resident at night. In case of an attack, sacrifices their own life to protect the target.',
        };
      case 'paparazzi':
        return {
          title: isRu ? 'ПАПАРАЦИИ' : 'PAPARAZZI',
          team: isRu ? 'МИРНЫЕ' : 'CITIZENS',
          color: '#a855f7',
          bgColor: 'rgba(168, 85, 247, 0.15)',
          icon: <FontAwesome5 name="camera" size={size === 'large' ? 30 : 14} color="#a855f7" />,
          desc: isRu
            ? 'Следит за жителем города и выясняет на камеру, совершил ли этот игрок убийство этой ночью.'
            : 'Secret camera reporter. Follows a suspect to capture photographic evidence of murder.',
        };
      case 'fan':
        return {
          title: isRu ? 'ФАНАТ' : 'FAN',
          team: isRu ? 'МИРНЫЕ / ОДИНОЧКА' : 'CITIZENS / NEUTRAL',
          color: '#f97316',
          bgColor: 'rgba(249, 115, 22, 0.15)',
          icon: <FontAwesome5 name="star" size={size === 'large' ? 30 : 14} color="#f97316" />,
          desc: isRu
            ? 'Выбирает кумира на старте и бережет его. Пока кумир жив — мирный. Если кумир погибнет — становится убийцей-мстителем!'
            : 'Chooses an idol. Loyal citizen while the idol lives; becomes a vengeful rogue killer if the idol falls!',
        };
      case 'professor':
        return {
          title: isRu ? 'ПРОФЕССОР' : 'PROFESSOR',
          team: isRu ? 'МИРНЫЕ' : 'CITIZENS',
          color: '#8b5cf6',
          bgColor: 'rgba(139, 92, 246, 0.15)',
          icon: <FontAwesome5 name="graduation-cap" size={size === 'large' ? 30 : 14} color="#8b5cf6" />,
          desc: isRu
            ? 'Ищет мирных жителей и обучает их в университете. За 3 ночи превращает Студента в Сержанта или Интерна.'
            : 'University educator. Recruits peaceful residents and trains students into Sergeants or Interns.',
        };
      case 'student':
        return {
          title: isRu ? 'СТУДЕНТ' : 'STUDENT',
          team: isRu ? 'МИРНЫЕ' : 'CITIZENS',
          color: '#a78bfa',
          bgColor: 'rgba(167, 139, 250, 0.15)',
          icon: <FontAwesome5 name="book-reader" size={size === 'large' ? 30 : 14} color="#a78bfa" />,
          desc: isRu
            ? 'Мирный житель, обучающийся в университете Профессора. Ждёт выпуска в ряды Сержантов или Интернов.'
            : 'Eager academy trainee studying under the Professor, awaiting graduation.',
        };
      case 'intern':
        return {
          title: isRu ? 'ИНТЕРН' : 'INTERN',
          team: isRu ? 'МИРНЫЕ' : 'CITIZENS',
          color: '#34d399',
          bgColor: 'rgba(52, 211, 153, 0.15)',
          icon: <MaterialCommunityIcons name="stethoscope" size={size === 'large' ? 32 : 14} color="#34d399" />,
          desc: isRu
            ? 'Помощник Доктора. В случае гибели ведущего врача становится новым Доктором города.'
            : "Medical apprentice. Instantly steps up to take over the Doctor's duties upon the Doctor's death.",
        };
      case 'kamikaze':
        return {
          title: isRu ? 'СМЕРТНИК' : 'KAMIKAZE',
          team: isRu ? 'МИРНЫЕ' : 'CITIZENS',
          color: '#f43f5e',
          bgColor: 'rgba(244, 63, 94, 0.15)',
          icon: <FontAwesome5 name="skull-crossbones" size={size === 'large' ? 30 : 14} color="#f43f5e" />,
          desc: isRu
            ? 'При ночном нападении убивает атакующего в ответ! При казни на дневном суде забирает одного игрока с собой.'
            : 'Fatal trap. If attacked at night, eliminates the attacker in revenge!',
        };

      // ================= 🔪 ОДИНОЧКИ =================
      case 'maniac':
        return {
          title: isRu ? 'МАНЬЯК' : 'MANIAC',
          team: isRu ? 'ОДИНОЧКИ' : 'NEUTRALS',
          color: '#ef4444',
          bgColor: 'rgba(239, 68, 68, 0.2)',
          icon: <FontAwesome5 name="cut" size={size === 'large' ? 30 : 14} color="#ef4444" />,
          desc: isRu
            ? 'Кровожадный убийца. Ночью убивает любого игрока. Твоя цель — истребить всех и остаться единственным выжившим!'
            : 'Ruthless lone serial killer. Eliminates a resident each night. Goal: be the sole survivor!',
        };
      case 'terrorist':
        return {
          title: isRu ? 'ТЕРРОРИСТ' : 'TERRORIST',
          team: isRu ? 'ОДИНОЧКИ' : 'NEUTRALS',
          color: '#f97316',
          bgColor: 'rgba(249, 115, 22, 0.2)',
          icon: <FontAwesome5 name="bomb" size={size === 'large' ? 30 : 14} color="#f97316" />,
          desc: isRu
            ? 'Подрывник. Ночью закладывает бомбы в домах. В выбранную ночь детонирует все бомбы из бункера. Победа при 3+ жертвах.'
            : 'Bomb master. Plants timed explosives nightly. Detonates all charges simultaneously from the bunker.',
        };
      case 'suicide':
      case 'jester':
        return {
          title: isRu ? 'САМОУБИЙЦА' : 'JESTER / SUICIDE',
          team: isRu ? 'ОДИНОЧКИ' : 'NEUTRALS',
          color: '#f59e0b',
          bgColor: 'rgba(245, 158, 11, 0.15)',
          icon: <MaterialCommunityIcons name="drama-masks" size={size === 'large' ? 34 : 16} color="#f59e0b" />,
          desc: isRu
            ? 'Цель — заставить город казнить тебя на дневном собрании. Если тебя казнят на суде, ТЫ ПОБЕЖДАЕШЬ ЕДИНОЛИЧНО!'
            : 'Goal: trick the town into executing you at the day tribunal. If executed, YOU WIN ALONE!',
        };
      case 'bartender':
        return {
          title: isRu ? 'БАРМЕН' : 'BARTENDER',
          team: isRu ? 'ОДИНОЧКИ' : 'NEUTRALS',
          color: '#06b6d4',
          bgColor: 'rgba(6, 182, 212, 0.15)',
          icon: <FontAwesome5 name="glass-cheers" size={size === 'large' ? 30 : 14} color="#06b6d4" />,
          desc: isRu
            ? 'Каждую ночь спаивает жителя города. На дневном голосовании его голос перенаправляется на случайную цель.'
            : 'Night mixologist. Intoxicates a player so their court vote randomly derails.',
        };
      case 'journalist':
        return {
          title: isRu ? 'ЖУРНАЛИСТ' : 'JOURNALIST',
          team: isRu ? 'ОДИНОЧКИ' : 'NEUTRALS',
          color: '#84cc16',
          bgColor: 'rgba(132, 204, 22, 0.15)',
          icon: <FontAwesome5 name="newspaper" size={size === 'large' ? 30 : 14} color="#84cc16" />,
          desc: isRu
            ? 'Ночной репортер. Навещает жителя и выясняет, какие роли приходили к нему ночью. Отчёт публикуется в утренней газете!'
            : 'Investigative reporter. Visits a home to publish a morning scoop exposing all visitors.',
        };

      default:
        return {
          title: isRu ? 'МИРНЫЙ ЖИТЕЛЬ' : 'PEACEFUL CITIZEN',
          team: isRu ? 'МИРНЫЕ' : 'CITIZENS',
          color: '#8b5cf6',
          bgColor: 'rgba(139, 92, 246, 0.15)',
          icon: <FontAwesome5 name="user-tie" size={size === 'large' ? 30 : 14} color="#8b5cf6" />,
          desc: isRu
            ? 'Ночью спит. Твоё главное оружие — логика, анализ речей и голос на дневном собрании города.'
            : 'Sleeps at night. Primary weapon is logic, debate, and decisive votes during daytime proceedings.',
        };
    }
  };

  const config = getRoleConfig(role);

  // Persistent header banner visible throughout the entire game
  if (size === 'banner') {
    return (
      <View style={[styles.banner, { borderColor: config.color, backgroundColor: config.bgColor }]}>
        <View style={styles.bannerLeft}>
          {config.icon}
          <View style={{ marginLeft: 8 }}>
            <Text style={styles.bannerSubtitle}>{isRu ? 'ТВОЯ РОЛЬ:' : 'YOUR ROLE:'}</Text>
            <Text style={[styles.bannerTitle, { color: config.color }]}>{config.title}</Text>
          </View>
        </View>
        <View style={[styles.teamPill, { backgroundColor: config.color }]}>
          <Text style={styles.teamText}>{config.team.split(' ')[0]}</Text>
        </View>
      </View>
    );
  }

  if (size === 'large') {
    return (
      <View style={[styles.largeCard, { borderColor: config.color }]}>
        <View style={[styles.largeIconCircle, { backgroundColor: config.bgColor }]}>
          {config.icon}
        </View>
        <Text style={[styles.largeTitle, { color: config.color }]}>{config.title}</Text>
        <View style={[styles.teamBadge, { borderColor: config.color }]}>
          <Text style={[styles.teamBadgeText, { color: config.color }]}>{config.team}</Text>
        </View>
        {showDescription && <Text style={styles.largeDescription}>{config.desc}</Text>}
      </View>
    );
  }

  return (
    <View style={[styles.badge, { backgroundColor: config.bgColor, borderColor: config.color }]}>
      {config.icon}
      <Text style={[styles.badgeText, { color: config.color }]}>{config.title}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
    borderWidth: 1.5,
    gap: 6,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 16,
    borderWidth: 1.5,
    marginHorizontal: 16,
    marginVertical: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 4,
  },
  bannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  bannerSubtitle: {
    color: '#94a3b8',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  bannerTitle: {
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  teamPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  teamText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  largeCard: {
    backgroundColor: '#090e1a',
    borderRadius: 28,
    borderWidth: 2,
    padding: 24,
    alignItems: 'center',
    marginVertical: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.6,
    shadowRadius: 18,
    elevation: 10,
  },
  largeIconCircle: {
    width: 76,
    height: 76,
    borderRadius: 38,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  largeTitle: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 1.2,
    marginBottom: 8,
    textAlign: 'center',
  },
  teamBadge: {
    borderWidth: 1.5,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 4,
    marginBottom: 14,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  teamBadgeText: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  largeDescription: {
    color: '#cbd5e1',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
    fontWeight: '500',
    paddingHorizontal: 8,
  },
});

export const getRoleDisplayName = (roleKey: string, lang: 'ru' | 'en'): string => {
  const isRu = lang === 'ru';
  switch ((roleKey || '').toLowerCase()) {
    case 'don': return isRu ? 'Дон Мафии' : 'Mafia Don';
    case 'mafia': return isRu ? 'Мафия' : 'Mafia';
    case 'lawyer': return isRu ? 'Адвокат' : 'Lawyer';
    case 'don_wife': return isRu ? 'Жена Дона' : "Don's Wife";
    case 'mistress': return isRu ? 'Любовница' : 'Mistress';
    case 'detective': return isRu ? 'Детектив' : 'Detective';
    case 'sheriff': return isRu ? 'Шериф' : 'Sheriff';
    case 'sergeant': return isRu ? 'Сержант' : 'Sergeant';
    case 'doctor': return isRu ? 'Доктор' : 'Doctor';
    case 'bodyguard': return isRu ? 'Телохранитель' : 'Bodyguard';
    case 'student': return isRu ? 'Студент' : 'Student';
    case 'journalist': return isRu ? 'Журналист' : 'Journalist';
    case 'mirror': return isRu ? 'Зеркало' : 'Mirror';
    case 'witness': return isRu ? 'Свидетель' : 'Witness';
    case 'judge': return isRu ? 'Судья' : 'Judge';
    case 'president': return isRu ? 'Президент' : 'President';
    case 'citizen': return isRu ? 'Мирный житель' : 'Citizen';
    case 'maniac': return isRu ? 'Маньяк' : 'Maniac';
    case 'terrorist': return isRu ? 'Террорист' : 'Terrorist';
    case 'suicide': return isRu ? 'Самоубийца' : 'Suicide';
    case 'kamikaze': return isRu ? 'Камикадзе' : 'Kamikaze';
    case 'bartender': return isRu ? 'Бармен' : 'Bartender';
    case 'hobo': return isRu ? 'Бомж' : 'Hobo';
    case 'paparazzi': return isRu ? 'Папарацци' : 'Paparazzi';
    case 'fan': return isRu ? 'Фанат' : 'Fan';
    default: return roleKey;
  }
};

