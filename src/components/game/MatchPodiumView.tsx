import type React from 'react';
import { useEffect } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Home, Medal, RotateCcw, Sparkles, Trophy } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PlayerIdentityBadge } from '@/components/game/PlayerIdentityBadge';
import { playVictoryFanfare } from '@/lib/soundEffects';
import { cn } from '@/lib/utils';
import type { RoomParticipant } from '@/types/game';

export interface MatchPodiumViewProps {
  mode: 'single' | 'multi';
  participants: RoomParticipant[];
  currentParticipantId: string;
  roundsPlayed: number;
  rankPointsAwarded: number;
  isAuthenticated: boolean;
  canRestart: boolean;
  onPlayAgain: () => void;
}

export const MatchPodiumView: React.FC<MatchPodiumViewProps> = ({
  mode,
  participants,
  currentParticipantId,
  roundsPlayed,
  rankPointsAwarded,
  isAuthenticated,
  canRestart,
  onPlayAgain,
}) => {
  const { t } = useTranslation();

  useEffect(() => {
    playVictoryFanfare();
  }, []);

  const sorted = [...participants].sort((a, b) => b.totalScore - a.totalScore);
  const topScore = sorted[0]?.totalScore ?? 0;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <Card className="border-emerald-500/40 pitch-pattern text-center">
        <CardHeader className="pb-3">
          <div className="mx-auto mb-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-amber-600 text-amber-950 shadow-lg shadow-amber-950/60">
            <Trophy className="h-7 w-7" />
          </div>
          <CardTitle className="text-2xl sm:text-3xl font-black">
            {t('game.matchFinishedTitle')}
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Rozegrano rund: {roundsPlayed}
          </p>
        </CardHeader>

        <CardContent className="space-y-4">
          {isAuthenticated ? (
            rankPointsAwarded > 0 ? (
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/50 bg-emerald-950/70 px-4 py-1.5 text-xs sm:text-sm font-bold text-emerald-200">
                <Sparkles className="h-4 w-4 text-amber-300" />
                {t('game.rankAwardedBanner', { points: rankPointsAwarded })}
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Mecz zapisany w historii konta (min. 3 rundy wymagane do punktów rangi).
              </p>
            )
          ) : (
            <p className="text-xs text-amber-300/90">
              {t('game.loginToSavePrompt')}
            </p>
          )}

          <div className="space-y-2.5 text-left pt-2">
            {sorted.map((p, idx) => {
              const isFirstTieOrWin = p.totalScore === topScore && (mode === 'single' || topScore > 0);
              const place = isFirstTieOrWin ? 1 : idx + 1;

              return (
                <div
                  key={p.participantId}
                  className={cn(
                    'flex items-center justify-between gap-3 rounded-xl border p-3.5 transition-all',
                    place === 1
                      ? 'border-amber-400/70 bg-gradient-to-r from-amber-950/50 to-emerald-950/30'
                      : 'border-border bg-secondary/35',
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={cn(
                        'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg font-black text-sm',
                        place === 1
                          ? 'bg-amber-400 text-amber-950'
                          : place === 2
                            ? 'bg-slate-300 text-slate-900'
                            : place === 3
                              ? 'bg-amber-700 text-amber-100'
                              : 'bg-secondary text-muted-foreground',
                      )}
                    >
                      {place === 1 ? <Medal className="h-4 w-4" /> : `#${place}`}
                    </span>

                    <PlayerIdentityBadge
                      displayName={p.displayName}
                      avatarUrl={p.avatarUrl}
                      rankPoints={p.rankPoints}
                      isHost={p.isHost}
                      isCurrentUser={p.participantId === currentParticipantId}
                      youLabel={t('common.you')}
                    />
                  </div>

                  <Badge
                    variant={place === 1 ? 'gold' : 'outline'}
                    className="text-sm font-extrabold px-3 py-1 shrink-0"
                  >
                    {p.totalScore} {t('common.pointsShort')}
                  </Badge>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-3">
            {canRestart && (
              <Button size="lg" className="w-full sm:w-auto" onClick={onPlayAgain}>
                <RotateCcw className="h-4 w-4" />
                {t('game.playAgainBtn')}
              </Button>
            )}
            <Button
              size="lg"
              variant="outline"
              className="w-full sm:w-auto"
              asChild
            >
              <Link to="/">
                <Home className="h-4 w-4" />
                {t('common.backHome')}
              </Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
