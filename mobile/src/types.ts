export type GameType = 'mafia' | 'impostor' | 'meme_court';

export interface UserProfile {
  id: string;
  google_id?: string;
  email: string;
  username: string;
  university: string;
  faculty: string;
  course: string;
  bio: string;
  avatar_color: string;
  created_at?: number;
  updated_at?: number;
}

export interface FriendUser {
  id: string;
  username: string;
  email: string;
  university: string;
  faculty: string;
  course: string;
  bio: string;
  avatar_color: string;
  is_online?: boolean;
  friendship_date?: number;
}

export interface SearchedUser {
  id: string;
  username: string;
  email: string;
  university: string;
  faculty: string;
  course: string;
  bio: string;
  avatar_color: string;
  is_friend: boolean;
  has_pending_outgoing: boolean;
  has_pending_incoming: boolean;
  pending_request_id?: number | null;
}

export interface IncomingFriendRequest {
  id: number;
  sender_id: string;
  username: string;
  email: string;
  university?: string;
  faculty?: string;
  course?: string;
  avatar_color: string;
  created_at: number;
}

export interface RoomInvitation {
  id: number;
  room_code: string;
  created_at: number;
  from_user_id: string;
  from_username: string;
  university?: string;
  faculty?: string;
  avatar_color: string;
}

export interface Player {
  id: string;
  nickname: string;
  avatar_color: string;
  is_host: boolean;
  is_ready?: boolean;
  is_connected?: boolean;
  is_alive?: boolean;
  role?: string;
  user_id?: string;
  university?: string;
  faculty?: string;
  course?: string;
}

export type MafiaPhase =
  | 'role_reveal'
  | 'night'
  | 'day_announcement'
  | 'last_word_night'
  | 'day_discussion'
  | 'day_voting'
  | 'day_defense'
  | 'day_revote'
  | 'last_word_day'
  | 'game_over';

export type MafiaRole = 'mafia' | 'don' | 'sheriff' | 'doctor' | 'civilian' | 'jester';

export interface ChatMessage {
  sender_id: string;
  sender_name: string;
  text: string;
  timestamp: number;
  is_ghost: boolean;
  is_last_words?: boolean;
}

export interface MafiaGameState {
  game_type: 'mafia';
  phase: MafiaPhase;
  round_number: number;
  time_left: number;
  is_alive: boolean;
  my_role: MafiaRole;
  players: Player[];
  announcement: string;
  winner?: 'civilians' | 'mafia' | 'jester' | null;
  personal_outcome?: 'won' | 'lost' | 'lost_early' | null;
  night_casualty?: string | null;
  day_casualty?: string | null;
  current_defense_player_id?: string | null;
  is_last_words_author?: boolean;
  my_last_words?: string | null;
  last_words_author_name?: string | null;
  mafia_votes?: Record<string, string>;
  sheriff_results?: Record<string, string>;
  sheriff_action?: {
    type: 'check' | 'kill';
    target_id: string;
    target_name?: string;
    result?: string;
  } | null;
  don_results?: Record<string, 'SHERIFF' | 'NOT_SHERIFF'>;
  don_player_id?: string | null;
  is_don_alive?: boolean;
  don_victim_target?: string | null;
  don_nickname?: string | null;
  doctor_self_heals_used?: number;
  last_doctor_target?: string | null;
  day_votes?: Record<string, string>;
  chat_messages?: ChatMessage[];
}

export interface LobbyState {
  room_code: string;
  host_id: string;
  selected_game: GameType;
  players: Player[];
}
