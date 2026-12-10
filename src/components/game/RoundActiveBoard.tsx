import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, CheckCircle2, Clock, Hand, OctagonAlert } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import { PlayerIdentityBadge } from '@/components/game/PlayerIdentityBadge';
import { getMinFilledFieldsToStop } from '@/lib/scoring';
import {
  extractPersonNameCandidates,
  getNormalizedFirstLetter,
  normalizeText,
  stripClubGenericPrefix,
} from '@/lib/textNormalization';
import { FOOTBALL_MONONYMS } from '@/data/footballDictionary';
import {
  playCountdownTick,
  playRefereeWhistle,
  playStopFootbusAlert,
} from '@/lib/soundEffects';
import { useActiveRoundHudStore } from '@/store/useActiveRoundHudStore';
import { cn } from '@/lib/utils';
import type {
  CategoryId,
  LatinLetter,
  RoomParticipant,
  RoundAnswersMap,
} from '@/types/game';

const roundFormSchema = z.object({
  player: z.string().max(60).optional(),
  club: z.string().max(60).optional(),
  national_team: z.string().max(60).optional(),
  stadium: z.string().max(60).optional(),
  coach: z.string().max(60).optional(),
  competition: z.string().max(60).optional(),
  term: z.string().max(60).optional(),
});

type RoundFormValues = z.infer<typeof roundFormSchema>;

function checkLiveLetterHint(
  category: CategoryId,
  letter: LatinLetter,
  rawValue: string,
): { status: 'empty' | 'ok' | 'warn'; warningText?: string } {
  const trimmed = rawValue.trim();
  if (trimmed.length < 2) return { status: 'empty' };

  if (category === 'club') {
    const { coreName, hadGenericPrefix } = stripClubGenericPrefix(trimmed);
    const coreFirst = getNormalizedFirstLetter(coreName);
    if (coreFirst !== letter) {
      return {
        status: 'warn',
        warningText: hadGenericPrefix
          ? `Prefiks typu FC/KS jest pomijany — właściwa nazwa musi zaczynać się na ${letter}`
          : `Nazwa klubu musi zaczynać się na literę ${letter}`,
      };
    }
    return { status: 'ok' };
  }

  if (category === 'player' || category === 'coach') {
    const { primarySurname, particleSurname, isSingleWord, fullNormalized } =
      extractPersonNameCandidates(trimmed);
    const isMono = FOOTBALL_MONONYMS.some(
      (m) =>
        normalizeText(m) === fullNormalized &&
        getNormalizedFirstLetter(m) === letter,
    );
    if (isMono) return { status: 'ok' };

    const ok = isSingleWord
      ? getNormalizedFirstLetter(primarySurname) === letter
      : getNormalizedFirstLetter(primarySurname) === letter ||
        (particleSurname !== null &&
          getNormalizedFirstLetter(particleSurname) === letter);

    if (!ok) {
      return {
        status: 'warn',
        warningText: `Liczy się nazwisko (lub znany pseudonim) na literę ${letter}`,
      };
    }
    return { status: 'ok' };
  }

  if (getNormalizedFirstLetter(trimmed) !== letter) {
    return {
      status: 'warn',
      warningText: `Odpowiedź musi zaczynać się na literę ${letter}`,
    };
  }
  return { status: 'ok' };
}

export interface RoundActiveBoardProps {
  mode: 'single' | 'multi';
  roundNumber: number;
  totalRounds: number;
  letter: LatinLetter;
  activeCategories: CategoryId[];
  roundStartedAt: string;
  roundDurationSeconds: number;
  countdownEndsAt?: string | null;
  stoppedByDisplayName?: string | null;
  participants?: RoomParticipant[];
  currentParticipantId?: string;
  hasSubmitted?: boolean;
  onDraftChange?: (answers: RoundAnswersMap, filledCount: number) => void;
  onStopFootbus: (answers: RoundAnswersMap, remainingSeconds: number) => void;
  onTimeExpired: (answers: RoundAnswersMap) => void;
}

