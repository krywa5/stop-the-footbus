import { drawNextLatinLetter, validateAnswer } from '@/lib/answerValidator';
import { computeMultiplayerRoundScores } from '@/lib/scoring';
import {
  getOrCreateGuestDeviceToken,
  isSupabaseConfigured,
  supabase,
} from '@/lib/supabase';
import { normalizeText } from '@/lib/textNormalization';
import { generateRoomCode } from '@/lib/utils';
import type {
  BanScope,
  CategoryId,
  JoinRoomErrorReason,
  MultiplayerRoom,
  PlayerBanRecord,
  RoomChatMessage,
  RoomParticipant,
  RoomSettings,
  RoundAnswersMap,
  RoundRecord,
  ValidatedCellResult,
  VarChallenge,
} from '@/types/game';

const LOCAL_ROOMS_KEY = 'footbus_local_rooms_v1';
const LOCAL_BANS_KEY = 'footbus_local_bans_v1';
const BROADCAST_CHANNEL_NAME = 'footbus_realtime_v1';

const TAB_PARTICIPANT_KEY = 'footbus_tab_participant_id';

export function getOrCreateTabParticipantId(userId: string | null): string {
  if (userId) return `user_${userId}`;
  try {
    const existing = sessionStorage.getItem(TAB_PARTICIPANT_KEY);
    if (existing) return existing;
    const created = `guest_${crypto.randomUUID().slice(0, 12)}`;
    sessionStorage.setItem(TAB_PARTICIPANT_KEY, created);
    return created;
  } catch {
    return `guest_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export class RoomJoinError extends Error {
  public readonly reason: JoinRoomErrorReason;

  constructor(reason: JoinRoomErrorReason) {
    super(reason);
    this.reason = reason;
  }
}

interface BroadcastEventPayload {
  type: 'room_updated' | 'participant_kicked' | 'participant_banned';
  roomCode: string;
  targetParticipantId?: string;
  banScope?: BanScope;
}

let sharedChannel: BroadcastChannel | null = null;
function getLocalBroadcastChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return null;
  }
  if (!sharedChannel) {
    sharedChannel = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
  }
  return sharedChannel;
}

function readLocalRooms(): Record<string, MultiplayerRoom> {
  try {
    const raw = localStorage.getItem(LOCAL_ROOMS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, MultiplayerRoom>) : {};
  } catch {
    return {};
  }
}

function writeLocalRoom(room: MultiplayerRoom): void {
  const rooms = readLocalRooms();
  rooms[room.code] = { ...room, updatedAt: new Date().toISOString() };
  localStorage.setItem(LOCAL_ROOMS_KEY, JSON.stringify(rooms));
  getLocalBroadcastChannel()?.postMessage({
    type: 'room_updated',
    roomCode: room.code,
  } satisfies BroadcastEventPayload);
}

function readLocalBans(): PlayerBanRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_BANS_KEY);
    return raw ? (JSON.parse(raw) as PlayerBanRecord[]) : [];
  } catch {
    return [];
  }
}

function writeLocalBan(ban: PlayerBanRecord): void {
  const bans = readLocalBans();
  bans.unshift(ban);
  localStorage.setItem(LOCAL_BANS_KEY, JSON.stringify(bans));
}

function checkLocalBan(
  room: MultiplayerRoom,
  userId: string | null,
  guestToken: string,
  participantId: string,
): JoinRoomErrorReason | null {
  const bans = readLocalBans();

  // Check global host ban first, then room-specific ban
  for (const scopeToCheck of ['host_global', 'room'] as const) {
    const hit = bans.find((b) => {
      if (b.scope !== scopeToCheck) return false;
      if (scopeToCheck === 'room' && b.roomId !== room.id) return false;
      if (scopeToCheck === 'host_global') {
        const sameHostUser =
          Boolean(room.hostUserId) && b.hostUserId === room.hostUserId;
        const sameHostGuest = b.hostGuestToken === room.hostGuestToken;
        if (!sameHostUser && !sameHostGuest) return false;
      }

      const matchesUser = Boolean(userId) && b.bannedUserId === userId;
      // Only match guestToken if it doesn't accidentally collide with host testing in same browser profile
      const matchesGuestToken =
        Boolean(b.bannedGuestToken) &&
        (b.bannedGuestToken === guestToken || b.bannedGuestToken === participantId);

      return matchesUser || matchesGuestToken;
    });

    if (hit) {
      return scopeToCheck === 'host_global'
        ? 'banned_by_host_globally'
        : 'banned_from_room';
    }
  }
  return null;
}

function mapDbRowToRoom(row: {
  id: string;
  code: string;
  name: string;
  host_user_id: string | null;
  host_guest_token: string;
  host_display_name: string;
  is_public: boolean;
  max_players: number;
  status: string;
  settings: RoomSettings;
  state: Partial<MultiplayerRoom>;
  created_at: string;
  updated_at: string;
}): MultiplayerRoom {
  const st = row.state ?? {};
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    hostUserId: row.host_user_id,
    hostGuestToken: row.host_guest_token,
    hostDisplayName: row.host_display_name,
    isPublic: row.is_public,
    maxPlayers: row.max_players,
    phase: st.phase ?? 'lobby',
    settings: row.settings,
    participants: st.participants ?? [],
    usedLetters: st.usedLetters ?? [],
    currentRoundNumber: st.currentRoundNumber ?? 0,
    rounds: st.rounds ?? [],
    chatMessages: st.chatMessages ?? [],
    lastModeration: st.lastModeration ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function saveRoomState(room: MultiplayerRoom): Promise<MultiplayerRoom> {
  const updatedRoom: MultiplayerRoom = {
    ...room,
    updatedAt: new Date().toISOString(),
  };

  if (isSupabaseConfigured && supabase) {
    const status =
      updatedRoom.phase === 'lobby'
        ? 'waiting'
        : updatedRoom.phase === 'match_finished'
          ? 'finished'
          : 'in_progress';

    const { error } = await supabase
      .from('rooms')
      .update({
        status,
        current_players_count: updatedRoom.participants.length,
        settings: updatedRoom.settings,
        state: {
          phase: updatedRoom.phase,
          participants: updatedRoom.participants,
          usedLetters: updatedRoom.usedLetters,
          currentRoundNumber: updatedRoom.currentRoundNumber,
          rounds: updatedRoom.rounds,
          chatMessages: updatedRoom.chatMessages ?? [],
          lastModeration: updatedRoom.lastModeration ?? null,
        },
        updated_at: updatedRoom.updatedAt,
      })
      .eq('id', updatedRoom.id);

    if (error) throw new Error(error.message);
    return updatedRoom;
  }

  writeLocalRoom(updatedRoom);
  return updatedRoom;
}

export async function listPublicRooms(): Promise<MultiplayerRoom[]> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('rooms')
      .select('*')
      .eq('is_public', true)
      .eq('status', 'waiting')
      .order('created_at', { ascending: false })
      .limit(25);

    if (error) throw new Error(error.message);
    return (data ?? [])
      .map(mapDbRowToRoom)
      .filter((r) => r.participants.length > 0);
  }

  const rooms = Object.values(readLocalRooms());
  return rooms
    .filter(
      (r) => r.isPublic && r.phase === 'lobby' && r.participants.length > 0,
    )
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function fetchRoomByCode(code: string): Promise<MultiplayerRoom | null> {
  const cleanCode = code.trim().toUpperCase();
  if (!cleanCode) return null;

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('rooms')
      .select('*')
      .eq('code', cleanCode)
      .maybeSingle();
    if (error || !data) return null;
    return mapDbRowToRoom(data);
  }

  const rooms = readLocalRooms();
  return rooms[cleanCode] ?? null;
}

export async function createMultiplayerRoom(params: {
  name: string;
  isPublic: boolean;
  maxPlayers: number;
  settings: RoomSettings;
  hostUserId: string | null;
  hostDisplayName: string;
  hostAvatarUrl: string | null;
  hostRankPoints: number;
}): Promise<MultiplayerRoom> {
  const code = generateRoomCode();
  const hostGuestToken = getOrCreateGuestDeviceToken();
  const participantId = getOrCreateTabParticipantId(params.hostUserId);
  const now = new Date().toISOString();

  const hostParticipant: RoomParticipant = {
    participantId,
    userId: params.hostUserId,
    guestToken: hostGuestToken,
    displayName: params.hostDisplayName,
    avatarUrl: params.hostAvatarUrl,
    rankPoints: params.hostRankPoints,
    isHost: true,
    isConnected: true,
    totalScore: 0,
    hasSubmittedCurrentRound: false,
    filledCountCurrentRound: 0,
  };

  if (isSupabaseConfigured && supabase) {
    const initialState = {
      phase: 'lobby' as const,
      participants: [hostParticipant],
      usedLetters: [],
      currentRoundNumber: 0,
      rounds: [],
      chatMessages: [],
    };

    const { data, error } = await supabase
      .from('rooms')
      .insert({
        code,
        name: params.name.trim(),
        host_user_id: params.hostUserId,
        host_guest_token: hostGuestToken,
        host_display_name: params.hostDisplayName,
        is_public: params.isPublic,
        max_players: params.maxPlayers,
        current_players_count: 1,
        status: 'waiting',
        settings: params.settings,
        state: initialState,
      })
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    return mapDbRowToRoom(data);
  }

  const room: MultiplayerRoom = {
    id: `room_${crypto.randomUUID()}`,
    code,
    name: params.name.trim(),
    hostUserId: params.hostUserId,
    hostGuestToken,
    hostDisplayName: params.hostDisplayName,
    isPublic: params.isPublic,
    maxPlayers: params.maxPlayers,
    phase: 'lobby',
    settings: params.settings,
    participants: [hostParticipant],
    usedLetters: [],
    currentRoundNumber: 0,
    rounds: [],
    chatMessages: [],
    createdAt: now,
    updatedAt: now,
  };

  writeLocalRoom(room);
  return room;
}

export async function joinMultiplayerRoom(params: {
  code: string;
  userId: string | null;
  displayName: string;
  avatarUrl: string | null;
  rankPoints: number;
}): Promise<MultiplayerRoom> {
  const cleanCode = params.code.trim().toUpperCase();
  const guestToken = getOrCreateGuestDeviceToken();
  const participantId = getOrCreateTabParticipantId(params.userId);

  let callerIpHash: string | null = null;

  // 1. Server-side ban check (Edge function for IP hash + RPC fallback)
  if (isSupabaseConfigured && supabase) {
    try {
      const { data: fnData, error: fnErr } = await supabase.functions.invoke(
        'join-room-check',
        {
          body: {
            action: 'check',
            roomCode: cleanCode,
            userId: params.userId,
            guestToken,
          },
        },
      );
      if (!fnErr && fnData) {
        callerIpHash = fnData.ipHash ?? null;
        if (!fnData.allowed) {
          throw new RoomJoinError(fnData.reason as JoinRoomErrorReason);
        }
      } else {
        const { data: rpcData } = await supabase.rpc('check_room_ban', {
          p_room_code: cleanCode,
          p_user_id: params.userId,
          p_guest_token: guestToken,
          p_ip_hash: null,
        });
        if (rpcData && !rpcData.allowed) {
          throw new RoomJoinError(rpcData.reason as JoinRoomErrorReason);
        }
      }
    } catch (err) {
      if (err instanceof RoomJoinError) throw err;
    }
  }

  const room = await fetchRoomByCode(cleanCode);
  if (!room) {
    throw new RoomJoinError('room_not_found');
  }

  if (!isSupabaseConfigured) {
    const localBanReason = checkLocalBan(
      room,
      params.userId,
      guestToken,
      participantId,
    );
    if (localBanReason) {
      throw new RoomJoinError(localBanReason);
    }
  }

  const existingIndex = room.participants.findIndex(
    (p) => p.participantId === participantId,
  );

  if (existingIndex >= 0) {
    const updatedParticipants = [...room.participants];
    updatedParticipants[existingIndex] = {
      ...updatedParticipants[existingIndex],
      displayName: params.displayName,
      avatarUrl: params.avatarUrl,
      rankPoints: params.rankPoints,
      isConnected: true,
    };
    return saveRoomState({ ...room, participants: updatedParticipants });
  }

  if (room.phase !== 'lobby') {
    throw new RoomJoinError('game_already_started');
  }

  if (room.participants.length >= room.maxPlayers) {
    throw new RoomJoinError('room_full');
  }

  const newParticipant: RoomParticipant = {
    participantId,
    userId: params.userId,
    guestToken,
    ipHash: callerIpHash,
    displayName: params.displayName,
    avatarUrl: params.avatarUrl,
    rankPoints: params.rankPoints,
    isHost: false,
    isConnected: true,
    totalScore: 0,
    hasSubmittedCurrentRound: false,
    filledCountCurrentRound: 0,
  };

  return saveRoomState({
    ...room,
    participants: [...room.participants, newParticipant],
  });
}

export async function leaveMultiplayerRoom(
  code: string,
  participantId: string,
): Promise<void> {
  const room = await fetchRoomByCode(code);
  if (!room) return;

  const remaining = room.participants.filter(
    (p) => p.participantId !== participantId,
  );

  // Transfer host if host left and others remain
  if (remaining.length > 0 && !remaining.some((p) => p.isHost)) {
    remaining[0] = { ...remaining[0], isHost: true };
  }

  await saveRoomState({
    ...room,
    participants: remaining,
  });
}

/**
 * Host moderation actions:
 * - 'kick': Removes player from room; they CAN rejoin.
 * - 'ban_room': Removes player and bans them from THIS room.
 * - 'ban_global': Removes player and bans them from ALL rooms created by this host (even public ones).
 */
export async function moderateRoomParticipant(params: {
  roomCode: string;
  targetParticipantId: string;
  action: 'kick' | 'ban_room' | 'ban_global';
}): Promise<MultiplayerRoom> {
  const room = await fetchRoomByCode(params.roomCode);
  if (!room) throw new Error('Room not found');

  const target = room.participants.find(
    (p) => p.participantId === params.targetParticipantId,
  );
  if (!target || target.isHost) return room;

  if (params.action === 'ban_room' || params.action === 'ban_global') {
    const scope: BanScope =
      params.action === 'ban_global' ? 'host_global' : 'room';

    if (isSupabaseConfigured && supabase) {
      await supabase.from('player_bans').insert({
        scope,
        room_id: scope === 'room' ? room.id : null,
        host_user_id: room.hostUserId,
        host_guest_token: room.hostGuestToken,
        banned_user_id: target.userId,
        banned_guest_token: target.guestToken,
        banned_ip_hash: target.ipHash ?? null,
        banned_display_name: target.displayName,
      });
    } else {
      // Avoid self-banning host device token when testing in two tabs of same browser profile
      const effectiveBannedGuestToken =
        target.guestToken === room.hostGuestToken
          ? target.participantId
          : target.guestToken;

      writeLocalBan({
        id: `ban_${crypto.randomUUID()}`,
        scope,
        roomId: scope === 'room' ? room.id : null,
        roomCode: room.code,
        hostUserId: room.hostUserId,
        hostGuestToken: room.hostGuestToken,
        bannedUserId: target.userId,
        bannedGuestToken: effectiveBannedGuestToken,
        bannedDisplayName: target.displayName,
        createdAt: new Date().toISOString(),
      });
    }
  }

  const updatedRoom = await saveRoomState({
    ...room,
    participants: room.participants.filter(
      (p) => p.participantId !== params.targetParticipantId,
    ),
    lastModeration: {
      targetParticipantId: params.targetParticipantId,
      action: params.action,
      at: new Date().toISOString(),
    },
  });

  // Notify kicked/banned client immediately (works both if channel is already subscribed or new)
  if (isSupabaseConfigured && supabase) {
    const ch = supabase.channel(`room_events:${room.code}`);
    const broadcastPayload = {
      type: 'broadcast' as const,
      event: 'moderation',
      payload: {
        targetParticipantId: params.targetParticipantId,
        action: params.action,
      },
    };
    if (ch.state === 'joined') {
      void ch.send(broadcastPayload);
    } else {
      ch.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          void ch.send(broadcastPayload);
        }
      });
    }
  } else {
    getLocalBroadcastChannel()?.postMessage({
      type:
        params.action === 'kick' ? 'participant_kicked' : 'participant_banned',
      roomCode: room.code,
      targetParticipantId: params.targetParticipantId,
      banScope: params.action === 'ban_global' ? 'host_global' : 'room',
    } satisfies BroadcastEventPayload);
  }

  return updatedRoom;
}

export async function startNextMultiplayerRound(
  roomCode: string,
): Promise<MultiplayerRoom> {
  const room = await fetchRoomByCode(roomCode);
  if (!room) throw new Error('Room not found');

  const nextRoundNum = room.currentRoundNumber + 1;
  const drawnLetter = drawNextLatinLetter(
    room.usedLetters,
    room.settings.includeRareLatinLetters,
  );

  const newRound: RoundRecord = {
    roundNumber: nextRoundNum,
    letter: drawnLetter,
    startedAt: new Date().toISOString(),
    stoppedByParticipantId: null,
    stoppedByDisplayName: null,
    countdownEndsAt: null,
    submissions: {},
    results: {},
    roundScores: {},
    varChallenges: [],
    readyForNextRound: [],
  };

  const resetParticipants = room.participants.map((p) => ({
    ...p,
    hasSubmittedCurrentRound: false,
    filledCountCurrentRound: 0,
  }));

  return saveRoomState({
    ...room,
    phase: 'round_active',
    currentRoundNumber: nextRoundNum,
    usedLetters: [...room.usedLetters, drawnLetter],
    participants: resetParticipants,
    rounds: [...room.rounds, newRound],
  });
}

export async function syncDraftAnswersInRoom(params: {
  roomCode: string;
  participantId: string;
  answers: RoundAnswersMap;
  filledCount: number;
}): Promise<void> {
  const room = await fetchRoomByCode(params.roomCode);
  if (!room || room.phase !== 'round_active') return;

  const currentIdx = room.rounds.length - 1;
  if (currentIdx < 0) return;

  const rounds = [...room.rounds];
  const round = { ...rounds[currentIdx] };
  round.submissions = {
    ...round.submissions,
    [params.participantId]: params.answers,
  };
  rounds[currentIdx] = round;

  const participants = room.participants.map((p) =>
    p.participantId === params.participantId
      ? { ...p, filledCountCurrentRound: params.filledCount }
      : p,
  );

  await saveRoomState({
    ...room,
    participants,
    rounds,
  });
}

export async function triggerStopFootbusInRoom(params: {
  roomCode: string;
  participantId: string;
  displayName: string;
  answers: RoundAnswersMap;
}): Promise<MultiplayerRoom> {
  const room = await fetchRoomByCode(params.roomCode);
  if (!room || room.phase !== 'round_active') {
    if (!room) throw new Error('Room not found');
    return room;
  }

  const currentIdx = room.rounds.length - 1;
  const rounds = [...room.rounds];
  const round = { ...rounds[currentIdx] };

  round.submissions = {
    ...round.submissions,
    [params.participantId]: params.answers,
  };

  if (!round.stoppedByParticipantId) {
    round.stoppedByParticipantId = params.participantId;
    round.stoppedByDisplayName = params.displayName;
    if (room.settings.stopMode === 'countdown_10s') {
      round.countdownEndsAt = new Date(Date.now() + 10_000).toISOString();
    }
  }

  rounds[currentIdx] = round;

  const participants = room.participants.map((p) =>
    p.participantId === params.participantId
      ? { ...p, hasSubmittedCurrentRound: true }
      : p,
  );

  const saved = await saveRoomState({
    ...room,
    participants,
    rounds,
  });

  if (room.settings.stopMode === 'immediate') {
    return finalizeAndValidateCurrentRound(params.roomCode);
  }

  return saved;
}

export async function finalizeAndValidateCurrentRound(
  roomCode: string,
): Promise<MultiplayerRoom> {
  const room = await fetchRoomByCode(roomCode);
  if (!room) throw new Error('Room not found');
  if (room.phase !== 'round_active') return room;

  // Move to validating phase so duplicate triggers don't double-score
  await saveRoomState({ ...room, phase: 'round_validating' });

  const latestRoom = (await fetchRoomByCode(roomCode)) ?? room;
  const currentIdx = latestRoom.rounds.length - 1;
  const round = { ...latestRoom.rounds[currentIdx] };
  const activeCategories = latestRoom.settings.activeCategories;

  const rawValidationByParticipant: Record<
    string,
    Partial<Record<CategoryId, ValidatedCellResult>>
  > = {};

  await Promise.all(
    latestRoom.participants.map(async (participant) => {
      rawValidationByParticipant[participant.participantId] = {};
      const playerAnswers = round.submissions[participant.participantId] ?? {};

      await Promise.all(
        activeCategories.map(async (cat) => {
          const rawVal = playerAnswers[cat] ?? '';
          const result = await validateAnswer(cat, round.letter, rawVal);
          rawValidationByParticipant[participant.participantId][cat] = result;
        }),
      );
    }),
  );

  const { resultsByParticipant, roundScoresByParticipant } =
    computeMultiplayerRoundScores(rawValidationByParticipant, activeCategories);

  round.results = resultsByParticipant;
  round.roundScores = roundScoresByParticipant;
  round.endedAt = new Date().toISOString();

  const updatedRounds = [...latestRoom.rounds];
  updatedRounds[currentIdx] = round;

  // Recompute totalScore across all completed rounds cleanly (idempotent!)
  const updatedParticipants = latestRoom.participants.map((p) => {
    const sum = updatedRounds.reduce(
      (acc, r) => acc + (r.roundScores[p.participantId] ?? 0),
      0,
    );
    return { ...p, totalScore: sum };
  });

  return saveRoomState({
    ...latestRoom,
    phase: 'round_results',
    rounds: updatedRounds,
    participants: updatedParticipants,
  });
}

/**
 * VAR System: Any participant can initiate or vote on a VAR challenge for any cell in the current round.
 * Once majority of connected participants vote Approve (or Reject), the cell's validity updates and
 * column scores (20/15/10/0) + total match scores recalculate dynamically!
 */
export async function submitVarChallengeOrVote(params: {
  roomCode: string;
  voterParticipantId: string;
  voterDisplayName?: string;
  targetParticipantId: string;
  targetDisplayName: string;
  category: CategoryId;
  voteApproveChange: boolean;
  reason?: string;
}): Promise<MultiplayerRoom> {
  const room = await fetchRoomByCode(params.roomCode);
  if (!room || room.phase !== 'round_results') {
    if (!room) throw new Error('Room not found');
    return room;
  }

  const currentIdx = room.rounds.length - 1;
  const round = { ...room.rounds[currentIdx] };
  const cell = round.results[params.targetParticipantId]?.[params.category];
  if (!cell || !cell.rawInput.trim()) return room;

  const challengeKey = `${round.roundNumber}:${params.targetParticipantId}:${params.category}`;
  const challenges = [...round.varChallenges];
  let challengeIdx = challenges.findIndex((c) => c.id === challengeKey);

  if (challengeIdx === -1) {
    const cleanReason = (params.reason ?? '').trim();
    if (cleanReason.length < 3) {
      throw new Error('Podaj powód zgłoszenia VAR (min. 3 znaki).');
    }
    const initiator = room.participants.find(
      (p) => p.participantId === params.voterParticipantId,
    );
    const created: VarChallenge = {
      id: challengeKey,
      roundNumber: round.roundNumber,
      targetParticipantId: params.targetParticipantId,
      targetDisplayName: params.targetDisplayName,
      category: params.category,
      rawInput: cell.rawInput,
      proposedValid: !cell.isValid,
      reason: cleanReason,
      initiatedByParticipantId: params.voterParticipantId,
      initiatedByDisplayName:
        params.voterDisplayName ?? initiator?.displayName,
      votesApprove: [params.voterParticipantId],
      votesReject: [],
      resolved: false,
    };
    challenges.push(created);
    challengeIdx = challenges.length - 1;
  } else {
    const existing = { ...challenges[challengeIdx] };
    if (!existing.resolved) {
      existing.votesApprove = existing.votesApprove.filter(
        (id) => id !== params.voterParticipantId,
      );
      existing.votesReject = existing.votesReject.filter(
        (id) => id !== params.voterParticipantId,
      );
      if (params.voteApproveChange) {
        existing.votesApprove.push(params.voterParticipantId);
      } else {
        existing.votesReject.push(params.voterParticipantId);
      }
      challenges[challengeIdx] = existing;
    }
  }

  const activeChallenge = { ...challenges[challengeIdx] };
  const majorityNeeded = Math.floor(room.participants.length / 2) + 1;

  if (!activeChallenge.resolved) {
    if (activeChallenge.votesApprove.length >= majorityNeeded) {
      activeChallenge.resolved = true;
      challenges[challengeIdx] = activeChallenge;

      // Flip validity of the cell and recalculate column & match scores!
      const updatedRawResults = { ...round.results };
      const pCells = { ...(updatedRawResults[params.targetParticipantId] ?? {}) };
      pCells[params.category] = {
        ...cell,
        isValid: activeChallenge.proposedValid,
        normalizedEntity: activeChallenge.proposedValid
          ? normalizeText(cell.rawInput)
          : '',
        canonicalName: cell.canonicalName || cell.rawInput,
        source: 'var_override',
      };
      updatedRawResults[params.targetParticipantId] = pCells;

      const { resultsByParticipant, roundScoresByParticipant } =
        computeMultiplayerRoundScores(
          updatedRawResults,
          room.settings.activeCategories,
        );
      round.results = resultsByParticipant;
      round.roundScores = roundScoresByParticipant;
    } else if (activeChallenge.votesReject.length >= majorityNeeded) {
      activeChallenge.resolved = true;
      challenges[challengeIdx] = activeChallenge;
    }
  }

  round.varChallenges = challenges;
  const updatedRounds = [...room.rounds];
  updatedRounds[currentIdx] = round;

  const updatedParticipants = room.participants.map((p) => ({
    ...p,
    totalScore: updatedRounds.reduce(
      (acc, r) => acc + (r.roundScores[p.participantId] ?? 0),
      0,
    ),
  }));

  return saveRoomState({
    ...room,
    rounds: updatedRounds,
    participants: updatedParticipants,
  });
}

export async function sendRoomChatMessage(params: {
  roomCode: string;
  participantId: string;
  displayName: string;
  avatarUrl?: string | null;
  rankPoints?: number;
  text: string;
  roundNumber: number;
}): Promise<MultiplayerRoom> {
  const cleanText = params.text.trim();
  if (!cleanText) {
    throw new Error('Wiadomość nie może być pusta.');
  }

  const room = await fetchRoomByCode(params.roomCode);
  if (!room) throw new Error('Room not found');

  const newMessage: RoomChatMessage = {
    id: `msg_${crypto.randomUUID()}`,
    participantId: params.participantId,
    displayName: params.displayName,
    avatarUrl: params.avatarUrl ?? null,
    rankPoints: params.rankPoints ?? 0,
    text: cleanText.slice(0, 300),
    roundNumber: params.roundNumber,
    createdAt: new Date().toISOString(),
  };

  const existing = room.chatMessages ?? [];
  const nextMessages = [...existing, newMessage].slice(-100);

  return saveRoomState({
    ...room,
    chatMessages: nextMessages,
  });
}

export async function finishMultiplayerMatch(
  roomCode: string,
): Promise<MultiplayerRoom> {
  const room = await fetchRoomByCode(roomCode);
  if (!room) throw new Error('Room not found');
  return saveRoomState({ ...room, phase: 'match_finished' });
}

export async function resetRoomToLobby(
  roomCode: string,
): Promise<MultiplayerRoom> {
  const room = await fetchRoomByCode(roomCode);
  if (!room) throw new Error('Room not found');

  return saveRoomState({
    ...room,
    phase: 'lobby',
    usedLetters: [],
    currentRoundNumber: 0,
    rounds: [],
    chatMessages: [],
    participants: room.participants.map((p) => ({
      ...p,
      totalScore: 0,
      hasSubmittedCurrentRound: false,
      filledCountCurrentRound: 0,
    })),
  });
}

export function subscribeToRoomUpdates(
  roomCode: string,
  currentParticipantId: string,
  handlers: {
    onRoomChanged: () => void;
    onModerated: (kind: 'kick' | 'ban_room' | 'ban_global') => void;
  },
): () => void {
  const cleanCode = roomCode.trim().toUpperCase();

  if (isSupabaseConfigured && supabase) {
    const sb = supabase;
    const dbChannel = sb
      .channel(`room_db:${cleanCode}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'rooms',
          filter: `code=eq.${cleanCode}`,
        },
        () => {
          handlers.onRoomChanged();
        },
      )
      .subscribe();

    const eventsChannel = sb
      .channel(`room_events:${cleanCode}`)
      .on('broadcast', { event: 'moderation' }, ({ payload }) => {
        if (payload?.targetParticipantId === currentParticipantId) {
          handlers.onModerated(payload.action);
        }
      })
      .subscribe();

    return () => {
      void sb.removeChannel(dbChannel);
      void sb.removeChannel(eventsChannel);
    };
  }

  const bc = getLocalBroadcastChannel();
  const onMessage = (ev: MessageEvent<BroadcastEventPayload>) => {
    const msg = ev.data;
    if (!msg || msg.roomCode !== cleanCode) return;
    if (msg.type === 'room_updated') {
      handlers.onRoomChanged();
    } else if (
      msg.type === 'participant_kicked' &&
      msg.targetParticipantId === currentParticipantId
    ) {
      handlers.onModerated('kick');
    } else if (
      msg.type === 'participant_banned' &&
      msg.targetParticipantId === currentParticipantId
    ) {
      handlers.onModerated(
        msg.banScope === 'host_global' ? 'ban_global' : 'ban_room',
      );
    }
  };

  const onStorage = (ev: StorageEvent) => {
    if (ev.key === LOCAL_ROOMS_KEY) {
      handlers.onRoomChanged();
    }
  };

  bc?.addEventListener('message', onMessage);
  window.addEventListener('storage', onStorage);

  return () => {
    bc?.removeEventListener('message', onMessage);
    window.removeEventListener('storage', onStorage);
  };
}
