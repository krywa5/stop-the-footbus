import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { RoundActiveBoard } from '@/components/game/RoundActiveBoard';
import { RoundResultsTable } from '@/components/game/RoundResultsTable';
import { MatchPodiumView } from '@/components/game/MatchPodiumView';
import { AUTH_PROFILE_QUERY_KEY, useAuthProfile } from '@/hooks/useAuthProfile';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { useSingleConfigStore } from '@/store/useSingleConfigStore';
import { drawNextLatinLetter, validateAnswer } from '@/lib/answerValidator';
import { computeSingleplayerRoundScore } from '@/lib/scoring';
import { recordCompletedMatchForUser } from '@/services/historyAndLeaderboardService';
import { resolveProfileDisplayName } from '@/lib/utils';
import type {
  CategoryId,
  LatinLetter,
  RoomParticipant,
  RoundAnswersMap,
  RoundRecord,
  ValidatedCellResult,
} from '@/types/game';

type SinglePhase = 'round_active' | 'validating' | 'round_results' | 'finished';

export const SingleplayerPage: React.FC = () => {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { data: profile } = useAuthProfile();
  const guestNick = usePreferencesStore((s) => s.guestNick);
  const settings = useSingleConfigStore((s) => s.settings);

  const playerDisplayName = profile
    ? resolveProfileDisplayName(profile)
    : guestNick.trim() || t('common.guest');

  const soloParticipantId = profile ? `user_${profile.id}` : 'solo_guest';

  const [phase, setPhase] = useState<SinglePhase>('round_active');
  const [usedLetters, setUsedLetters] = useState<LatinLetter[]>(() => [
    drawNextLatinLetter([], settings.includeRareLatinLetters),
  ]);
  const [roundNumber, setRoundNumber] = useState<number>(1);
  const [roundStartedAt, setRoundStartedAt] = useState<string>(() =>
    new Date().toISOString(),
  );
  const [rounds, setRounds] = useState<RoundRecord[]>([]);
  const [totalScore, setTotalScore] = useState<number>(0);
  const [lastTimeBonus, setLastTimeBonus] = useState<number>(0);
  const [rankPointsAwarded, setRankPointsAwarded] = useState<number>(0);

  const recordedMatchRef = useRef(false);
  const currentLetter = usedLetters[usedLetters.length - 1];

  const handleEvaluateRound = useCallback(
    async (answers: RoundAnswersMap, remainingSeconds: number) => {
      setPhase('validating');

      const rawCells: Partial<Record<CategoryId, ValidatedCellResult>> = {};
      await Promise.all(
        settings.activeCategories.map(async (cat) => {
          rawCells[cat] = await validateAnswer(
            cat,
            currentLetter,
            answers[cat] ?? '',
          );
        }),
      );

      const { updatedCells, timeBonus, totalRoundPoints } =
        computeSingleplayerRoundScore(
          rawCells,
          settings.activeCategories,
          remainingSeconds,
          settings.roundDurationSeconds,
        );

      const completedRound: RoundRecord = {
        roundNumber,
        letter: currentLetter,
        startedAt: roundStartedAt,
        endedAt: new Date().toISOString(),
        submissions: { [soloParticipantId]: answers },
        results: { [soloParticipantId]: updatedCells },
        roundScores: { [soloParticipantId]: totalRoundPoints },
        timeBonusByParticipant: { [soloParticipantId]: timeBonus },
        varChallenges: [],
        readyForNextRound: [],
      };

      setLastTimeBonus(timeBonus);
      setRounds((prev) => [...prev, completedRound]);
      setTotalScore((prev) => prev + totalRoundPoints);
      setPhase('round_results');
    },
    [
      currentLetter,
      roundNumber,
      roundStartedAt,
      settings.activeCategories,
      settings.roundDurationSeconds,
      soloParticipantId,
    ],
  );

  const handleProceedNext = async () => {
    if (roundNumber >= settings.totalRounds) {
      setPhase('finished');
      if (profile && !recordedMatchRef.current) {
        recordedMatchRef.current = true;
        try {
          const res = await recordCompletedMatchForUser({
            userId: profile.id,
            mode: 'single',
            score: totalScore,
            roundsPlayed: settings.totalRounds,
            playersCount: 1,
            placement: 1,
            isWinner: true,
          });
          setRankPointsAwarded(res.rankPointsAwarded);
          await queryClient.invalidateQueries({
            queryKey: AUTH_PROFILE_QUERY_KEY,
          });
          await queryClient.invalidateQueries({ queryKey: ['history'] });
        } catch {
          // ignore save error
        }
      }
      return;
    }

    const nextLetter = drawNextLatinLetter(
      usedLetters,
      settings.includeRareLatinLetters,
    );
    setUsedLetters((prev) => [...prev, nextLetter]);
    setRoundNumber((r) => r + 1);
    setRoundStartedAt(new Date().toISOString());
    setPhase('round_active');
  };

  const handleRestartMatch = () => {
    recordedMatchRef.current = false;
    const first = drawNextLatinLetter([], settings.includeRareLatinLetters);
    setUsedLetters([first]);
    setRoundNumber(1);
    setRounds([]);
    setTotalScore(0);
    setLastTimeBonus(0);
    setRankPointsAwarded(0);
    setRoundStartedAt(new Date().toISOString());
    setPhase('round_active');
  };

  // Ensure recordedMatchRef resets on unmount
  useEffect(() => {
    return () => {
      recordedMatchRef.current = false;
    };
  }, []);

  const soloParticipant: RoomParticipant = {
    participantId: soloParticipantId,
    userId: profile?.id ?? null,
    guestToken: 'solo',
    displayName: playerDisplayName,
    avatarUrl: profile?.avatarUrl ?? null,
    rankPoints: profile?.rankPoints ?? 0,
    isHost: true,
    isConnected: true,
    totalScore,
    hasSubmittedCurrentRound: false,
    filledCountCurrentRound: 0,
  };

  return (
    <div className="space-y-4 pb-12">
      <div className="flex items-center justify-between gap-2">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/">
            <ArrowLeft className="h-4 w-4" />
            {t('common.backHome')}
          </Link>
        </Button>

        <div className="text-xs font-semibold text-muted-foreground">
          Tryb Singleplayer • Suma:{' '}
          <strong className="text-emerald-300">{totalScore} pkt</strong>
        </div>
      </div>

      {phase === 'round_active' && (
        <RoundActiveBoard
          mode="single"
          roundNumber={roundNumber}
          totalRounds={settings.totalRounds}
          letter={currentLetter}
          activeCategories={settings.activeCategories}
          roundStartedAt={roundStartedAt}
          roundDurationSeconds={settings.roundDurationSeconds}
          onStopFootbus={(answers, remSec) =>
            void handleEvaluateRound(answers, remSec)
          }
          onTimeExpired={(answers) => void handleEvaluateRound(answers, 0)}
        />
      )}

      {phase === 'validating' && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center gap-3 py-16 text-center">
            <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
            <p className="text-sm font-semibold">{t('game.validatingTitle')}</p>
          </CardContent>
        </Card>
      )}

      {phase === 'round_results' && rounds[rounds.length - 1] && (
        <RoundResultsTable
          mode="single"
          round={rounds[rounds.length - 1]}
          isFinalRound={roundNumber >= settings.totalRounds}
          activeCategories={settings.activeCategories}
          participants={[soloParticipant]}
          currentParticipantId={soloParticipantId}
          isHost
          singleTimeBonus={lastTimeBonus}
          onProceedNext={() => void handleProceedNext()}
        />
      )}

      {phase === 'finished' && (
        <MatchPodiumView
          mode="single"
          participants={[soloParticipant]}
          currentParticipantId={soloParticipantId}
          roundsPlayed={settings.totalRounds}
          rankPointsAwarded={rankPointsAwarded}
          isAuthenticated={Boolean(profile)}
          canRestart
          onPlayAgain={handleRestartMatch}
        />
      )}
    </div>
  );
};
