export type CategoryId =
  | 'player'
  | 'club'
  | 'national_team'
  | 'stadium'
  | 'coach'
  | 'competition'
  | 'term';

export const ALL_CATEGORIES: CategoryId[] = [
  'player',
  'club',
  'national_team',
  'stadium',
  'coach',
  'competition',
  'term',
];

/**
 * Strictly Latin alphabet letters only (no Polish diacritic letters like Ą, Ć, Ł, Ż).
 */
export const CORE_LATIN_LETTERS = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K',
  'L', 'M', 'N', 'O', 'P', 'R', 'S', 'T', 'U', 'W', 'Z',
] as const;

export const RARE_LATIN_LETTERS = ['Q', 'V', 'X', 'Y'] as const;

export type LatinLetter =
  | (typeof CORE_LATIN_LETTERS)[number]
  | (typeof RARE_LATIN_LETTERS)[number];

export type RankTierId =
  | 'none'
  | 'iron'
  | 'bronze'
  | 'silver'
  | 'gold'
  | 'platinum'
  | 'emerald'
  | 'diamond'
  | 'master';

export interface RankTierInfo {
  id: RankTierId;
  minPoints: number;
  maxPoints: number | null;
  nextTierPoints: number | null;
  labelKey: string;
}

export type StopMode = 'countdown_10s' | 'immediate';

export interface RoomSettings {
  totalRounds: number;
  roundDurationSeconds: number;
  stopMode: StopMode;
  activeCategories: CategoryId[];
  includeRareLatinLetters: boolean;
}

export interface UserProfile {
  id: string;
  email?: string;
  firstName: string;
  nick: string | null;
  avatarUrl: string | null;
  rankPoints: number;
  gamesPlayed: number;
  gamesWon: number;
  highestScore: number;
  createdAt: string;
}

export interface GameHistoryEntry {
  id: string;
  userId: string;
  mode: 'single' | 'multi';
  score: number;
  roundsPlayed: number;
  playersCount: number;
  placement: number;
  isWinner: boolean;
  rankPointsAwarded: number;
  roomCode: string | null;
  playedAt: string;
}

export interface RoomParticipant {
  participantId: string; // unique session/player id in room
  userId: string | null;
  guestToken: string;
  ipHash?: string | null;
  displayName: string;
  avatarUrl: string | null;
  rankPoints: number;
  isHost: boolean;
  isConnected: boolean;
  totalScore: number;
  hasSubmittedCurrentRound: boolean;
  filledCountCurrentRound: number;
}

export type ValidationSource =
  | 'cache'
  | 'dictionary'
  | 'wikidata'
  | 'thesportsdb'
  | 'var_override'
  | 'invalid';

export interface ValidatedCellResult {
  rawInput: string;
  normalizedEntity: string;
  canonicalName: string;
  isValid: boolean;
  points: number; // 20, 15, 10, 0 in multi; 10 or 0 in single
  isSoleValidInColumn?: boolean;
  isDuplicate?: boolean;
  source: ValidationSource;
  reason?: string;
}

export type RoundAnswersMap = Partial<Record<CategoryId, string>>;

export interface VarChallenge {
  id: string;
  roundNumber: number;
  targetParticipantId: string;
  targetDisplayName: string;
  category: CategoryId;
  rawInput: string;
  proposedValid: boolean;
  reason: string;
  initiatedByParticipantId: string;
  initiatedByDisplayName?: string;
  votesApprove: string[]; // participantIds voting to set isValid = proposedValid
  votesReject: string[]; // participantIds voting against the change
  resolved: boolean;
}

export interface RoomChatMessage {
  id: string;
  participantId: string;
  displayName: string;
  avatarUrl?: string | null;
  rankPoints?: number;
  text: string;
  roundNumber: number;
  createdAt: string;
}

export interface RoundRecord {
  roundNumber: number;
  letter: LatinLetter;
  startedAt: string;
  endedAt?: string;
  stoppedByParticipantId?: string | null;
  stoppedByDisplayName?: string | null;
  countdownEndsAt?: string | null;
  submissions: Record<string, RoundAnswersMap>; // participantId -> answers
  results: Record<string, Partial<Record<CategoryId, ValidatedCellResult>>>; // participantId -> validated results
  roundScores: Record<string, number>; // participantId -> total round points (incl. time bonus in single)
  timeBonusByParticipant?: Record<string, number>;
  varChallenges: VarChallenge[];
  readyForNextRound: string[]; // participantIds
}

export type RoomPhase =
  | 'lobby'
  | 'letter_draw'
  | 'round_active'
  | 'round_validating'
  | 'round_results'
  | 'match_finished';

export interface RoomModerationNotice {
  targetParticipantId: string;
  action: 'kick' | 'ban_room' | 'ban_global';
  at: string;
}

export interface MultiplayerRoom {
  id: string;
  code: string;
  name: string;
  hostUserId: string | null;
  hostGuestToken: string;
  hostDisplayName: string;
  isPublic: boolean;
  maxPlayers: number;
  phase: RoomPhase;
  settings: RoomSettings;
  participants: RoomParticipant[];
  usedLetters: LatinLetter[];
  currentRoundNumber: number;
  rounds: RoundRecord[];
  chatMessages?: RoomChatMessage[];
  lastModeration?: RoomModerationNotice | null;
  createdAt: string;
  updatedAt: string;
}

export type BanScope = 'room' | 'host_global';

export interface PlayerBanRecord {
  id: string;
  scope: BanScope;
  roomId: string | null;
  roomCode?: string | null;
  hostUserId: string | null;
  hostGuestToken: string;
  bannedUserId: string | null;
  bannedGuestToken: string | null;
  bannedIpHash?: string | null;
  bannedDisplayName: string;
  createdAt: string;
}

export type JoinRoomErrorReason =
  | 'room_not_found'
  | 'room_full'
  | 'game_already_started'
  | 'banned_from_room'
  | 'banned_by_host_globally';
