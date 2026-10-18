export type SupportedLanguage = 'ru' | 'en';

export interface Translations {
  // Common
  loading: string;
  save: string;
  saved: string;
  cancel: string;
  close: string;
  error: string;
  success: string;
  confirm: string;
  delete: string;
  copied: string;
  online: string;
  offline: string;
  yes: string;
  no: string;
  understood: string;

  // Bottom Navigation
  tab_play: string;
  tab_friends: string;
  tab_profile: string;

  // Settings
  settings_title: string;
  settings_subtitle: string;
  settings_language: string;
  settings_language_desc: string;
  settings_lang_ru: string;
  settings_lang_en: string;
  settings_logout: string;
  settings_logout_confirm_title: string;
  settings_logout_confirm_msg: string;
  settings_logout_btn: string;

  // Home Screen
  hub_tag: string;
  app_title: string;
  app_subtitle: string;
  player_badge: string;
  tap_to_setup_profile: string;
  multiplayer_hub: string;
  room_for_game: string;
  room_desc: string;
  room_code_placeholder: string;
  join_btn: string;
  create_room_btn: string;
  creating: string;
  game_catalog: string;
  multiplayer_hot: string;
  active: string;
  soon: string;
  mafia_title: string;
  mafia_desc: string;
  impostor_title: string;
  impostor_desc: string;
  crocodile_title: string;
  crocodile_desc: string;
  bunker_title: string;
  bunker_desc: string;
  select_game_title: string;
  select_game_sub: string;
  code_required: string;
  code_required_msg: string;
  mode_in_development: string;

  // Profile Screen
  dossier_tag: string;
  profile_title: string;
  profile_subtitle: string;
  stat_games: string;
  stat_wins: string;
  stat_rating: string;
  favorite_roles: string;
  mastery_sub: string;
  no_matches: string;
  play_first_games: string;
  avatar_color: string;
  profile_data: string;
  unique_username: string;
  valid: string;
  invalid: string;
  username_hint: string;
  university_label: string;
  university_placeholder: string;
  faculty_label: string;
  faculty_placeholder: string;
  course_label: string;
  bio_label: string;
  bio_placeholder: string;
  btn_edit_profile: string;
  btn_save_profile: string;
  btn_cancel_edit: string;
  saving: string;
  profile_saved: string;
  profile_saved_msg: string;
  copy_username: string;
  copied_toast: string;
  courses_1: string;
  courses_2: string;
  courses_3: string;
  courses_4: string;
  courses_master: string;
  courses_grad: string;
  no_changes_to_save: string;
  read_only: string;
  view_mode: string;
  edit_mode: string;
  profile_default_network: string;
  wins_1: string;
  wins_2_4: string;
  wins_many: string;
  err_username_empty: string;
  err_username_len: string;
  err_username_chars: string;
  username_valid_msg: string;

  // Friends Screen
  friends_title: string;
  friends_subtitle: string;
  search_players: string;
  search_placeholder: string;
  search_btn: string;
  search_results: string;
  no_user_found: string;
  btn_send_request: string;
  status_request_sent: string;
  status_already_friends: string;
  btn_accept_request: string;
  incoming_requests: string;
  wants_to_be_friends: string;
  btn_accept: string;
  btn_decline: string;
  my_friends: string;
  friends_empty_title: string;
  friends_empty_desc: string;
  remove_friend_title: string;
  remove_friend_msg: string;
  remove_friend_btn: string;
  friend_added: string;
  friend_added_msg: string;
  req_sent_title: string;
  req_sent_msg: string;
  req_declined_title: string;
  req_declined_msg: string;
  search_empty_alert: string;

  // Lobby Screen
  leave: string;
  lobby: string;
  rules: string;
  you_are_host: string;
  private_room: string;
  room_code_label: string;
  share: string;
  invite_friends: string;
  mafia_online_title: string;
  mafia_roles_badge: string;
  mafia_roles_desc: string;
  mafia_rules_tap_hint: string;
  role_don: string;
  role_sheriff: string;
  role_doctor: string;
  role_escort: string;
  role_maniac: string;
  role_lawyer: string;
  role_hobo: string;
  players_in_room: string;
  you: string;
  host_badge: string;
  start_game: string;
  waiting_for_players: string;
  waiting_for_host: string;
  need_more_players_title: string;
  need_more_players_msg: string;
  copied_room_code: string;
  share_room_code_msg: string;

  // Rules & 25 Roles Modal
  rules_modal_title: string;
  rules_modal_sub: string;
  how_to_play: string;
  roles_tab_title: string;
  phase_1_title: string;
  phase_1_desc: string;
  phase_2_title: string;
  phase_2_desc: string;
  phase_3_title: string;
  phase_3_desc: string;
  phase_4_title: string;
  phase_4_desc: string;
  victory_title: string;
  civilians_label: string;
  civilians_win: string;
  mafia_label: string;
  mafia_win: string;
  maniac_label: string;
  maniac_win: string;
  suicide_label: string;
  suicide_win: string;
  faction_mafia_title: string;
  faction_town_title: string;
  faction_neutrals_title: string;
  faction_specials_title: string;

