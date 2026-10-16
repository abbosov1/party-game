export type GameType = 'mafia' | 'impostor' | 'meme_court';

export interface Player {
  id: string;
  nickname: string;
  avatar_color: string;
  is_host: boolean;
  is_ready?: boolean;
  is_connected?: boolean;
  is_alive?: boolean;
  role?: string;
}

export type MafiaPhase =
  | 'role_reveal'
  | 'night'
  | 'day_announcement'
  | 'day_discussion'
  | 'day_voting'
  | 'day_execution'
  | 'game_over';

export type MafiaRole = 'mafia' | 'doctor' | 'detective' | 'civilian' | 'jester';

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
  mafia_votes?: Record<string, string>;
  investigations?: Record<string, 'MAFIA' | 'INNOCENT'>;
  day_votes?: Record<string, string>;
  ghost_messages?: Array<{
    sender_id: string;
    sender_name: string;
    text: string;
    timestamp: number;
  }>;
}

export interface LobbyState {
  room_code: string;
  host_id: string;
  selected_game: GameType;
  players: Player[];
}