export const RoundActiveBoard: React.FC<RoundActiveBoardProps> = ({
  mode,
  roundNumber,
  totalRounds,
  letter,
  activeCategories,
  roundStartedAt,
  roundDurationSeconds,
  countdownEndsAt,
  stoppedByDisplayName,
  participants = [],
  currentParticipantId,
  hasSubmitted = false,
  onDraftChange,
  onStopFootbus,
  onTimeExpired,
}) => {
  const { t } = useTranslation();
  const expiredTriggeredRef = useRef(false);
  const lastTickSecRef = useRef<number | null>(null);
  const alertedStopRef = useRef(false);
  const inputRefs = useRef<Partial<Record<CategoryId, HTMLInputElement | null>>>({});

  const form = useForm<RoundFormValues>({
    resolver: zodResolver(roundFormSchema),
    defaultValues: {
      player: '',
      club: '',
      national_team: '',
      stadium: '',
      coach: '',
      competition: '',
      term: '',
    },
  });

  const watchedValues = form.watch();

  // Reset form & play referee start whistle when round changes
  useEffect(() => {
    expiredTriggeredRef.current = false;
    lastTickSecRef.current = null;
    alertedStopRef.current = false;
    form.reset({
      player: '',
      club: '',
      national_team: '',
      stadium: '',
      coach: '',
      competition: '',
      term: '',
    });
    playRefereeWhistle('start');

    const firstCat = activeCategories[0];
    if (firstCat) {
      setTimeout(() => {
        inputRefs.current[firstCat]?.focus();
      }, 80);
    }
  }, [roundNumber, letter, form, activeCategories]);

  useEffect(() => {
    if (stoppedByDisplayName && !alertedStopRef.current) {
      alertedStopRef.current = true;
      playStopFootbusAlert();
    }
  }, [stoppedByDisplayName]);

  const computeRemainingSeconds = useMemo(() => {
    return () => {
      const now = Date.now();
      const baseEnd =
        new Date(roundStartedAt).getTime() + roundDurationSeconds * 1000;
      const stopEnd = countdownEndsAt
        ? new Date(countdownEndsAt).getTime()
        : Infinity;
      const effectiveEnd = Math.min(baseEnd, stopEnd);
      return Math.max(0, Math.ceil((effectiveEnd - now) / 1000));
    };
  }, [roundStartedAt, roundDurationSeconds, countdownEndsAt]);

  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    computeRemainingSeconds(),
  );

  useEffect(() => {
    const updateTimer = () => {
      const rem = computeRemainingSeconds();
      setRemainingSeconds(rem);

      if (rem > 0 && rem <= 10 && lastTickSecRef.current !== rem) {
        lastTickSecRef.current = rem;
        playCountdownTick(rem <= 4);
      }

      if (rem <= 0 && !expiredTriggeredRef.current) {
        expiredTriggeredRef.current = true;
        playRefereeWhistle('end');
        onTimeExpired(form.getValues() as RoundAnswersMap);
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 250);
    return () => clearInterval(interval);
  }, [computeRemainingSeconds, form, onTimeExpired]);

  const { filledValidLetterCount, answersSnapshot } = useMemo(() => {
    let count = 0;
    const snap: RoundAnswersMap = {};
    for (const cat of activeCategories) {
      const val = (watchedValues[cat] ?? '').trim();
      snap[cat] = val;
      if (val.length >= 2 && checkLiveLetterHint(cat, letter, val).status === 'ok') {
        count += 1;
      }
    }
    return { filledValidLetterCount: count, answersSnapshot: snap };
  }, [activeCategories, watchedValues, letter]);

  // Debounced sync of draft answers in Multiplayer so when someone else stops the round, our latest typed words are scored!
  useEffect(() => {
    if (!onDraftChange) return;
    const handle = setTimeout(() => {
      onDraftChange(answersSnapshot, filledValidLetterCount);
    }, 350);
    return () => clearTimeout(handle);
  }, [answersSnapshot, filledValidLetterCount, onDraftChange]);

  const requiredToStop =
    mode === 'single' ? 1 : getMinFilledFieldsToStop(activeCategories.length);
  const canStopFootbus =
    !hasSubmitted && filledValidLetterCount >= requiredToStop && remainingSeconds > 0;
  const missingToStop = Math.max(0, requiredToStop - filledValidLetterCount);

  const timerPercent = Math.min(
    100,
    Math.round((remainingSeconds / roundDurationSeconds) * 100),
  );
  const isUrgent = remainingSeconds <= 10 || Boolean(countdownEndsAt);

  const setRoundHud = useActiveRoundHudStore((s) => s.setRoundHud);
  const clearRoundHud = useActiveRoundHudStore((s) => s.clearRoundHud);

  useEffect(() => {
    setRoundHud({ letter, remainingSeconds, isUrgent });
  }, [letter, remainingSeconds, isUrgent, setRoundHud]);

  useEffect(() => {
    return () => {
      clearRoundHud();
    };
  }, [clearRoundHud]);

  const handleStopClick = () => {
    if (!canStopFootbus) return;
    onStopFootbus(form.getValues() as RoundAnswersMap, remainingSeconds);
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* Top Scoreboard: Round, Giant Drawn Letter & Live Timer */}
      <Card className="overflow-hidden border-emerald-500/30 pitch-pattern">
        <CardContent className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-16 w-16 sm:h-20 sm:w-20 shrink-0 flex-col items-center justify-center rounded-2xl border-2 border-emerald-400/70 bg-gradient-to-br from-emerald-500/25 to-emerald-950 shadow-lg shadow-emerald-950/70">
                <span className="text-[10px] font-bold uppercase tracking-widest text-emerald-300">
                  {t('common.letter')}
                </span>
                <span className="text-3xl sm:text-4xl font-black leading-none text-white">
                  {letter}
                </span>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-400">
                  {t('common.round')} {roundNumber} / {totalRounds}
                </p>
                <h2 className="text-lg sm:text-xl font-extrabold text-foreground mt-0.5">
                  Hasła na literę „{letter}”
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Wypełniono poprawnie:{' '}
                  <span className="font-bold text-emerald-300">
                    {filledValidLetterCount} / {activeCategories.length}
                  </span>
                </p>
              </div>
            </div>

            <div
              className={cn(
                'flex items-center gap-2.5 rounded-2xl border px-4 py-2.5 transition-all',
                isUrgent
                  ? 'border-red-500/70 bg-red-950/70 text-red-200 animate-pulse-urgent'
                  : 'border-border bg-secondary/60 text-foreground',
              )}
            >
              <Clock
                className={cn(
                  'h-5 w-5',
                  isUrgent ? 'text-red-400' : 'text-emerald-400',
                )}
              />
              <span className="font-mono text-2xl sm:text-3xl font-black tabular-nums">
                {remainingSeconds}s
              </span>
            </div>
          </div>

          <Progress
            value={timerPercent}
            className="mt-4 h-2"
            indicatorClassName={cn(
              isUrgent ? 'bg-red-500' : 'bg-emerald-500',
            )}
          />

          {stoppedByDisplayName && countdownEndsAt && (
            <div className="mt-3.5 flex items-center gap-2.5 rounded-xl border border-amber-400/60 bg-amber-950/60 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-amber-200">
              <OctagonAlert className="h-5 w-5 shrink-0 text-amber-400" />
              <span>
                {t('game.stoppedByBanner', {
                  name: stoppedByDisplayName,
                  seconds: remainingSeconds,
                })}
              </span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Multiplayer Live Opponents Progress Strip */}
      {mode === 'multi' && participants.length > 1 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-card/60 px-3.5 py-2.5">
          {participants.map((p) => (
            <div
              key={p.participantId}
              className="flex items-center gap-2 rounded-lg border border-border/60 bg-secondary/40 px-2.5 py-1"
            >
              <PlayerIdentityBadge
                displayName={p.displayName}
                avatarUrl={p.avatarUrl}
                rankPoints={p.rankPoints}
                isHost={p.isHost}
                isCurrentUser={p.participantId === currentParticipantId}
                youLabel={t('common.you')}
                size="sm"
              />
              <span className="rounded bg-background/80 px-1.5 py-0.5 text-[10px] font-mono font-bold text-emerald-300">
                {p.filledCountCurrentRound}/{activeCategories.length}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Category Inputs Grid */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleStopClick();
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {activeCategories.map((cat, idx) => {
            const rawVal = watchedValues[cat] ?? '';
            const hintState = checkLiveLetterHint(cat, letter, rawVal);
            const nextCat = activeCategories[idx + 1];
            const { ref: rhfRef, ...regProps } = form.register(cat);

            return (
              <Card
                key={cat}
                className={cn(
                  'transition-colors',
                  hintState.status === 'ok' &&
                    'border-emerald-500/50 bg-emerald-950/15',
                  hintState.status === 'warn' &&
                    'border-amber-500/60 bg-amber-950/15',
                )}
              >
                <CardContent className="p-3.5 sm:p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <Label
                      htmlFor={`input-${cat}`}
                      className="text-sm font-bold text-foreground"
                    >
                      {t(`categories.${cat}.label`)}
                    </Label>
                    {hintState.status === 'ok' && (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    )}
                    {hintState.status === 'warn' && (
                      <AlertTriangle className="h-4 w-4 text-amber-400 shrink-0" />
                    )}
                  </div>

                  <p className="text-[11px] text-muted-foreground leading-tight">
                    {t(`categories.${cat}.hint`)}
                  </p>

                  <Input
                    id={`input-${cat}`}
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    disabled={hasSubmitted || remainingSeconds <= 0}
                    enterKeyHint={nextCat ? 'next' : 'done'}
                    placeholder={`${letter}... (${t(`categories.${cat}.placeholder`)})`}
                    inputRef={(el) => {
                      rhfRef(el);
                      inputRefs.current[cat] = el;
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && nextCat) {
                        e.preventDefault();
                        inputRefs.current[nextCat]?.focus();
                      }
                    }}
                    {...regProps}
                  />

                  {hintState.status === 'warn' && hintState.warningText && (
                    <p className="text-[11px] font-medium text-amber-300">
                      {hintState.warningText}
                    </p>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Big STOP THE FOOTBUS! Action Bar */}
        <div className="sticky bottom-3 z-20 rounded-2xl border border-border bg-card/95 p-3 shadow-2xl backdrop-blur-md">
          <Button
            type="button"
            variant={canStopFootbus ? 'stopbus' : 'secondary'}
            size="xl"
            className="w-full"
            disabled={!canStopFootbus}
            onClick={handleStopClick}
          >
            <Hand className="h-5 w-5" />
            {mode === 'single' ? (
              <span>Zatwierdź odpowiedzi ({filledValidLetterCount}/{activeCategories.length})</span>
            ) : canStopFootbus ? (
              <span>{t('game.stopFootbusBtn')}</span>
            ) : (
              <span className="text-xs sm:text-sm font-semibold">
                {t('game.stopFootbusNeedMore', {
                  missing: missingToStop,
                  filled: filledValidLetterCount,
                  required: requiredToStop,
                })}
              </span>
            )}
          </Button>
        </div>
      </form>
    </div>
  );
};
