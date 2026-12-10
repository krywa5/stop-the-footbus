import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  Ban,
  Check,
  Copy,
  Globe2,
  Loader2,
  Lock,
  LogOut,
  MoreVertical,
  Play,
  ShieldAlert,
  UserMinus,
  Users,
} from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button, buttonVariants } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PlayerIdentityBadge } from '@/components/game/PlayerIdentityBadge';
import { RoundActiveBoard } from '@/components/game/RoundActiveBoard';
import { RoundResultsTable } from '@/components/game/RoundResultsTable';
import { MatchPodiumView } from '@/components/game/MatchPodiumView';
import { AUTH_PROFILE_QUERY_KEY, useAuthProfile } from '@/hooks/useAuthProfile';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import {
  fetchRoomByCode,
  finalizeAndValidateCurrentRound,
  finishMultiplayerMatch,
  getOrCreateTabParticipantId,
  joinMultiplayerRoom,
  leaveMultiplayerRoom,
  moderateRoomParticipant,
  resetRoomToLobby,
  RoomJoinError,
  sendRoomChatMessage,
  startNextMultiplayerRound,
  subscribeToRoomUpdates,
  submitVarChallengeOrVote,
  syncDraftAnswersInRoom,
  triggerStopFootbusInRoom,
} from '@/services/roomService';
import { recordCompletedMatchForUser } from '@/services/historyAndLeaderboardService';
import { resolveProfileDisplayName } from '@/lib/utils';
import { showToast } from '@/store/useToastStore';
import type { CategoryId, JoinRoomErrorReason, RoundAnswersMap } from '@/types/game';

