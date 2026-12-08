import { calculateMatchRankPointsToAward } from '@/lib/ranks';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { PRESET_AVATARS } from '@/lib/utils';
import type { GameHistoryEntry, PlayerBanRecord, UserProfile } from '@/types/game';

const LOCAL_HISTORY_KEY = 'footbus_local_game_history_v1';
const LOCAL_USERS_KEY = 'footbus_local_users_v1';
const LOCAL_BANS_KEY = 'footbus_local_bans_v1';

const SEEDED_LEADERBOARD_PLAYERS: UserProfile[] = [
  {
    id: 'seed_1',
    firstName: 'Mateusz',
    nick: 'ElCapitano9',
    avatarUrl: PRESET_AVATARS[1].svgDataUrl,
    rankPoints: 112,
    gamesPlayed: 74,
    gamesWon: 38,
    highestScore: 545,
    createdAt: '2026-09-10T18:00:00Z',
  },
  {
    id: 'seed_2',
    firstName: 'Aleksandra',
    nick: 'TikiTakaOla',
    avatarUrl: PRESET_AVATARS[0].svgDataUrl,
    rankPoints: 72,
    gamesPlayed: 51,
    gamesWon: 21,
    highestScore: 490,
    createdAt: '2026-09-14T19:30:00Z',
  },
  {
    id: 'seed_3',
    firstName: 'Bartosz',
    nick: 'PanenkaPL',
    avatarUrl: PRESET_AVATARS[3].svgDataUrl,
    rankPoints: 48,
    gamesPlayed: 36,
    gamesWon: 12,
    highestScore: 455,
    createdAt: '2026-10-01T14:20:00Z',
  },
  {
    id: 'seed_4',
    firstName: 'Michał',
    nick: null,
    avatarUrl: PRESET_AVATARS[2].svgDataUrl,
    rankPoints: 33,
    gamesPlayed: 25,
    gamesWon: 8,
    highestScore: 410,
    createdAt: '2026-10-12T20:10:00Z',
  },
  {
    id: 'seed_5',
    firstName: 'Piotr',
    nick: 'ZłotyBut',
    avatarUrl: PRESET_AVATARS[5].svgDataUrl,
    rankPoints: 22,
    gamesPlayed: 17,
    gamesWon: 5,
    highestScore: 385,
    createdAt: '2026-11-02T17:45:00Z',
  },
  {
    id: 'seed_6',
    firstName: 'Dawid',
    nick: 'Regista',
    avatarUrl: PRESET_AVATARS[4].svgDataUrl,
    rankPoints: 16,
    gamesPlayed: 13,
    gamesWon: 3,
    highestScore: 350,
    createdAt: '2026-11-18T12:15:00Z',
  },
  {
    id: 'seed_7',
    firstName: 'Jakub',
    nick: null,
    avatarUrl: PRESET_AVATARS[0].svgDataUrl,
    rankPoints: 11,
    gamesPlayed: 9,
    gamesWon: 2,
    highestScore: 320,
    createdAt: '2026-11-25T21:00:00Z',
  },
  {
    id: 'seed_8',
    firstName: 'Tomasz',
    nick: 'Korki10',
    avatarUrl: PRESET_AVATARS[3].svgDataUrl,
    rankPoints: 6,
    gamesPlayed: 6,
    gamesWon: 0,
    highestScore: 290,
    createdAt: '2026-12-01T16:00:00Z',
  },
];

export async function recordCompletedMatchForUser(params: {
  userId: string | null;
  mode: 'single' | 'multi';
  score: number;
  roundsPlayed: number;
  playersCount: number;
  placement: number;
  isWinner: boolean;
  roomCode?: string | null;
}): Promise<{ saved: boolean; rankPointsAwarded: number }> {
  if (!params.userId) {
    return { saved: false, rankPointsAwarded: 0 };
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.rpc('record_completed_game', {
      p_mode: params.mode,
      p_score: params.score,
      p_rounds_played: params.roundsPlayed,
      p_players_count: params.playersCount,
      p_placement: params.placement,
      p_is_winner: params.isWinner,
      p_room_code: params.roomCode ?? null,
    });

    if (error) throw new Error(error.message);
    return {
      saved: Boolean(data?.saved),
      rankPointsAwarded: Number(data?.rank_points_awarded ?? 0),
    };
  }

  // Local fallback storage
  const awarded = calculateMatchRankPointsToAward({
    isAuthenticated: true,
    mode: params.mode,
    roundsPlayed: params.roundsPlayed,
    playersCount: params.playersCount,
    isWinner: params.isWinner,
  });

  const entry: GameHistoryEntry = {
    id: `hist_${crypto.randomUUID()}`,
    userId: params.userId,
    mode: params.mode,
    score: params.score,
    roundsPlayed: params.roundsPlayed,
    playersCount: params.playersCount,
    placement: params.placement,
    isWinner: params.isWinner,
    rankPointsAwarded: awarded,
    roomCode: params.roomCode ?? null,
    playedAt: new Date().toISOString(),
  };

  const existingRaw = localStorage.getItem(LOCAL_HISTORY_KEY);
  const existing: GameHistoryEntry[] = existingRaw ? JSON.parse(existingRaw) : [];
  existing.unshift(entry);
  localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(existing.slice(0, 200)));

  // Update local user stats & rank points
  const usersRaw = localStorage.getItem(LOCAL_USERS_KEY);
  if (usersRaw) {
    const users = JSON.parse(usersRaw) as Record<
      string,
      { profile: UserProfile; email: string; passwordHash: string }
    >;
    const userRecord = users[params.userId];
    if (userRecord) {
      const wonMulti =
        params.mode === 'multi' && params.isWinner && params.playersCount >= 2;
      userRecord.profile = {
        ...userRecord.profile,
        rankPoints: userRecord.profile.rankPoints + awarded,
        gamesPlayed: userRecord.profile.gamesPlayed + 1,
        gamesWon: userRecord.profile.gamesWon + (wonMulti ? 1 : 0),
        highestScore: Math.max(userRecord.profile.highestScore, params.score),
      };
      localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(users));
      window.dispatchEvent(new Event('footbus-auth-changed'));
    }
  }

  return { saved: true, rankPointsAwarded: awarded };
}

