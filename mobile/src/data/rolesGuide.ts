import { SupportedLanguage } from '../i18n/translations';

export interface RoleGuideItem {
  name: string;
  desc: string;
}

export interface FactionGuide {
  title: string;
  color: string;
  roles: RoleGuideItem[];
}

export const getRolesGuide = (lang: SupportedLanguage): FactionGuide[] => [
  {
    title: lang === 'en' ? 'MAFIA SYNDICATE (4 roles)' : 'СИНДИКАТ МАФИИ (4 роли)',
    color: '#f87171',
    roles: [
      {
        name: lang === 'en' ? '👑 Don' : '👑 Дон',
        desc:
          lang === 'en'
            ? 'Syndicate boss. Has the decisive vote during the nightly kill target selection.'
            : 'Глава синдиката. Ночью имеет решающий голос при ликвидации жертвы.',
      },
      {
        name: lang === 'en' ? '🕵️ Mafia' : '🕵️ Мафия',
        desc:
          lang === 'en'
            ? 'Syndicate fighter. Votes at night for the common elimination target.'
            : 'Боец синдиката. Голосует ночью за общую цель ликвидации.',
      },
      {
        name: lang === 'en' ? '⚖️ Lawyer' : '⚖️ Адвокат',
        desc:
          lang === 'en'
            ? 'Protects mafia with forged papers: appears innocent when checked by Sheriff!'
            : 'Защищает мафиози фиктивными документами: при проверке Шерифом он выглядит как мирный!',
      },
      {
        name: lang === 'en' ? "💋 Don's Wife" : '💋 Жена Дона',
        desc:
          lang === 'en'
            ? "Reveals a player's exact role, or once per game silences Sheriff abilities."
            : 'Узнает точную роль любого игрока или 1 раз за игру глушит способности Шерифа.',
      },
    ],
  },
  {
    title: lang === 'en' ? 'LAW & CITIZENS (7 roles)' : 'ЗАКОН И ГОРОЖАНЕ (7 ролей)',
    color: '#38bdf8',
    roles: [
      {
        name: lang === 'en' ? '⭐ Sheriff (Komissar)' : '⭐ Шериф (Комиссар)',
        desc:
          lang === 'en'
            ? "Night action choice: check suspected player's faction OR take a lethal shot."
            : 'Ночью выбирает: проверить фракцию игрока (Мафия/Мирный) ИЛИ сделать выстрел на поражение.',
      },
      {
        name: lang === 'en' ? '🎖️ Sergeant' : '🎖️ Сержант',
        desc:
          lang === 'en'
            ? "Sheriff's deputy. Receives copies of all checks and inherits the post if Sheriff dies."
            : 'Напарник Шерифа. Получает копию всех проверок. Если Шериф погибнет — наследует его пост.',
      },
      {
        name: lang === 'en' ? '🩺 Doctor' : '🩺 Доктор',
        desc:
          lang === 'en'
            ? 'Heals chosen citizen from lethal attacks at night (can self-heal up to 2 times).'
            : 'Лечит выбранного жителя ночью от смертельных атак (себя может лечить до 2 раз).',
      },
      {
        name: lang === 'en' ? '🛡️ Bodyguard' : '🛡️ Телохранитель',
        desc:
          lang === 'en'
            ? 'Protects a citizen. Dies in their place if the protected citizen is attacked.'
            : 'Охраняет жителя. Если на жителя совершено нападение, Телохранитель погибает вместо него.',
      },
      {
        name: lang === 'en' ? '🏛️ President' : '🏛️ Президент',
        desc:
          lang === 'en'
            ? 'Has state immunity — impossible to execute during daytime trial!'
            : 'Обладает государственной неприкосновенностью — его невозможно казнить на дневном суде!',
      },
      {
        name: lang === 'en' ? '👁️ Spy' : '👁️ Шпион',
        desc:
          lang === 'en'
            ? 'Watches a citizen at night and sees who visited them.'
            : 'Следит за жителем ночью и видит, кого тот навещал.',
      },
      {
        name: lang === 'en' ? '👥 Peaceful Citizen' : '👥 Мирный житель',
        desc:
          lang === 'en'
            ? 'Campus student. Hunts down criminals through logic, debate, and daytime voting.'
            : 'Обычный гражданин кампуса. Ищет преступников логикой, дебатами и голосованием.',
      },
    ],
  },
  {
    title: lang === 'en' ? 'OUTSIDERS & KILLERS (5 roles)' : 'ОДИНОЧКИ И УБИЙЦЫ (5 ролей)',
    color: '#fbbf24',
    roles: [
      {
        name: lang === 'en' ? '🔪 Maniac' : '🔪 Маньяк',
        desc:
          lang === 'en'
            ? 'Bloody killer. Eliminates any player each night. Wins if he is the last survivor.'
            : 'Кровавый безумец. Режет любого каждую ночь. Побеждает, если останется один.',
      },
      {
        name: lang === 'en' ? '💣 Terrorist' : '💣 Террорист',
        desc:
          lang === 'en'
            ? 'Plants bombs at night; if executed at court, detonates and kills his chief accuser.'
            : 'Ночью минирует дом; при дневной казни взрывает своего главного обвинителя.',
      },
      {
        name: lang === 'en' ? '🧨 Suicide Bomber' : '🧨 Смертник',
        desc:
          lang === 'en'
            ? 'Upon court execution, detonates suicide vest and takes a random player with him.'
            : 'При дневной казни взрывает пояс шахида и забирает случайного живого игрока в могилу.',
      },
      {
        name: lang === 'en' ? '💥 Kamikaze' : '💥 Камикадзе',
        desc:
          lang === 'en'
            ? 'If attacked at night, dies but eliminates the attacker in retaliatory combat.'
            : 'Если на него нападают ночью, погибает, но забирает нападавшего с собой.',
      },
      {
        name: lang === 'en' ? '🎭 Suicidal' : '🎭 Самоубийца',
        desc:
          lang === 'en'
            ? 'Craves death. Wins single-handedly if the town executes him at daytime trial!'
            : 'Жаждет смерти. Побеждает единолично, если город казнит его на дневном суде!',
      },
    ],
  },
  {
    title: lang === 'en' ? 'CITY PERSONALITIES (6 roles)' : 'ГОРОДСКИЕ ПЕРСОНАЖИ (6 ролей)',
    color: '#c084fc',
    roles: [
      {
        name: lang === 'en' ? '💋 Escort' : '💋 Любовница',
        desc:
          lang === 'en'
            ? 'Spends the night with a target: blocks their night ability and silences them tomorrow.'
            : 'Проводит ночь с игроком: блокирует его ночные способности и лишает голоса на следующий день.',
      },
      {
        name: lang === 'en' ? '👁️ Hobo' : '👁️ Бомж',
        desc:
          lang === 'en'
            ? 'Sleeps outside a door: sees the identities of all players visiting that house.'
            : 'Ночует под дверью жителя и видит имена всех, кто посещал его этой ночью.',
      },
      {
        name: lang === 'en' ? '🍸 Bartender' : '🍸 Бармен',
        desc:
          lang === 'en'
            ? 'Intoxicates a player: when inspected, their check result is inverted.'
            : 'Спаивает игрока. При проверке пьяного результат искажается на противоположный.',
      },
      {
        name: lang === 'en' ? '📸 Paparazzi' : '📸 Папарацци',
        desc:
          lang === 'en'
            ? 'Night photographer: uncovers whether the target committed a murder this night.'
            : 'Ведет фотоохоту. Узнает, совершил ли выбранный игрок убийство этой ночью.',
      },
      {
        name: lang === 'en' ? '📰 Journalist' : '📰 Журналист',
        desc:
          lang === 'en'
            ? 'Compares two players and discovers if they belong to the same faction.'
            : 'Сравнивает двоих игроков и узнает, принадлежат ли они к одной фракции.',
      },
      {
        name: lang === 'en' ? '🎓 Professor' : '🎓 Профессор',
        desc:
          lang === 'en'
            ? 'Trains citizens. In 3 nights, transforms an innocent into a Sergeant or Intern.'
            : 'Обучает мирных жителей. За 3 ночи превращает студента в Сержанта или Интерна.',
      },
    ],
  },
];
