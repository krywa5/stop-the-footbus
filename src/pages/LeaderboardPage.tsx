import type React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Loader2, Medal, Trophy } from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { PlayerIdentityBadge } from '@/components/game/PlayerIdentityBadge';
import { RankStar } from '@/components/game/RankStar';
import { useAuthProfile } from '@/hooks/useAuthProfile';
import { fetchGlobalLeaderboard } from '@/services/historyAndLeaderboardService';
import { cn, resolveProfileDisplayName } from '@/lib/utils';

export const LeaderboardPage: React.FC = () => {
  const { t } = useTranslation();
  const { data: currentProfile } = useAuthProfile();

  const leaderboardQuery = useQuery({
    queryKey: ['leaderboard'],
    queryFn: fetchGlobalLeaderboard,
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-12">
      <Card className="border-emerald-500/30 pitch-pattern">
        <CardHeader>
          <CardTitle className="flex items-center gap-2.5 text-2xl">
            <Trophy className="h-6 w-6 text-amber-400" />
            {t('leaderboard.title')}
          </CardTitle>
          <CardDescription>{t('leaderboard.subtitle')}</CardDescription>
        </CardHeader>

        <CardContent>
          {leaderboardQuery.isLoading ? (
            <div className="flex justify-center py-12">
              <Loader2 className="h-7 w-7 animate-spin text-emerald-400" />
            </div>
          ) : (
            <div className="space-y-2.5">
              {(leaderboardQuery.data ?? []).map((player, index) => {
                const pos = index + 1;
                const isMe = currentProfile?.id === player.id;

                return (
                  <div
                    key={player.id}
                    className={cn(
                      'flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors',
                      isMe
                        ? 'border-emerald-400/70 bg-emerald-950/35'
                        : pos <= 3
                          ? 'border-amber-400/30 bg-secondary/50'
                          : 'border-border bg-secondary/25',
                    )}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={cn(
                          'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-black',
                          pos === 1
                            ? 'bg-amber-400 text-amber-950'
                            : pos === 2
                              ? 'bg-slate-300 text-slate-900'
                              : pos === 3
                                ? 'bg-amber-700 text-amber-100'
                                : 'bg-card text-muted-foreground',
                        )}
                      >
                        {pos <= 3 ? <Medal className="h-4 w-4" /> : `#${pos}`}
                      </span>

                      <PlayerIdentityBadge
                        displayName={resolveProfileDisplayName(player)}
                        avatarUrl={player.avatarUrl}
                        rankPoints={player.rankPoints}
                        isCurrentUser={isMe}
                        youLabel={t('common.you')}
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                      <RankStar
                        points={player.rankPoints}
                        size="sm"
                        showLabel
                        className="hidden sm:inline-flex"
                      />

                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span>
                          {t('leaderboard.winsCol')}:{' '}
                          <strong className="text-foreground">
                            {player.gamesWon}
                          </strong>
                        </span>
                        <span>•</span>
                        <span>
                          {t('leaderboard.gamesCol')}:{' '}
                          <strong className="text-foreground">
                            {player.gamesPlayed}
                          </strong>
                        </span>
                      </div>

                      <Badge variant="gold" className="font-mono font-bold">
                        {player.rankPoints} pkt
                      </Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};