export async function fetchUserGameHistory(userId: string): Promise<GameHistoryEntry[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('game_history')
      .select('*')
      .eq('user_id', userId)
      .order('played_at', { ascending: false })
      .limit(50);

    if (error) throw new Error(error.message);

    return (data ?? []).map((row) => ({
      id: row.id,
      userId: row.user_id,
      mode: row.mode,
      score: row.score,
      roundsPlayed: row.rounds_played,
      playersCount: row.players_count,
      placement: row.placement,
      isWinner: row.is_winner,
      rankPointsAwarded: row.rank_points_awarded,
      roomCode: row.room_code,
      playedAt: row.played_at,
    }));
  }

  const raw = localStorage.getItem(LOCAL_HISTORY_KEY);
  const all: GameHistoryEntry[] = raw ? JSON.parse(raw) : [];
  return all.filter((e) => e.userId === userId);
}

export async function fetchGlobalLeaderboard(): Promise<UserProfile[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('rank_points', { ascending: false })
      .order('games_won', { ascending: false })
      .order('highest_score', { ascending: false })
      .limit(50);

    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({
      id: row.id,
      firstName: row.first_name,
      nick: row.nick,
      avatarUrl: row.avatar_url,
      rankPoints: row.rank_points,
      gamesPlayed: row.games_played,
      gamesWon: row.games_won,
      highestScore: row.highest_score,
      createdAt: row.created_at,
    }));
  }

  const usersRaw = localStorage.getItem(LOCAL_USERS_KEY);
  const localUsers: UserProfile[] = usersRaw
    ? Object.values(
        JSON.parse(usersRaw) as Record<string, { profile: UserProfile }>,
      ).map((u) => u.profile)
    : [];

  const combined = [...localUsers, ...SEEDED_LEADERBOARD_PLAYERS];
  return combined.sort((a, b) => {
    if (b.rankPoints !== a.rankPoints) return b.rankPoints - a.rankPoints;
    if (b.gamesWon !== a.gamesWon) return b.gamesWon - a.gamesWon;
    return b.highestScore - a.highestScore;
  });
}

export async function fetchHostGlobalBans(
  hostUserId: string | null,
  hostGuestToken: string,
): Promise<PlayerBanRecord[]> {
  if (isSupabaseConfigured && supabase) {
    let query = supabase
      .from('player_bans')
      .select('*')
      .eq('scope', 'host_global')
      .order('created_at', { ascending: false });

    if (hostUserId) {
      query = query.eq('host_user_id', hostUserId);
    } else {
      query = query.eq('host_guest_token', hostGuestToken);
    }

    const { data, error } = await query;
    if (error) throw new Error(error.message);
    return (data ?? []).map((b) => ({
      id: b.id,
      scope: b.scope,
      roomId: b.room_id,
      hostUserId: b.host_user_id,
      hostGuestToken: b.host_guest_token,
      bannedUserId: b.banned_user_id,
      bannedGuestToken: b.banned_guest_token,
      bannedIpHash: b.banned_ip_hash,
      bannedDisplayName: b.banned_display_name,
      createdAt: b.created_at,
    }));
  }

  const raw = localStorage.getItem(LOCAL_BANS_KEY);
  const bans: PlayerBanRecord[] = raw ? JSON.parse(raw) : [];
  return bans.filter(
    (b) =>
      b.scope === 'host_global' &&
      ((hostUserId && b.hostUserId === hostUserId) ||
        b.hostGuestToken === hostGuestToken),
  );
}

export async function removePlayerBan(banId: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    await supabase.from('player_bans').delete().eq('id', banId);
    return;
  }
  const raw = localStorage.getItem(LOCAL_BANS_KEY);
  const bans: PlayerBanRecord[] = raw ? JSON.parse(raw) : [];
  localStorage.setItem(
    LOCAL_BANS_KEY,
    JSON.stringify(bans.filter((b) => b.id !== banId)),
  );
}
