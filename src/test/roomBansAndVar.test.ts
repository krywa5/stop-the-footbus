import { beforeEach, describe, expect, it } from 'vitest';
import {
  createMultiplayerRoom,
  finalizeAndValidateCurrentRound,
  joinMultiplayerRoom,
  listPublicRooms,
  moderateRoomParticipant,
  RoomJoinError,
  sendRoomChatMessage,
  startNextMultiplayerRound,
  submitVarChallengeOrVote,
  syncDraftAnswersInRoom,
} from '@/services/roomService';
import { ALL_CATEGORIES, type RoomSettings } from '@/types/game';

const defaultSettings: RoomSettings = {
  totalRounds: 3,
  roundDurationSeconds: 60,
  stopMode: 'countdown_10s',
  activeCategories: [...ALL_CATEGORIES],
  includeRareLatinLetters: false,
};

describe('Multiplayer Rooms — Public/Private Visibility, Kick, Room Ban, Global Host Ban & VAR', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('lists only public waiting rooms on homepage while allowing private rooms to be joined via code', async () => {
    const publicRoom = await createMultiplayerRoom({
      name: 'Publiczna Ekstraklasa',
      isPublic: true,
      maxPlayers: 4,
      settings: defaultSettings,
      hostUserId: 'host_1',
      hostDisplayName: 'HostOne',
      hostAvatarUrl: null,
      hostRankPoints: 20,
    });

    const privateRoom = await createMultiplayerRoom({
      name: 'Tajny Pokój',
      isPublic: false,
      maxPlayers: 4,
      settings: defaultSettings,
      hostUserId: 'host_1',
      hostDisplayName: 'HostOne',
      hostAvatarUrl: null,
      hostRankPoints: 20,
    });

    expect(publicRoom.code).toHaveLength(6);
    expect(privateRoom.code).toHaveLength(6);

    const listed = await listPublicRooms();
    expect(listed.map((r) => r.code)).toContain(publicRoom.code);
    expect(listed.map((r) => r.code)).not.toContain(privateRoom.code);

    // Another user can join the private room using its 6-char code
    const joinedPrivate = await joinMultiplayerRoom({
      code: privateRoom.code,
      userId: 'player_2',
      displayName: 'PlayerTwo',
      avatarUrl: null,
      rankPoints: 5,
    });
    expect(joinedPrivate.participants).toHaveLength(2);
  });

  it('enforces Kick (can rejoin), Room Ban (blocked from room), and Global Host Ban (blocked from all rooms of host)', async () => {
    const roomA = await createMultiplayerRoom({
      name: 'Pokój A',
      isPublic: true,
      maxPlayers: 4,
      settings: defaultSettings,
      hostUserId: 'host_master',
      hostDisplayName: 'HostMaster',
      hostAvatarUrl: null,
      hostRankPoints: 50,
    });

    // Player B joins Room A
    await joinMultiplayerRoom({
      code: roomA.code,
      userId: 'player_b',
      displayName: 'GraczB',
      avatarUrl: null,
      rankPoints: 10,
    });

    // 1. KICK: Player B is removed with durable lastModeration='kick' notice, and CAN rejoin Room A manually
    const afterKick = await moderateRoomParticipant({
      roomCode: roomA.code,
      targetParticipantId: 'user_player_b',
      action: 'kick',
    });
    expect(afterKick.participants).toHaveLength(1);
    expect(afterKick.lastModeration?.targetParticipantId).toBe('user_player_b');
    expect(afterKick.lastModeration?.action).toBe('kick');

    const rejoined = await joinMultiplayerRoom({
      code: roomA.code,
      userId: 'player_b',
      displayName: 'GraczB',
      avatarUrl: null,
      rankPoints: 10,
    });
    expect(rejoined.participants).toHaveLength(2);

    // 2. ROOM BAN: Player B is banned from Room A -> cannot rejoin Room A, CAN join Room B
    await moderateRoomParticipant({
      roomCode: roomA.code,
      targetParticipantId: 'user_player_b',
      action: 'ban_room',
    });

    await expect(
      joinMultiplayerRoom({
        code: roomA.code,
        userId: 'player_b',
        displayName: 'GraczB',
        avatarUrl: null,
        rankPoints: 10,
      }),
    ).rejects.toThrowError(new RoomJoinError('banned_from_room'));

    // Host creates a second public Room B
    const roomB = await createMultiplayerRoom({
      name: 'Pokój B',
      isPublic: true,
      maxPlayers: 4,
      settings: defaultSettings,
      hostUserId: 'host_master',
      hostDisplayName: 'HostMaster',
      hostAvatarUrl: null,
      hostRankPoints: 50,
    });

    // Player B can still join Room B (since ban was room-only)
    await joinMultiplayerRoom({
      code: roomB.code,
      userId: 'player_b',
      displayName: 'GraczB',
      avatarUrl: null,
      rankPoints: 10,
    });

    // 3. GLOBAL HOST BAN: Host bans Player B globally -> blocked even from future public Room C!
    await moderateRoomParticipant({
      roomCode: roomB.code,
      targetParticipantId: 'user_player_b',
      action: 'ban_global',
    });

    const roomC = await createMultiplayerRoom({
      name: 'Pokój C Publiczny',
      isPublic: true,
      maxPlayers: 4,
      settings: defaultSettings,
      hostUserId: 'host_master',
      hostDisplayName: 'HostMaster',
      hostAvatarUrl: null,
      hostRankPoints: 50,
    });

    await expect(
      joinMultiplayerRoom({
        code: roomC.code,
        userId: 'player_b',
        displayName: 'GraczB',
        avatarUrl: null,
        rankPoints: 10,
      }),
    ).rejects.toThrowError(new RoomJoinError('banned_by_host_globally'));
  });

  it('supports VAR majority vote to override an answer and dynamically recalculates scores', async () => {
    const room = await createMultiplayerRoom({
      name: 'Pokój VAR',
      isPublic: true,
      maxPlayers: 4,
      settings: {
        ...defaultSettings,
        activeCategories: ['term'],
      },
      hostUserId: 'u1',
      hostDisplayName: 'Host',
      hostAvatarUrl: null,
      hostRankPoints: 0,
    });

    await joinMultiplayerRoom({
      code: room.code,
      userId: 'u2',
      displayName: 'Gracz2',
      avatarUrl: null,
      rankPoints: 0,
    });

    const active = await startNextMultiplayerRound(room.code);
    const letter = active.rounds[0].letter;

    // Player 2 submits an unrecognized slang term starting with the drawn letter
    const customSlang = `${letter}uperzagranie`;
    await syncDraftAnswersInRoom({
      roomCode: room.code,
      participantId: 'user_u2',
      answers: { term: customSlang },
      filledCount: 1,
    });

    const validated = await finalizeAndValidateCurrentRound(room.code);
    expect(validated.rounds[0].results.user_u2.term?.isValid).toBe(false);
    expect(validated.rounds[0].roundScores.user_u2).toBe(0);

    // Initiating VAR without a reason is rejected
    await expect(
      submitVarChallengeOrVote({
        roomCode: room.code,
        voterParticipantId: 'user_u2',
        targetParticipantId: 'user_u2',
        targetDisplayName: 'Gracz2',
        category: 'term',
        voteApproveChange: true,
        reason: ' ',
      }),
    ).rejects.toThrowError(/powód/i);

    // Player 2 initiates VAR with a required reason (1/2 votes -> majority in 2-player room is 2)
    const afterFirstVote = await submitVarChallengeOrVote({
      roomCode: room.code,
      voterParticipantId: 'user_u2',
      voterDisplayName: 'Gracz2',
      targetParticipantId: 'user_u2',
      targetDisplayName: 'Gracz2',
      category: 'term',
      voteApproveChange: true,
      reason: 'To znane określenie używane przez komentatorów',
    });
    expect(afterFirstVote.rounds[0].varChallenges[0].resolved).toBe(false);
    expect(afterFirstVote.rounds[0].varChallenges[0].reason).toBe(
      'To znane określenie używane przez komentatorów',
    );
    expect(
      afterFirstVote.rounds[0].varChallenges[0].initiatedByDisplayName,
    ).toBe('Gracz2');

    // Host also votes to approve (2/2 votes -> majority reached -> flipped to valid & 20 pts sole valid!)
    const afterSecondVote = await submitVarChallengeOrVote({
      roomCode: room.code,
      voterParticipantId: 'user_u1',
      targetParticipantId: 'user_u2',
      targetDisplayName: 'Gracz2',
      category: 'term',
      voteApproveChange: true,
    });
    expect(afterSecondVote.rounds[0].varChallenges[0].resolved).toBe(true);
    expect(afterSecondVote.rounds[0].results.user_u2.term?.isValid).toBe(true);
    expect(afterSecondVote.rounds[0].results.user_u2.term?.points).toBe(20);
    expect(
      afterSecondVote.participants.find((p) => p.participantId === 'user_u2')
        ?.totalScore,
    ).toBe(20);
  });

  it('sends and persists room chat messages for players', async () => {
    const room = await createMultiplayerRoom({
      name: 'Pokój z Czatem',
      isPublic: true,
      maxPlayers: 4,
      settings: defaultSettings,
      hostUserId: 'u1',
      hostDisplayName: 'HostOne',
      hostAvatarUrl: null,
      hostRankPoints: 15,
    });

    const afterMsg1 = await sendRoomChatMessage({
      roomCode: room.code,
      participantId: 'user_u1',
      displayName: 'HostOne',
      rankPoints: 15,
      text: 'Dobra runda panowie!',
      roundNumber: 1,
    });

    const afterMsg2 = await sendRoomChatMessage({
      roomCode: room.code,
      participantId: 'user_u2',
      displayName: 'Gracz2',
      rankPoints: 0,
      text: 'Dzięki, zaraz zgłaszam VAR!',
      roundNumber: 1,
    });

    expect(afterMsg1.chatMessages).toHaveLength(1);
    expect(afterMsg2.chatMessages).toHaveLength(2);
    expect(afterMsg2.chatMessages?.[0].text).toBe('Dobra runda panowie!');
    expect(afterMsg2.chatMessages?.[1].displayName).toBe('Gracz2');
  });
});
