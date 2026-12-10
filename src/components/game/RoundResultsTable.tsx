import type React from 'react';
import { useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  Check,
  MessageSquare,
  Scale,
  ThumbsDown,
  ThumbsUp,
  Trophy,
  X,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PlayerIdentityBadge } from '@/components/game/PlayerIdentityBadge';
import { RoomChatPanel } from '@/components/game/RoomChatPanel';
import { playVarChime } from '@/lib/soundEffects';
import { cn } from '@/lib/utils';
import type {
  CategoryId,
  RoomChatMessage,
  RoomParticipant,
  RoundRecord,
  ValidatedCellResult,
} from '@/types/game';

const varReasonSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(3, 'Podaj powód zgłoszenia VAR (min. 3 znaki).')
    .max(200, 'Powód może mieć maksymalnie 200 znaków.'),
});

type VarReasonFormValues = z.infer<typeof varReasonSchema>;

interface PendingVarTarget {
  targetParticipantId: string;
  targetDisplayName: string;
  category: CategoryId;
  rawInput: string;
  proposedValid: boolean;
}

export interface RoundResultsTableProps {
  mode: 'single' | 'multi';
  round: RoundRecord;
  isFinalRound: boolean;
  activeCategories: CategoryId[];
  participants: RoomParticipant[];
  currentParticipantId: string;
  isHost: boolean;
  singleTimeBonus?: number;
  chatMessages?: RoomChatMessage[];
  onSendChatMessage?: (text: string) => Promise<void> | void;
  onTriggerOrVoteVar?: (params: {
    targetParticipantId: string;
    targetDisplayName: string;
    category: CategoryId;
    voteApproveChange: boolean;
    reason?: string;
  }) => Promise<void> | void;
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
  chatMessages = [],
  onSendChatMessage,
  onTriggerOrVoteVar,
  onProceedNext,
}) => {
  const { t } = useTranslation();
  const chatSectionRef = useRef<HTMLDivElement | null>(null);
  const [pendingVarTarget, setPendingVarTarget] =
    useState<PendingVarTarget | null>(null);
  const [isSubmittingVar, setIsSubmittingVar] = useState(false);

  const varForm = useForm<VarReasonFormValues>({
    resolver: zodResolver(varReasonSchema),
    defaultValues: { reason: '' },
  });

  const majorityNeeded = Math.floor(participants.length / 2) + 1;
  const openVarChallenges = round.varChallenges.filter((c) => !c.resolved);

  const openVarReasonModal = (target: PendingVarTarget) => {
    varForm.reset({ reason: '' });
    setPendingVarTarget(target);
  };

  const handleSubmitVarReason = async (values: VarReasonFormValues) => {
    if (!pendingVarTarget || !onTriggerOrVoteVar || isSubmittingVar) return;
    setIsSubmittingVar(true);
    try {
      playVarChime();
      await onTriggerOrVoteVar({
        targetParticipantId: pendingVarTarget.targetParticipantId,
        targetDisplayName: pendingVarTarget.targetDisplayName,
        category: pendingVarTarget.category,
        voteApproveChange: true,
        reason: values.reason.trim(),
      });
      setPendingVarTarget(null);
      varForm.reset({ reason: '' });
    } finally {
      setIsSubmittingVar(false);
    }
  };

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

            <div className="flex flex-wrap items-center gap-2">
              {mode === 'multi' && onSendChatMessage && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="lg:hidden"
                  onClick={() =>
                    chatSectionRef.current?.scrollIntoView({
                      behavior: 'smooth',
                      block: 'start',
                    })
                  }
                >
                  <MessageSquare className="h-4 w-4 text-emerald-400" />
                  <span>
                    {t('game.chatTitle')} ({chatMessages.length})
                  </span>
                </Button>
              )}

              {mode === 'single' || isHost ? (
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
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-amber-300 font-bold text-sm">
                      <Scale className="h-4 w-4 shrink-0" />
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
                    {ch.reason && (
                      <div className="rounded-lg border border-amber-400/35 bg-background/60 px-3 py-2 text-xs text-amber-100">
                        <span className="font-semibold text-amber-300">
                          {ch.initiatedByDisplayName
                            ? `${ch.initiatedByDisplayName} — ${t('game.varReasonTitle')}`
                            : t('game.varReasonTitle')}{' '}
                        </span>
                        <span className="break-words">{ch.reason}</span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant={votedApprove ? 'default' : 'outline'}
                      onClick={() =>
                        void onTriggerOrVoteVar({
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
                        void onTriggerOrVoteVar({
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

      {/* Results Matrix + Multiplayer Room Chat */}
      <div
        className={cn(
          'grid grid-cols-1 gap-5 items-start',
          mode === 'multi' && onSendChatMessage && 'lg:grid-cols-12',
        )}
      >
        <div
          className={cn(
            'space-y-4',
            mode === 'multi' && onSendChatMessage && 'lg:col-span-8',
          )}
        >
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

                  <div
                    className={cn(
                      'grid grid-cols-1 gap-2.5 sm:grid-cols-2',
                      mode === 'multi' && onSendChatMessage
                        ? 'xl:grid-cols-3'
                        : 'lg:grid-cols-4',
                    )}
                  >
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
                                  if (existingChallenge) {
                                    playVarChime();
                                    void onTriggerOrVoteVar({
                                      targetParticipantId: p.participantId,
                                      targetDisplayName: p.displayName,
                                      category: cat,
                                      voteApproveChange: true,
                                    });
                                  } else {
                                    openVarReasonModal({
                                      targetParticipantId: p.participantId,
                                      targetDisplayName: p.displayName,
                                      category: cat,
                                      rawInput: cell!.rawInput,
                                      proposedValid: !cell?.isValid,
                                    });
                                  }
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

        {mode === 'multi' && onSendChatMessage && (
          <div
            ref={chatSectionRef}
            className="lg:col-span-4 lg:sticky lg:top-20"
          >
            <RoomChatPanel
              messages={chatMessages}
              currentParticipantId={currentParticipantId}
              onSendMessage={onSendChatMessage}
            />
          </div>
        )}
      </div>

      {/* VAR Reason Modal */}
      <Dialog
        open={Boolean(pendingVarTarget)}
        onOpenChange={(open) => {
          if (!open) setPendingVarTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Scale className="h-5 w-5 text-amber-400" />
              {t('game.varModalTitle')}
            </DialogTitle>
            {pendingVarTarget && (
              <DialogDescription className="pt-1 text-foreground/90">
                Gracz <strong>{pendingVarTarget.targetDisplayName}</strong> •{' '}
                <strong>
                  {t(`categories.${pendingVarTarget.category}.label`)}
                </strong>
                : „{pendingVarTarget.rawInput}” →{' '}
                <strong>
                  {pendingVarTarget.proposedValid
                    ? 'UZNAĆ ODPOWIEDŹ'
                    : 'ODRZUCIĆ ODPOWIEDŹ'}
                </strong>
              </DialogDescription>
            )}
          </DialogHeader>

          <form
            onSubmit={varForm.handleSubmit(handleSubmitVarReason)}
            className="space-y-4 pt-1"
          >
            <div className="space-y-1.5">
              <Label htmlFor="var-reason-input">
                {t('game.varReasonLabel')}
              </Label>
              <textarea
                id="var-reason-input"
                rows={3}
                maxLength={200}
                placeholder={t('game.varReasonPlaceholder')}
                className="flex w-full rounded-lg border border-border bg-input/70 px-3.5 py-2.5 text-sm text-foreground ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:border-primary"
                {...varForm.register('reason')}
              />
              {varForm.formState.errors.reason && (
                <p className="text-xs font-medium text-red-400">
                  {varForm.formState.errors.reason.message}
                </p>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPendingVarTarget(null)}
                disabled={isSubmittingVar}
              >
                {t('common.cancel')}
              </Button>
              <Button type="submit" disabled={isSubmittingVar}>
                <Scale className="h-4 w-4" />
                {t('game.varModalSubmit')}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