  // Voice Moderation & HUD
  voice_title: string;
  voice_subtitle: string;
  voice_channel_radio: string;
  voice_channel_all: string;
  voice_channel_mafia_closed: string;
  voice_channel_mafia_locked: string;
  voice_master_audio: string;
  voice_mic_on: string;
  voice_mic_off: string;
  voice_sound_on: string;
  voice_sound_mute_all: string;
  voice_participants_volume: string;
  voice_tap_to_mute: string;
  voice_you: string;
  voice_dead: string;
  voice_mafia_secret_radio_title: string;
  voice_mafia_secret_radio_msg: string;
  hud_muted: string;
  hud_live: string;
  hud_tap_to_talk: string;
  hud_mic_on: string;
  hud_tap_to_hear: string;
  hud_speaker_on: string;
  hud_channel_all: string;
  hud_channel_team: string;
  hud_channel_sub: string;
  hud_players_sub: string;

  // Invite Friends Modal
  invite_friends_title: string;
  room_code_sub: string;
  loading_friends: string;
  no_friends_yet_title: string;
  no_friends_yet_desc: string;
  btn_invite: string;
  btn_invited: string;

  // Login Screen
  login_welcome: string;
  login_tag: string;
  login_desc: string;
  login_google_btn: string;
  login_privacy_hint: string;
  login_card_sub: string;
  login_signin_title: string;
  login_signin_subtitle: string;
  login_username_label: string;
  login_password_label: string;
  login_submit_btn: string;
  login_autocreate_hint: string;
  login_or_divider: string;
  login_server_settings_title: string;
  login_server_host_label: string;
  login_server_port_label: string;
  login_test_conn_btn: string;
  login_test_conn_testing: string;
  login_test_conn_success: string;
  login_test_conn_success_msg: string;
  login_test_conn_err: string;
  login_test_conn_err_status: string;
  login_test_conn_fail: string;
  login_test_conn_fail_msg: string;
  login_err_username_empty: string;
  login_err_username_empty_msg: string;
  login_err_username_length: string;
  login_err_username_length_msg: string;
  login_err_password_short: string;
  login_err_password_short_msg: string;
  login_err_failed: string;
  login_err_generic: string;

  // Match History & Stats
  history_title: string;
  history_form: string;
  history_streak_wins: string;
  history_streak_losses: string;
  history_filter_all: string;
  history_filter_won: string;
  history_filter_lost: string;
  history_loading: string;
  history_survived: string;
  history_eliminated: string;
  history_players_short: string;
  history_empty_title: string;
  history_empty_desc: string;
  history_outcome_win: string;
  history_outcome_lost: string;
  history_today: string;
}