export const MultiplayerRoomPage: React.FC = () => {
  const { t } = useTranslation();
  const { code } = useParams({ from: '/room/$code' });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: profile, isLoading: authLoading } = useAuthProfile();

  const guestNick = usePreferencesStore((s) => s.guestNick);
  const setGuestNick = usePreferencesStore((s) => s.setGuestNick);

  const [nickDraft, setNickDraft] = useState(guestNick);
  const [joinBlockReason, setJoinBlockReason] =
    useState<JoinRoomErrorReason | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [rankPointsAwarded, setRankPointsAwarded] = useState(0);

  const recordedMatchCycleRef = useRef<string | null>(null);
  const wasParticipantRef = useRef(false);
  const isLeavingOrRemovedRef = useRef(false);
  const joinInFlightRef = useRef(false);
  const participantId = getOrCreateTabParticipantId(profile?.id ?? null);

  // Reset per-room lifecycle guards when navigating to a different room code
  useEffect(() => {
    wasParticipantRef.current = false;
    isLeavingOrRemovedRef.current = false;
    joinInFlightRef.current = false;
    setJoinBlockReason(null);
  }, [code]);

  const roomQueryKey = ['room', code.toUpperCase()] as const;

  const roomQuery = useQuery({
    queryKey: roomQueryKey,
    queryFn: () => fetchRoomByCode(code),
    refetchInterval: 2500,
  });

  const room = roomQuery.data;
  const isParticipant = Boolean(
    room?.participants.some((p) => p.participantId === participantId),
  );
  const currentParticipant = room?.participants.find(
    (p) => p.participantId === participantId,
  );
  const isHost = Boolean(currentParticipant?.isHost);

  const getErrorText = useCallback(
    (reason: JoinRoomErrorReason): string => {
      switch (reason) {
        case 'banned_from_room':
          return t('moderation.bannedFromRoomError');
        case 'banned_by_host_globally':
          return t('moderation.bannedByHostGloballyError');
        case 'room_full':
          return t('moderation.roomFullError');
        case 'game_already_started':
          return t('moderation.gameStartedError');
        default:
          return t('moderation.roomNotFoundError');
      }
    },
    [t],
  );

  const performJoin = useCallback(
    async (displayName: string) => {
      if (joinInFlightRef.current || isLeavingOrRemovedRef.current) return;
      joinInFlightRef.current = true;
      try {
        await joinMultiplayerRoom({
          code,
          userId: profile?.id ?? null,
          displayName,
          avatarUrl: profile?.avatarUrl ?? null,
          rankPoints: profile?.rankPoints ?? 0,
        });
        wasParticipantRef.current = true;
        setJoinBlockReason(null);
        await queryClient.invalidateQueries({ queryKey: roomQueryKey });
      } catch (err) {
        if (err instanceof RoomJoinError) {
          setJoinBlockReason(err.reason);
        } else {
          showToast(
            'Nie udało się dołączyć do pokoju',
            err instanceof Error ? err.message : undefined,
            'destructive',
          );
        }
      } finally {
        joinInFlightRef.current = false;
      }
    },
    [code, profile, queryClient, roomQueryKey],
  );

  // Track when the current user is confirmed inside the room
  useEffect(() => {
    if (isParticipant) {
      wasParticipantRef.current = true;
    }
  }, [isParticipant]);

  // Detect removal (kick or ban) from durable room state even if a realtime broadcast packet was missed
  useEffect(() => {
    if (
      !room ||
      isParticipant ||
      !wasParticipantRef.current ||
      isLeavingOrRemovedRef.current
    ) {
      return;
    }

    isLeavingOrRemovedRef.current = true;
    const mod =
      room.lastModeration?.targetParticipantId === participantId
        ? room.lastModeration.action
        : 'kick';

    if (mod === 'ban_room') {
      setJoinBlockReason('banned_from_room');
      showToast(t('moderation.bannedFromRoomError'), undefined, 'destructive');
    } else if (mod === 'ban_global') {
      setJoinBlockReason('banned_by_host_globally');
      showToast(
        t('moderation.bannedByHostGloballyError'),
        undefined,
        'destructive',
      );
    } else {
      showToast(t('moderation.kickedNotice'), undefined, 'destructive');
      void navigate({ to: '/' });
    }
  }, [room, isParticipant, participantId, navigate, t]);

  // Auto-join on initial entry ONLY (never auto-rejoin after being kicked or leaving!)
  useEffect(() => {
    if (
      authLoading ||
      !room ||
      isParticipant ||
      joinBlockReason ||
      wasParticipantRef.current ||
      isLeavingOrRemovedRef.current
    ) {
      return;
    }

    if (profile) {
      void performJoin(resolveProfileDisplayName(profile));
    } else if (guestNick.trim().length >= 2) {
      void performJoin(guestNick.trim());
    }
  }, [
    authLoading,
    room,
    isParticipant,
    joinBlockReason,
    profile,
    guestNick,
    performJoin,
  ]);

  // Subscribe to Realtime updates & kick/ban events
  useEffect(() => {
    const unsub = subscribeToRoomUpdates(code, participantId, {
      onRoomChanged: () => {
        void queryClient.invalidateQueries({ queryKey: roomQueryKey });
      },
      onModerated: (kind) => {
        if (isLeavingOrRemovedRef.current) return;
        isLeavingOrRemovedRef.current = true;
        if (kind === 'kick') {
          showToast(t('moderation.kickedNotice'), undefined, 'destructive');
          void navigate({ to: '/' });
        } else if (kind === 'ban_room') {
          setJoinBlockReason('banned_from_room');
          showToast(t('moderation.bannedFromRoomError'), undefined, 'destructive');
        } else {
          setJoinBlockReason('banned_by_host_globally');
          showToast(
            t('moderation.bannedByHostGloballyError'),
            undefined,
            'destructive',
          );
        }
      },
    });
    return unsub;
  }, [code, participantId, queryClient, roomQueryKey, navigate, t]);

  // Record completed match history & rank points for logged-in user when match finishes
  useEffect(() => {
    if (!room || room.phase !== 'match_finished' || !profile || !currentParticipant) {
      return;
    }

    const matchCycleKey = `${room.id}:${room.rounds.length}:${
      room.rounds[room.rounds.length - 1]?.endedAt ?? ''
    }`;
    if (recordedMatchCycleRef.current === matchCycleKey) return;
    recordedMatchCycleRef.current = matchCycleKey;

    const sorted = [...room.participants].sort(
      (a, b) => b.totalScore - a.totalScore,
    );
    const topScore = sorted[0]?.totalScore ?? 0;
    const isWinner =
      currentParticipant.totalScore === topScore &&
      (room.participants.length === 1 || topScore > 0);
    const placement = isWinner
      ? 1
      : sorted.findIndex((p) => p.participantId === participantId) + 1;

    recordCompletedMatchForUser({
      userId: profile.id,
      mode: 'multi',
      score: currentParticipant.totalScore,
      roundsPlayed: room.rounds.length,
      playersCount: room.participants.length,
      placement: Math.max(1, placement),
      isWinner,
      roomCode: room.code,
    })
      .then(async (res) => {
        setRankPointsAwarded(res.rankPointsAwarded);
        await queryClient.invalidateQueries({
          queryKey: AUTH_PROFILE_QUERY_KEY,
        });
        await queryClient.invalidateQueries({ queryKey: ['history'] });
      })
      .catch(() => undefined);
  }, [room, profile, currentParticipant, participantId, queryClient]);

  const handleCopyCode = async () => {
    await navigator.clipboard.writeText(code.toUpperCase());
    setCopiedCode(true);
    showToast(t('common.copied'), `Kod pokoju: ${code.toUpperCase()}`, 'success');
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleLeave = async () => {
    isLeavingOrRemovedRef.current = true;
    await leaveMultiplayerRoom(code, participantId);
    void navigate({ to: '/' });
  };

  const handleModerate = async (
    targetId: string,
    action: 'kick' | 'ban_room' | 'ban_global',
  ) => {
    await moderateRoomParticipant({
      roomCode: code,
      targetParticipantId: targetId,
      action,
    });
    await queryClient.invalidateQueries({ queryKey: roomQueryKey });
  };

  // 1. Banned or Blocked state
  if (joinBlockReason) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <Card className="border-red-500/60 bg-red-950/30">
          <CardHeader className="text-center">
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-red-500/20 text-red-400">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <CardTitle>Brak dostępu do pokoju #{code.toUpperCase()}</CardTitle>
            <CardDescription className="text-red-200 font-medium pt-1">
              {getErrorText(joinBlockReason)}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex justify-center">
            <Button asChild variant="outline">
              <Link to="/">{t('common.backHome')}</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // 2. Loading or Not Found
  if (roomQuery.isLoading || authLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
      </div>
    );
  }

  if (!room) {
    return (
      <div className="mx-auto max-w-md py-12 text-center space-y-4">
        <Card>
          <CardHeader>
            <CardTitle>{t('moderation.roomNotFoundError')}</CardTitle>
          </CardHeader>
          <CardContent>
            <Button asChild>
              <Link to="/">{t('common.backHome')}</Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isLeavingOrRemovedRef.current) {
    return null;
  }

  // 3. Guest Nick Prompt (only when user is NOT logged in and hasn't provided a nick yet)
  if (!isParticipant && !profile) {
    return (
      <div className="mx-auto max-w-md py-10">
        <Card>
          <CardHeader>
            <CardTitle>Dołącz do pokoju „{room.name}”</CardTitle>
            <CardDescription>
              Podaj swój nick, aby wejść do pokoju bez zakładania konta.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = nickDraft.trim();
                if (clean.length < 2) {
                  showToast(t('home.nickRequiredError'), undefined, 'destructive');
                  return;
                }
                setGuestNick(clean);
                void performJoin(clean);
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="room-guest-nick">
                  {t('home.guestNickLabel')}
                </Label>
                <Input
                  id="room-guest-nick"
                  maxLength={24}
                  value={nickDraft}
                  onChange={(e) => setNickDraft(e.target.value)}
                  placeholder={t('home.guestNickPlaceholder')}
                />
              </div>
              <Button type="submit" size="lg" className="w-full">
                {t('home.joinBtn')}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  const currentRound = room.rounds[room.rounds.length - 1];

  return (
    <div className="space-y-5 pb-12">
      {/* Room Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card/80 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-base sm:text-lg font-extrabold">{room.name}</h1>
          <Badge variant="outline" className="gap-1">
            {room.isPublic ? (
              <>
                <Globe2 className="h-3 w-3 text-emerald-400" />
                Publiczny
              </>
            ) : (
              <>
                <Lock className="h-3 w-3 text-amber-400" />
                Prywatny
              </>
            )}
          </Badge>
          <button
            type="button"
            onClick={() => void handleCopyCode()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-2.5 py-1 text-xs font-mono font-bold text-emerald-200 hover:bg-emerald-900/50 transition-colors"
          >
            <span>
              {t('game.roomCodeLabel')} {room.code}
            </span>
            {copiedCode ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        <Button variant="ghost" size="sm" onClick={() => void handleLeave()}>
          <LogOut className="h-4 w-4" />
          {t('game.leaveRoomBtn')}
        </Button>
      </div>

      {/* PHASE 1: LOBBY */}
      {room.phase === 'lobby' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-8">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-emerald-400" />
                  Zawodnicy w pokoju ({room.participants.length} /{' '}
                  {room.maxPlayers})
                </CardTitle>
              </div>
              <CardDescription>
                Udostępnij kod <strong>{room.code}</strong> znajomym, aby dołączyli do stołu.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-2.5">
              {room.participants.map((p) => (
                <div
                  key={p.participantId}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border bg-secondary/35 p-3"
                >
                  <PlayerIdentityBadge
                    displayName={p.displayName}
                    avatarUrl={p.avatarUrl}
                    rankPoints={p.rankPoints}
                    isHost={p.isHost}
                    isCurrentUser={p.participantId === participantId}
                    youLabel={t('common.you')}
                  />

                  {isHost && !p.isHost && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          className={buttonVariants({ variant: 'ghost', size: 'icon' })}
                          aria-label="Moderuj gracza"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem
                          onClick={() =>
                            void handleModerate(p.participantId, 'kick')
                          }
                        >
                          <UserMinus className="h-4 w-4 text-amber-400" />
                          {t('moderation.kickBtn')}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          onClick={() =>
                            void handleModerate(p.participantId, 'ban_room')
                          }
                          className="text-red-300 focus:text-red-200"
                        >
                          <Ban className="h-4 w-4" />
                          {t('moderation.banRoomBtn')}
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          onClick={() =>
                            void handleModerate(p.participantId, 'ban_global')
                          }
                          className="text-red-400 font-semibold focus:text-red-300"
                        >
                          <ShieldAlert className="h-4 w-4" />
                          {t('moderation.banGlobalBtn')}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="lg:col-span-4 flex flex-col justify-between">
            <CardHeader>
              <CardTitle>Zasady meczu</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2 text-xs text-muted-foreground">
                <div className="flex justify-between py-1 border-b border-border/50">
                  <span>Liczba rund:</span>
                  <strong className="text-foreground">
                    {room.settings.totalRounds}
                  </strong>
                </div>
                <div className="flex justify-between py-1 border-b border-border/50">
                  <span>Czas na rundę:</span>
                  <strong className="text-foreground">
                    {room.settings.roundDurationSeconds}s
                  </strong>
                </div>
                <div className="flex justify-between py-1 border-b border-border/50">
                  <span>Tryb STOP:</span>
                  <strong className="text-foreground">
                    {room.settings.stopMode === 'countdown_10s'
                      ? '10s odliczania'
                      : 'Natychmiastowy (0s)'}
                  </strong>
                </div>
                <div className="flex justify-between py-1 border-b border-border/50">
                  <span>Kategorie:</span>
                  <strong className="text-foreground">
                    {room.settings.activeCategories.length} aktywnych
                  </strong>
                </div>
                <div className="flex justify-between py-1">
                  <span>Alfabet:</span>
                  <strong className="text-foreground">
                    Łaciński{' '}
                    {room.settings.includeRareLatinLetters
                      ? '(z Q, V, X, Y)'
                      : '(standard)'}
                  </strong>
                </div>
              </div>

              {isHost ? (
                <Button
                  size="lg"
                  className="w-full"
                  onClick={() =>
                    void startNextMultiplayerRound(room.code).then(() =>
                      queryClient.invalidateQueries({ queryKey: roomQueryKey }),
                    )
                  }
                >
                  <Play className="h-4 w-4 fill-current" />
                  {t('game.startMatchBtn')}
                </Button>
              ) : (
                <div className="rounded-xl border border-border bg-secondary/40 p-3 text-center text-xs text-muted-foreground">
                  {t('game.waitingForHost')}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* PHASE 2: ACTIVE ROUND */}
      {room.phase === 'round_active' && currentRound && (
        <RoundActiveBoard
          mode="multi"
          roundNumber={currentRound.roundNumber}
          totalRounds={room.settings.totalRounds}
          letter={currentRound.letter}
          activeCategories={room.settings.activeCategories}
          roundStartedAt={currentRound.startedAt}
          roundDurationSeconds={room.settings.roundDurationSeconds}
          countdownEndsAt={currentRound.countdownEndsAt}
          stoppedByDisplayName={currentRound.stoppedByDisplayName}
          participants={room.participants}
          currentParticipantId={participantId}
          hasSubmitted={Boolean(currentParticipant?.hasSubmittedCurrentRound)}
          onDraftChange={(answers, filledCount) => {
            void syncDraftAnswersInRoom({
              roomCode: room.code,
              participantId,
              answers,
              filledCount,
            });
          }}
          onStopFootbus={async (answers: RoundAnswersMap) => {
            await triggerStopFootbusInRoom({
              roomCode: room.code,
              participantId,
              displayName:
                currentParticipant?.displayName ?? t('common.guest'),
              answers,
            });
            await queryClient.invalidateQueries({ queryKey: roomQueryKey });
          }}
          onTimeExpired={async (answers: RoundAnswersMap) => {
            await syncDraftAnswersInRoom({
              roomCode: room.code,
              participantId,
              answers,
              filledCount: Object.values(answers).filter(
                (v) => (v ?? '').trim().length >= 2,
              ).length,
            });
            // Host (or first connected client fallback) triggers round validation
            if (isHost || room.participants[0]?.participantId === participantId) {
              await finalizeAndValidateCurrentRound(room.code);
              await queryClient.invalidateQueries({ queryKey: roomQueryKey });
            }
          }}
        />
      )}

      {/* PHASE 3: VALIDATING */}
      {room.phase === 'round_validating' && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
            <p className="text-sm font-semibold">{t('game.validatingTitle')}</p>
          </CardContent>
        </Card>
      )}

      {/* PHASE 4: ROUND RESULTS & VAR */}
      {room.phase === 'round_results' && currentRound && (
        <RoundResultsTable
          mode="multi"
          round={currentRound}
          isFinalRound={
            currentRound.roundNumber >= room.settings.totalRounds
          }
          activeCategories={room.settings.activeCategories}
          participants={room.participants}
          currentParticipantId={participantId}
          isHost={isHost}
          chatMessages={room.chatMessages ?? []}
          onSendChatMessage={async (text) => {
            await sendRoomChatMessage({
              roomCode: room.code,
              participantId,
              displayName:
                currentParticipant?.displayName ?? t('common.guest'),
              avatarUrl: currentParticipant?.avatarUrl ?? null,
              rankPoints: currentParticipant?.rankPoints ?? 0,
              text,
              roundNumber: currentRound.roundNumber,
            });
            await queryClient.invalidateQueries({ queryKey: roomQueryKey });
          }}
          onTriggerOrVoteVar={async (params: {
            targetParticipantId: string;
            targetDisplayName: string;
            category: CategoryId;
            voteApproveChange: boolean;
            reason?: string;
          }) => {
            await submitVarChallengeOrVote({
              roomCode: room.code,
              voterParticipantId: participantId,
              voterDisplayName:
                currentParticipant?.displayName ?? t('common.guest'),
              ...params,
            });
            await queryClient.invalidateQueries({ queryKey: roomQueryKey });
          }}
          onProceedNext={async () => {
            if (currentRound.roundNumber >= room.settings.totalRounds) {
              await finishMultiplayerMatch(room.code);
            } else {
              await startNextMultiplayerRound(room.code);
            }
            await queryClient.invalidateQueries({ queryKey: roomQueryKey });
          }}
        />
      )}

      {/* PHASE 5: MATCH FINISHED PODIUM */}
      {room.phase === 'match_finished' && (
        <MatchPodiumView
          mode="multi"
          participants={room.participants}
          currentParticipantId={participantId}
          roundsPlayed={room.rounds.length}
          rankPointsAwarded={rankPointsAwarded}
          isAuthenticated={Boolean(profile)}
          canRestart={isHost}
          onPlayAgain={async () => {
            setRankPointsAwarded(0);
            await resetRoomToLobby(room.code);
            await queryClient.invalidateQueries({ queryKey: roomQueryKey });
          }}
        />
      )}
    </div>
  );
};
