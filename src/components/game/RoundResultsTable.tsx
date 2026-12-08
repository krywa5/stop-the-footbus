import type React from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  Check,
  Scale,
  ThumbsDown,
  ThumbsUp,
  Trophy,
  X,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { PlayerIdentityBadge } from '@/components/game/PlayerIdentityBadge';
import { playVarChime } from '@/lib/soundEffects';
import { cn } from '@/lib/utils';
import type {
  CategoryId,
  RoomParticipant,
  RoundRecord,
  ValidatedCellResult,
} from '@/types/game';

export interface RoundResultsTableProps {
  mode: 'single' | 'multi';
  round: RoundRecord;
  isFinalRound: boolean;
  activeCategories: CategoryId[];
  participants: RoomParticipant[];
  currentParticipantId: string;
  isHost: boolean;
  singleTimeBonus?: number;
  onTriggerOrVoteVar?: (params: {
    targetParticipantId: string;
    targetDisplayName: string;
    category: CategoryId;
    voteApproveChange: boolean;
  }) => void;
  onProceedNext: () => void;
}

export const RoundResultsTable: React.FC<RoundResultsTableProps> = ({
  mode,
  round,
  isFinalRound,
  activeCategories,
  participants,
  currentParticipantId,
  isHost,
  singleTimeBonus = 0,
  onTriggerOrVoteVar,
  onProceedNext,
}) => {
  const { t } = useTranslation();
  const majorityNeeded = Math.floor(participants.length / 2) + 1;
  const openVarChallenges = round.varChallenges.filter((c) => !c.resolved);

  const renderPointsBadge = (cell?: ValidatedCellResult) => {
    if (!cell || !cell.isValid) {
      return (
        <Badge variant="destructive" className="text-[10px]">
          <X className="h-3 w-3" />
          0 {t('common.pointsShort')}
        </Badge>
      );
    }

    if (mode === 'single') {
      return (
        <Badge variant="default" className="text-[10px]">
          <Check className="h-3 w-3" />
          +10 {t('common.pointsShort')}
        </Badge>
      );
    }

    if (cell.points === 20) {
      return (
        <Badge variant="gold" className="text-[10px]">
          +20 {t('common.pointsShort')} • Solo!
        </Badge>
      );
    }
    if (cell.points === 15) {
      return (
        <Badge variant="default" className="text-[10px]">
          +15 {t('common.pointsShort')}
        </Badge>
      );
    }
    return (
      <Badge variant="secondary" className="text-[10px]">
        +10 {t('common.pointsShort')}
      </Badge>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header Summary */}
      <Card className="border-emerald-500/30 pitch-pattern">
        <CardHeader className="pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="text-xl sm:text-2xl">
                {t('game.roundResultsTitle', {
                  round: round.roundNumber,
                  letter: round.letter,
                })}
              </CardTitle>
              {mode === 'single' && singleTimeBonus > 0 && (
                <p className="mt-1 text-xs font-semibold text-emerald-300">
                  {t('game.timeBonusLabel', { bonus: singleTimeBonus })}
                </p>
              )}
            </div>

            {(mode === 'single' || isHost) ? (
              <Button size="lg" onClick={onProceedNext}>
                {isFinalRound ? (
                  <>
                    <Trophy className="h-4 w-4" />
                    {t('game.finishMatchBtn')}
                  </>
                ) : (
                  <>
                    {t('game.nextRoundBtn')}
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </Button>
            ) : (
              <Badge variant="outline" className="px-3 py-1.5 text-xs">
                Oczekiwanie na założyciela pokoju (następna runda)...
              </Badge>
            )}
          </div>
        </CardHeader>
      </Card>

      {/* Active VAR Voting Challenges (Multiplayer) */}
      {mode === 'multi' && openVarChallenges.length > 0 && onTriggerOrVoteVar && (
        <div className="space-y-3">
          {openVarChallenges.map((ch) => {
            const votedApprove = ch.votesApprove.includes(currentParticipantId);
            const votedReject = ch.votesReject.includes(currentParticipantId);

            return (
              <Card
                key={ch.id}
                className="border-amber-400/70 bg-amber-950/35 shadow-lg"
              >
                <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-amber-300 font-bold text-sm">
                      <Scale className="h-4 w-4" />
                      <span>{t('game.varTitle')}</span>
                      <span className="text-xs font-normal text-amber-200/80">
                        (Wymagana większość: {majorityNeeded})
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-foreground">
                      Gracz <strong>{ch.targetDisplayName}</strong> •{' '}
                      <strong>{t(`categories.${ch.category}.label`)}</strong>:{' '}
                      <span className="rounded bg-background/80 px-2 py-0.5 font-bold text-amber-200">
                        „{ch.rawInput}”
                      </span>{' '}
                      → Propozycja:{' '}
                      <strong>
                        {ch.proposedValid ? 'UZNAĆ ODPOWIEDŹ' : 'ODRZUCIĆ ODPOWIEDŹ'}
                      </strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant={votedApprove ? 'default' : 'outline'}
                      onClick={() =>
                        onTriggerOrVoteVar({
                          targetParticipantId: ch.targetParticipantId,
                          targetDisplayName: ch.targetDisplayName,
                          category: ch.category,
                          voteApproveChange: true,
                        })
                      }
                    >
                      <ThumbsUp className="h-3.5 w-3.5" />
                      Za zmianą ({ch.votesApprove.length}/{majorityNeeded})
                    </Button>
                    <Button
                      size="sm"
                      variant={votedReject ? 'destructive' : 'outline'}
                      onClick={() =>
                        onTriggerOrVoteVar({
                          targetParticipantId: ch.targetParticipantId,
                          targetDisplayName: ch.targetDisplayName,
                          category: ch.category,
                          voteApproveChange: false,
                        })
                      }
                    >
                      <ThumbsDown className="h-3.5 w-3.5" />
                      Przeciw ({ch.votesReject.length}/{majorityNeeded})
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Responsive Results Matrix (Cards per Player on Mobile, Full Table on Desktop) */}
      <div className="space-y-4">
        {participants.map((p) => {
          const playerResults = round.results[p.participantId] ?? {};
          const roundPts = round.roundScores[p.participantId] ?? 0;

          return (
            <Card key={p.participantId}>
              <CardContent className="p-4 sm:p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
                  <PlayerIdentityBadge
                    displayName={p.displayName}
                    avatarUrl={p.avatarUrl}
                    rankPoints={p.rankPoints}
                    isHost={p.isHost}
                    isCurrentUser={p.participantId === currentParticipantId}
                    youLabel={t('common.you')}
                  />
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-muted-foreground">
                      Ta runda:{' '}
                      <strong className="text-emerald-300 text-sm">
                        +{roundPts} {t('common.pointsShort')}
                      </strong>
                    </span>
                    <Badge variant="outline" className="font-bold">
                      Suma: {p.totalScore} {t('common.pointsShort')}
                    </Badge>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  {activeCategories.map((cat) => {
                    const cell = playerResults[cat];
                    const hasRaw = Boolean(cell?.rawInput?.trim());
                    const challengeId = `${round.roundNumber}:${p.participantId}:${cat}`;
                    const existingChallenge = round.varChallenges.find(
                      (c) => c.id === challengeId,
                    );

                    return (
                      <div
                        key={cat}
                        className={cn(
                          'flex flex-col justify-between gap-2 rounded-xl border p-3',
                          cell?.isValid
                            ? 'border-emerald-500/30 bg-emerald-950/15'
                            : 'border-border/70 bg-secondary/20',
                        )}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                              {t(`categories.${cat}.label`)}
                            </span>
                            {renderPointsBadge(cell)}
                          </div>

                          <p className="text-sm font-bold text-foreground break-words">
                            {hasRaw ? cell!.rawInput : '—'}
                          </p>

                          {cell?.isValid &&
                            cell.canonicalName &&
                            cell.canonicalName.toLowerCase() !==
                              cell.rawInput.trim().toLowerCase() && (
                              <p className="text-[11px] text-emerald-300/85">
                                ✓ {cell.canonicalName}
                              </p>
                            )}

                          {cell?.source === 'var_override' && (
                            <p className="text-[10px] font-bold uppercase text-amber-300">
                              Decyzja VAR
                            </p>
                          )}
                        </div>

                        {mode === 'multi' &&
                          hasRaw &&
                          onTriggerOrVoteVar &&
                          !existingChallenge?.resolved && (
                            <button
                              type="button"
                              onClick={() => {
                                playVarChime();
                                onTriggerOrVoteVar({
                                  targetParticipantId: p.participantId,
                                  targetDisplayName: p.displayName,
                                  category: cat,
                                  voteApproveChange: true,
                                });
                              }}
                              className="self-start inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-950/40 px-2 py-0.5 text-[10px] font-bold text-amber-300 hover:bg-amber-900/60 transition-colors"
                            >
                              <Scale className="h-3 w-3" />
                              {existingChallenge ? 'Trwa VAR' : 'Zgłoś VAR'}
                            </button>
                          )}
                      </div>
                    );
                  })}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
};