export const translations: Record<SupportedLanguage, Translations> = {
  ru: {
    // Common
    loading: 'Загрузка...',
    save: 'Сохранить',
    saved: 'Сохранено',
    cancel: 'Отмена',
    close: 'Закрыть',
    error: 'Ошибка',
    success: 'Успешно',
    confirm: 'Подтвердить',
    delete: 'Удалить',
    copied: 'Скопировано',
    online: 'В сети',
    offline: 'Не в сети',
    yes: 'Да',
    no: 'Нет',
    understood: 'Понятно',

    // Bottom Navigation
    tab_play: 'Игра',
    tab_friends: 'Друзья',
    tab_profile: 'Профиль',

    // Settings
    settings_title: 'НАСТРОЙКИ',
    settings_subtitle: 'Язык интерфейса и профиль',
    settings_language: 'Язык приложения',
    settings_language_desc: 'Выберите язык интерфейса игры',
    settings_lang_ru: 'Русский (RU)',
    settings_lang_en: 'English (EN)',
    settings_logout: 'Выйти из аккаунта',
    settings_logout_confirm_title: 'Выход из аккаунта',
    settings_logout_confirm_msg: 'Вы уверены, что хотите выйти из аккаунта?',
    settings_logout_btn: 'Выйти',

    // Home Screen
    hub_tag: '🎮 PARTY GAMES • ИГРОВОЙ ХАБ',
    app_title: 'PARTY GAMES',
    app_subtitle: 'Платформа онлайн-игр для компании и вечеринок',
    player_badge: 'ИГРОК',
    tap_to_setup_profile: 'Нажмите для настройки профиля',
    multiplayer_hub: 'МУЛЬТИПЛЕЕР ХАБ',
    room_for_game: 'Комната для игры',
    room_desc: 'Создайте закрытую лобби-комнату для друзей или введите код для мгновенного входа.',
    room_code_placeholder: 'КОД (НАПР. 7729)',
    join_btn: 'ВОЙТИ',
    create_room_btn: 'СОЗДАТЬ НОВУЮ КОМНАТУ',
    creating: 'СОЗДАНИЕ...',
    game_catalog: 'КАТАЛОГ ИГР',
    multiplayer_hot: 'МУЛЬТИПЛЕЕР 🔥',
    active: 'АКТИВНО',
    soon: 'СКОРО',
    mafia_title: 'Classic Mafia',
    mafia_desc: '25 ролей Mafioso, ночные раунды, открытый суд',
    impostor_title: 'Impostor',
    impostor_desc: 'Тайный предатель среди студентов кампуса',
    crocodile_title: 'Крокодил / Alias',
    crocodile_desc: 'Объясняйте слова и соревнуйтесь на скорость',
    bunker_title: 'Бункер / Survival',
    bunker_desc: 'Докажите полезность и спаситесь в бункере',
    select_game_title: 'ВЫБЕРИТЕ ИГРУ',
    select_game_sub: 'Выберите игровой режим для создания комнаты',
    code_required: 'Код комнаты обязателен',
    code_required_msg: 'Пожалуйста, введите 6-значный код комнаты.',
    mode_in_development: 'Режим находится в разработке!',

    // Profile Screen
    dossier_tag: 'ДОСЬЕ АГЕНТА СИНДИКАТА',
    profile_title: 'ПРОФИЛЬ ИГРОКА',
    profile_subtitle: 'Персональные данные и боевая статистика',
    stat_games: 'ИГР',
    stat_wins: 'ПОБЕД',
    stat_rating: 'РЕЙТИНГ',
    favorite_roles: 'ЛЮБИМЫЕ РОЛИ MAFIOSO',
    mastery_sub: 'Мастерство в партиях',
    no_matches: 'Пока нет сыгранных матчей',
    play_first_games: 'Сыграйте ваши первые партии в Мафию, чтобы открыть статистику побед и любимые роли!',
    avatar_color: 'ЦВЕТ АВАТАРА В ИГРЕ',
    profile_data: 'ДАННЫЕ ПРОФИЛЯ',
    unique_username: 'Уникальный Username',
    valid: '✓ Допустимо',
    invalid: '⚠ Ошибка',
    username_hint: 'Только латинские буквы, цифры и символ подчеркивания (_). Без пробелов и точек.',
    university_label: 'Где учится (ВУЗ / University)',
    university_placeholder: 'Например: ТУИТ, МГУ, НИУ ВШЭ, Inha...',
    faculty_label: 'Факультет / Направление',
    faculty_placeholder: 'Например: Компьютерная инженерия, Экономика...',
    course_label: 'На каком курсе',
    bio_label: 'О себе (Bio)',
    bio_placeholder: 'Расскажите пару слов о себе однокурсникам...',
    btn_edit_profile: 'ИЗМЕНИТЬ ДАННЫЕ',
    btn_save_profile: 'СОХРАНИТЬ ПРОФИЛЬ',
    btn_cancel_edit: 'ОТМЕНА',
    saving: 'СОХРАНЕНИЕ...',
    profile_saved: 'Успешно',
    profile_saved_msg: 'Данные вашего профиля сохранены!',
    copy_username: 'Копировать',
    copied_toast: 'Username скопирован в буфер!',
    courses_1: '1 курс',
    courses_2: '2 курс',
    courses_3: '3 курс',
    courses_4: '4 курс',
    courses_master: 'Магистратура',
    courses_grad: 'Выпускник',
    no_changes_to_save: 'Нет изменений для сохранения',
    read_only: 'Только чтение',
    view_mode: 'Просмотр',
    edit_mode: 'Режим редактирования',
    profile_default_network: 'Студенческая Сеть • Агент Mafioso',
    wins_1: 'победа',
    wins_2_4: 'победы',
    wins_many: 'побед',
    err_username_empty: 'Username не может быть пустым',
    err_username_len: 'Длина от 3 до 24 символов',
    err_username_chars: 'Только латинские буквы (a-z), цифры (0-9) и символ подчеркивания (_)',
    username_valid_msg: 'Username корректен',

    // Friends Screen
    friends_title: 'РЕЖИМ ДРУЗЬЯ',
    friends_subtitle: 'Найдите однокурсников по @username и отправьте запрос в друзья',
    search_players: 'ПОИСК ИГРОКОВ',
    search_placeholder: 'Введите username...',
    search_btn: 'Поиск',
    search_results: 'РЕЗУЛЬТАТЫ ПОИСКА',
    no_user_found: 'Пользователь с таким username не найден',
    btn_send_request: 'Запрос',
    status_request_sent: 'Отправлен',
    status_already_friends: 'В друзьях',
    btn_accept_request: 'Принять запрос',
    incoming_requests: 'ВХОДЯЩИЕ ЗАПРОСЫ В ДРУЗЬЯ',
    wants_to_be_friends: 'Хочет добавить вас в друзья',
    btn_accept: 'Принять',
    btn_decline: 'Отклонить',
    my_friends: 'МОИ ДРУЗЬЯ',
    friends_empty_title: 'Список друзей пуст',
    friends_empty_desc: 'Найдите однокурсников в строке поиска выше и отправьте им запрос в друзья!',
    remove_friend_title: 'Удалить из друзей',
    remove_friend_msg: 'Вы действительно хотите удалить @{username} из списка друзей?',
    remove_friend_btn: 'Удалить',
    friend_added: '🎉 Друг добавлен!',
    friend_added_msg: 'Вы приняли запрос от @{username}.',
    req_sent_title: '✅ Запрос отправлен',
    req_sent_msg: 'Запрос в друзья отправлен @{username}. Ожидайте ответа!',
    req_declined_title: 'Отклонено',
    req_declined_msg: 'Запрос от @{username} отклонен.',
    search_empty_alert: 'Введите username игрока для поиска.',

    // Lobby Screen
    leave: 'ВЫЙТИ',
    lobby: 'ЛОББИ',
    rules: 'ПРАВИЛА',
    you_are_host: 'ВЫ ОРГАНИЗАТОР КОМНАТЫ',
    private_room: 'ЗАКРЫТАЯ КОМНАТА',
    room_code_label: 'КОД ВАШЕЙ КОМНАТЫ',
    share: 'Поделиться',
    invite_friends: 'Пригласить друзей',
    mafia_online_title: 'МАФИЯ ОНЛАЙН',
    mafia_roles_badge: '25 РОЛЕЙ',
    mafia_roles_desc: 'Официальные роли Mafioso: Дон, Комиссар, Любовница, Маньяк, Адвокат, Смертник и др.',
    mafia_rules_tap_hint: 'ℹ️ Нажмите, чтобы открыть правила и 25 ролей',
    role_don: 'Дон',
    role_sheriff: 'Шериф',
    role_doctor: 'Доктор',
    role_escort: 'Любовница',
    role_maniac: 'Маньяк',
    role_lawyer: 'Адвокат',
    role_hobo: 'Бомж',
    players_in_room: 'ИГРОКИ В КОМНАТЕ ({count}/30)',
    you: '(Вы)',
    host_badge: 'ВЕДУЩИЙ (HOST)',
    start_game: 'НАЧАТЬ ИГРУ',
    waiting_for_players: 'ОЖИДАНИЕ ИГРОКОВ ({count}/3)',
    waiting_for_host: 'Ожидание запуска ведущим...',
    need_more_players_title: 'Нужно больше игроков',
    need_more_players_msg: 'Для начала игры в Мафию требуется минимум 3 игрока. Сейчас в комнате: {count}. Пригласите друзей по коду: {code}',
    copied_room_code: 'Код скопирован',
    share_room_code_msg: 'Присоединяйся к игре в Party Games! Код комнаты: {code}',

    // Rules & 25 Roles Modal
    rules_modal_title: 'ПРАВИЛА И 25 РОЛЕЙ',
    rules_modal_sub: 'Полное руководство по игре Mafia Online',
    how_to_play: 'КАК ИГРАТЬ',
    roles_tab_title: '25 РОЛЕЙ MAFIOSO',
    phase_1_title: 'ФАЗА 1: РАЗДАЧА РОЛЕЙ (10с)',
    phase_1_desc: 'Каждому игроку тайно назначается уникальная роль. Члены Мафии видят своих сообщников и могут сразу переключиться на секретную рацию "TEAM".',
    phase_2_title: 'ФАЗА 2: НОЧЬ (20с)',
    phase_2_desc: 'Все активные персонажи действуют одновременно. Дон и Мафия выбирают жертву ликвидации, Комиссар проверяет статус или делает выстрел, Доктор лечит, Любовница блокирует, Маньяк режет жертву.',
    phase_3_title: 'ФАЗА 3: УТРЕННИЙ ОТЧЕТ (15с)',
    phase_3_desc: 'Город узнает о погибших ночью игроках и ключевых происшествиях. Убитые переходят в мир духов, но могут отправить последнее слово.',
    phase_4_title: 'ФАЗА 4: ОБСУЖДЕНИЕ И СУД',
    phase_4_desc: 'Живые игроки высказывают свои подозрения в голосовом и текстовом чате, выдвигают кандидатов на суд. Кандидаты держат защитную речь, после чего город голосует за казнь.',
    victory_title: '🏆 УСЛОВИЯ ПОБЕДЫ',
    civilians_label: 'Мирные жители:',
    civilians_win: 'побеждают, когда ликвидированы все мафиози и маньяк.',
    mafia_label: 'Синдикат Мафии:',
    mafia_win: 'побеждает, когда число мафиози равно или превышает число мирных.',
    maniac_label: 'Маньяк:',
    maniac_win: 'побеждает, если остался последним живым игроком.',
    suicide_label: 'Самоубийца:',
    suicide_win: 'побеждает единолично, если город казнит его на дневном суде!',
    faction_mafia_title: 'СИНДИКАТ МАФИИ (4 роли)',
    faction_town_title: 'ЗАКОН И ГОРОЖАНЕ (7 ролей)',
    faction_neutrals_title: 'ОДИНОЧКИ И УБИЙЦЫ (5 ролей)',
    faction_specials_title: 'ГОРОДСКИЕ ПЕРСОНАЖИ (6 ролей)',

    // Voice Moderation & HUD
    voice_title: 'ГОЛОСОВОЙ ЧАТ',
    voice_subtitle: 'Управление микрофоном, звуком и рацией',
    voice_channel_radio: 'КАНАЛ СВЯЗИ (РАЦИЯ)',
    voice_channel_all: 'ОБЩИЙ ЧАТ',
    voice_channel_mafia_closed: 'МАФИЯ (ЗАКРЫТАЯ)',
    voice_channel_mafia_locked: 'РАЦИЯ МАФИИ 🔒',
    voice_master_audio: 'ОСНОВНОЙ ЗВУК',
    voice_mic_on: 'ВКЛ МИКРОФОН',
    voice_mic_off: 'ВЫКЛ МИКРОФОН',
    voice_sound_on: 'ВКЛ ЗВУК',
    voice_sound_mute_all: 'ЗАГЛУШИТЬ ВСЕХ',
    voice_participants_volume: 'УЧАСТНИКИ И ГРОМКОСТЬ ({count})',
    voice_tap_to_mute: 'Нажмите на динамик для заглушения',
    voice_you: '(Вы)',
    voice_dead: '💀 ПОГИБ',
    voice_mafia_secret_radio_title: 'Секретная рация Мафии 📻',
    voice_mafia_secret_radio_msg: 'Голосовой канал TEAM предназначен исключительно для синдиката Мафии во время игры. Мирные жители не могут подключиться к нему.',
    hud_muted: 'MUTED',
    hud_live: 'LIVE',
    hud_tap_to_talk: 'НАЖМИТЕ',
    hud_mic_on: 'МИК ВКЛ',
    hud_tap_to_hear: 'СЛУШАТЬ',
    hud_speaker_on: 'ЗВУК ВКЛ',
    hud_channel_all: 'ОБЩИЙ',
    hud_channel_team: 'РАЦИЯ',
    hud_channel_sub: 'КАНАЛ',
    hud_players_sub: 'ИГРОКИ',

    // Invite Friends Modal
    invite_friends_title: 'ПРИГЛАСИТЬ ДРУЗЕЙ',
    room_code_sub: 'Комната: {code}',
    loading_friends: 'Загрузка списка друзей...',
    no_friends_yet_title: 'У вас пока нет добавленных друзей',
    no_friends_yet_desc: 'Перейдите во вкладку «Друзья», найдите однокурсников по их уникальному @username и добавьте их в друзья.',
    btn_invite: 'Пригласить',
    btn_invited: 'Приглашен ✓',

    // Login Screen
    login_welcome: 'Добро пожаловать в Party Games',
    login_tag: 'CAMPUS PARTY GAMES',
    login_desc: 'Онлайн игры для студенческих тусовок и компаний',
    login_google_btn: 'Войти через Google',
    login_privacy_hint: 'Быстрый и безопасный вход через аккаунт Google',
    login_card_sub: 'Войдите через Google, чтобы привязать свой игровой профиль, синхронизировать список друзей и получать приглашения в комнаты.',
    login_signin_title: 'Вход в аккаунт',
    login_signin_subtitle: 'Войдите через Google или введите логин и пароль. Если аккаунта нет, он будет создан автоматически!',
    login_username_label: 'Имя пользователя (Логин):',
    login_password_label: 'Пароль:',
    login_submit_btn: 'Войти / Зарегистрироваться',
    login_autocreate_hint: '💡 Авто-вход: если пользователь уже есть — вход по паролю. Если нет — аккаунт сразу зарегистрируется!',
    login_or_divider: 'ИЛИ',
    login_server_settings_title: 'Настройки сервера',
    login_server_host_label: 'Хост сервера (IP / Ngrok):',
    login_server_port_label: 'Порт сервера:',
    login_test_conn_btn: '📡 Проверить связь с сервером',
    login_test_conn_testing: 'Проверка...',
    login_test_conn_success: '✅ Связь есть!',
    login_test_conn_success_msg: 'Успешное подключение к серверу:',
    login_test_conn_err: '⚠️ Ошибка сервера',
    login_test_conn_err_status: 'Сервер вернул статус HTTP {status}',
    login_test_conn_fail: '❌ Ошибка связи',
    login_test_conn_fail_msg: 'Не удалось связаться с сервером',
    login_err_username_empty: 'Введите имя пользователя',
    login_err_username_empty_msg: 'Пожалуйста, укажите уникальный логин (3-24 символа).',
    login_err_username_length: 'Неверная длина логина',
    login_err_username_length_msg: 'Логин должен быть от 3 до 24 символов.',
    login_err_password_short: 'Короткий пароль',
    login_err_password_short_msg: 'Пароль должен состоять минимум из 4 символов.',
    login_err_failed: 'Ошибка входа',
    login_err_generic: 'Не удалось войти в аккаунт',

    // Match History & Stats
    history_title: 'История матчей',
    history_form: 'Форма:',
    history_streak_wins: 'побед подряд',
    history_streak_losses: 'поражения подряд',
    history_filter_all: 'Все',
    history_filter_won: 'Победы',
    history_filter_lost: 'Поражения',
    history_loading: 'Загрузка истории игр...',
    history_survived: 'Выжил',
    history_eliminated: 'Выбыл',
    history_players_short: 'игр.',
    history_empty_title: 'Нет сыгранных матчей',
    history_empty_desc: 'Сыграйте свой первый матч в Мафию, чтобы открыть историю достижений!',
    history_outcome_win: '+25 ПОБЕДА',
    history_outcome_lost: '-15 ПОРАЖЕНИЕ',
    history_today: 'Сегодня',
  },
  en: {
    // Common
    loading: 'Loading...',
    save: 'Save',
    saved: 'Saved',
    cancel: 'Cancel',
    close: 'Close',
    error: 'Error',
    success: 'Success',
    confirm: 'Confirm',
    delete: 'Delete',
    copied: 'Copied',
    online: 'Online',
    offline: 'Offline',
    yes: 'Yes',
    no: 'No',
    understood: 'Understood',

    // Bottom Navigation
    tab_play: 'Game',
    tab_friends: 'Friends',
    tab_profile: 'Profile',

    // Settings
    settings_title: 'SETTINGS',
    settings_subtitle: 'App Language & Account',
    settings_language: 'App Language',
    settings_language_desc: 'Choose your interface language',
    settings_lang_ru: 'Русский (RU)',
    settings_lang_en: 'English (EN)',
    settings_logout: 'Log Out',
    settings_logout_confirm_title: 'Log Out',
    settings_logout_confirm_msg: 'Are you sure you want to log out of your account?',
    settings_logout_btn: 'Log Out',

    // Home Screen
    hub_tag: '🎮 PARTY GAMES • GAME HUB',
    app_title: 'PARTY GAMES',
    app_subtitle: 'Online multiplayer party games platform for friends',
    player_badge: 'PLAYER',
    tap_to_setup_profile: 'Tap to configure profile',
    multiplayer_hub: 'MULTIPLAYER HUB',
    room_for_game: 'Game Room',
    room_desc: 'Create a private lobby for friends or enter a room code for instant access.',
    room_code_placeholder: 'CODE (E.G. 7729)',
    join_btn: 'JOIN',
    create_room_btn: 'CREATE NEW ROOM',
    creating: 'CREATING...',
    game_catalog: 'GAME CATALOG',
    multiplayer_hot: 'MULTIPLAYER 🔥',
    active: 'ACTIVE',
    soon: 'SOON',
    mafia_title: 'Classic Mafia',
    mafia_desc: '25 Mafioso roles, night phases, public trials',
    impostor_title: 'Impostor',
    impostor_desc: 'Secret impostor among campus students',
    crocodile_title: 'Charades / Alias',
    crocodile_desc: 'Explain words quickly and compete against time',
    bunker_title: 'Bunker / Survival',
    bunker_desc: 'Prove your value and survive in the shelter',
    select_game_title: 'SELECT GAME',
    select_game_sub: 'Choose a game mode to create a room',
    code_required: 'Room code required',
    code_required_msg: 'Please enter a 6-digit room code.',
    mode_in_development: 'Game mode is currently in development!',

    // Profile Screen
    dossier_tag: 'SYNDICATE AGENT DOSSIER',
    profile_title: 'PLAYER PROFILE',
    profile_subtitle: 'Personal info & battle statistics',
    stat_games: 'GAMES',
    stat_wins: 'WINS',
    stat_rating: 'RATING',
    favorite_roles: 'FAVORITE MAFIOSO ROLES',
    mastery_sub: 'Mastery in matches',
    no_matches: 'No matches played yet',
    play_first_games: 'Play your first Mafia games to unlock stats and favorite roles!',
    avatar_color: 'AVATAR COLOR IN GAME',
    profile_data: 'PROFILE DETAILS',
    unique_username: 'Unique Username',
    valid: '✓ Valid',
    invalid: '⚠ Invalid',
    username_hint: 'Only Latin letters, numbers, and underscore (_). No spaces.',
    university_label: 'University / College',
    university_placeholder: 'e.g. MIT, Stanford, Harvard, Inha...',
    faculty_label: 'Faculty / Major',
    faculty_placeholder: 'e.g. Computer Science, Economics...',
    course_label: 'Academic Year / Course',
    bio_label: 'About Me (Bio)',
    bio_placeholder: 'Tell other players a few words about yourself...',
    btn_edit_profile: 'EDIT PROFILE',
    btn_save_profile: 'SAVE PROFILE',
    btn_cancel_edit: 'CANCEL',
    saving: 'SAVING...',
    profile_saved: 'Success',
    profile_saved_msg: 'Your profile details have been saved!',
    copy_username: 'Copy',
    copied_toast: 'Username copied to clipboard!',
    courses_1: '1st Year',
    courses_2: '2nd Year',
    courses_3: '3rd Year',
    courses_4: '4th Year',
    courses_master: "Master's",
    courses_grad: 'Graduate',
    no_changes_to_save: 'No changes to save',
    read_only: 'Read only',
    view_mode: 'View only',
    edit_mode: 'Editing mode',
    profile_default_network: 'Student Network • Mafioso Agent',
    wins_1: 'win',
    wins_2_4: 'wins',
    wins_many: 'wins',
    err_username_empty: 'Username cannot be empty',
    err_username_len: 'Length must be 3 to 24 characters',
    err_username_chars: 'Only Latin letters (a-z), numbers (0-9) and underscore (_)',
    username_valid_msg: 'Username is valid',

    // Friends Screen
    friends_title: 'FRIENDS MODE',
    friends_subtitle: 'Find classmates by @username and send friend requests',
    search_players: 'SEARCH PLAYERS',
    search_placeholder: 'Enter username...',
    search_btn: 'Search',
    search_results: 'SEARCH RESULTS',
    no_user_found: 'No player found with this username',
    btn_send_request: 'Request',
    status_request_sent: 'Sent',
    status_already_friends: 'Friends',
    btn_accept_request: 'Accept request',
    incoming_requests: 'INCOMING FRIEND REQUESTS',
    wants_to_be_friends: 'Wants to add you as a friend',
    btn_accept: 'Accept',
    btn_decline: 'Decline',
    my_friends: 'MY FRIENDS',
    friends_empty_title: 'Friend list is empty',
    friends_empty_desc: 'Search for classmates above and send them a friend request!',
    remove_friend_title: 'Remove Friend',
    remove_friend_msg: 'Are you sure you want to remove @{username} from friends?',
    remove_friend_btn: 'Remove',
    friend_added: '🎉 Friend Added!',
    friend_added_msg: 'You accepted request from @{username}.',
    req_sent_title: '✅ Request Sent',
    req_sent_msg: 'Friend request sent to @{username}. Awaiting response!',
    req_declined_title: 'Declined',
    req_declined_msg: 'Request from @{username} was declined.',
    search_empty_alert: 'Please enter a username to search.',

    // Lobby Screen
    leave: 'LEAVE',
    lobby: 'LOBBY',
    rules: 'RULES',
    you_are_host: 'YOU ARE ROOM HOST',
    private_room: 'PRIVATE ROOM',
    room_code_label: 'YOUR ROOM CODE',
    share: 'Share',
    invite_friends: 'Invite Friends',
    mafia_online_title: 'MAFIA ONLINE',
    mafia_roles_badge: '25 ROLES',
    mafia_roles_desc: 'Official Mafioso roles: Don, Sheriff, Escort, Maniac, Lawyer, Suicide Bomber, and more.',
    mafia_rules_tap_hint: 'ℹ️ Tap to view game rules & 25 roles',
    role_don: 'Don',
    role_sheriff: 'Sheriff',
    role_doctor: 'Doctor',
    role_escort: 'Escort',
    role_maniac: 'Maniac',
    role_lawyer: 'Lawyer',
    role_hobo: 'Hobo',
    players_in_room: 'PLAYERS IN ROOM ({count}/30)',
    you: '(You)',
    host_badge: 'HOST',
    start_game: 'START GAME',
    waiting_for_players: 'WAITING FOR PLAYERS ({count}/3)',
    waiting_for_host: 'Waiting for host to start...',
    need_more_players_title: 'More players needed',
    need_more_players_msg: 'Mafia requires at least 3 players to start. Currently in room: {count}. Invite friends with code: {code}',
    copied_room_code: 'Code copied',
    share_room_code_msg: 'Join me in Party Games! Room code: {code}',

    // Rules & 25 Roles Modal
    rules_modal_title: 'RULES & 25 ROLES',
    rules_modal_sub: 'Complete Guide to Mafia Online',
    how_to_play: 'HOW TO PLAY',
    roles_tab_title: '25 MAFIOSO ROLES',
    phase_1_title: 'PHASE 1: ROLE ASSIGNMENT (10s)',
    phase_1_desc: 'Every player is secretly assigned a unique role. Mafia members see their accomplices and can immediately tune into the secret "TEAM" radio.',
    phase_2_title: 'PHASE 2: NIGHT (20s)',
    phase_2_desc: 'All active characters act simultaneously. Don and Mafia choose a liquidation target, Sheriff inspects or shoots, Doctor heals, Escort blocks, Maniac strikes.',
    phase_3_title: 'PHASE 3: MORNING REPORT (15s)',
    phase_3_desc: 'The town discovers who fell during the night and key events. Eliminated players transition to the spirit realm, but can send their final words.',
    phase_4_title: 'PHASE 4: DISCUSSION & TRIAL',
    phase_4_desc: 'Surviving players voice suspicions in voice and text chat, nominating suspects for trial. Candidates make defense speeches, then the town votes on execution.',
    victory_title: '🏆 VICTORY CONDITIONS',
    civilians_label: 'Peaceful Citizens:',
    civilians_win: 'win when all Mafia syndicate members and the Maniac are eliminated.',
    mafia_label: 'Mafia Syndicate:',
    mafia_win: 'wins when the number of Mafia members equals or exceeds peaceful citizens.',
    maniac_label: 'Maniac:',
    maniac_win: 'wins if he remains the last survivor standing.',
    suicide_label: 'Suicide Bomber:',
    suicide_win: 'wins alone if the town executes him at daytime court!',
    faction_mafia_title: 'MAFIA SYNDICATE (4 roles)',
    faction_town_title: 'LAW & CITIZENS (7 roles)',
    faction_neutrals_title: 'OUTSIDERS & KILLERS (5 roles)',
    faction_specials_title: 'CITY PERSONALITIES (6 roles)',

    // Voice Moderation & HUD
    voice_title: 'VOICE CHAT',
    voice_subtitle: 'Manage microphone, audio & radio',
    voice_channel_radio: 'COMMUNICATION CHANNEL (RADIO)',
    voice_channel_all: 'ALL PLAYERS',
    voice_channel_mafia_closed: 'MAFIA (PRIVATE)',
    voice_channel_mafia_locked: 'MAFIA RADIO 🔒',
    voice_master_audio: 'MASTER AUDIO',
    voice_mic_on: 'UNMUTE MIC',
    voice_mic_off: 'MUTE MIC',
    voice_sound_on: 'UNMUTE SOUND',
    voice_sound_mute_all: 'MUTE ALL',
    voice_participants_volume: 'PARTICIPANTS & VOLUME ({count})',
    voice_tap_to_mute: 'Tap speaker to mute a player',
    voice_you: '(You)',
    voice_dead: '💀 DEAD',
    voice_mafia_secret_radio_title: 'Secret Mafia Radio 📻',
    voice_mafia_secret_radio_msg: 'The TEAM voice channel is strictly reserved for the Mafia syndicate during the game. Innocent town members cannot switch to it.',
    hud_muted: 'MUTED',
    hud_live: 'LIVE',
    hud_tap_to_talk: 'TAP TO TALK',
    hud_mic_on: 'MIC ON',
    hud_tap_to_hear: 'TAP TO HEAR',
    hud_speaker_on: 'SOUND ON',
    hud_channel_all: 'ALL',
    hud_channel_team: 'TEAM',
    hud_channel_sub: 'CHANNEL',
    hud_players_sub: 'PLAYERS',

    // Invite Friends Modal
    invite_friends_title: 'INVITE FRIENDS',
    room_code_sub: 'Room: {code}',
    loading_friends: 'Loading friends list...',
    no_friends_yet_title: 'You have no friends added yet',
    no_friends_yet_desc: 'Go to the "Friends" tab, search for players by their unique @username and add them as friends.',
    btn_invite: 'Invite',
    btn_invited: 'Invited ✓',

    // Login Screen
    login_welcome: 'Welcome to Party Games',
    login_tag: 'CAMPUS PARTY GAMES',
    login_desc: 'Online multiplayer party games for students & friends',
    login_google_btn: 'Sign in with Google',
    login_privacy_hint: 'Fast and secure login with your Google account',
    login_card_sub: 'Sign in with Google to link your player profile, sync friends, and receive room invites.',
    login_signin_title: 'Sign In to Account',
    login_signin_subtitle: 'Sign in with Google or enter username & password. If account does not exist, it will be created automatically!',
    login_username_label: 'Username (Login):',
    login_password_label: 'Password:',
    login_submit_btn: 'Sign In / Register',
    login_autocreate_hint: '💡 Auto sign-in: if username exists, password will be checked. If not, account will be created automatically!',
    login_or_divider: 'OR',
    login_server_settings_title: 'Server Settings',
    login_server_host_label: 'Server Host (IP / Ngrok):',
    login_server_port_label: 'Server Port:',
    login_test_conn_btn: '📡 Test Server Connection',
    login_test_conn_testing: 'Checking...',
    login_test_conn_success: '✅ Connected!',
    login_test_conn_success_msg: 'Successfully connected to server:',
    login_test_conn_err: '⚠️ Server Error',
    login_test_conn_err_status: 'Server returned HTTP {status}',
    login_test_conn_fail: '❌ Connection Failed',
    login_test_conn_fail_msg: 'Failed to connect to server',
    login_err_username_empty: 'Enter Username',
    login_err_username_empty_msg: 'Please provide a unique username (3-24 characters).',
    login_err_username_length: 'Invalid Username Length',
    login_err_username_length_msg: 'Username must be between 3 and 24 characters.',
    login_err_password_short: 'Password Too Short',
    login_err_password_short_msg: 'Password must be at least 4 characters long.',
    login_err_failed: 'Sign In Error',
    login_err_generic: 'Failed to sign in to account',

    // Match History & Stats
    history_title: 'Match History',
    history_form: 'Form:',
    history_streak_wins: 'wins in a row',
    history_streak_losses: 'losses in a row',
    history_filter_all: 'All',
    history_filter_won: 'Victories',
    history_filter_lost: 'Defeats',
    history_loading: 'Loading match history...',
    history_survived: 'Survived',
    history_eliminated: 'Eliminated',
    history_players_short: 'players',
    history_empty_title: 'No Matches Played Yet',
    history_empty_desc: 'Play your first match in Mafia to unlock your match history and achievements!',
    history_outcome_win: '+25 VICTORY',
    history_outcome_lost: '-15 DEFEAT',
    history_today: 'Today',
  },
};
