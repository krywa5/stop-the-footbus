import type React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useTranslation } from 'react-i18next';
import { Globe2, Lock, Play, Users } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { ALL_CATEGORIES, type CategoryId, type RoomSettings } from '@/types/game';
import { cn, registerInput } from '@/lib/utils';

const roomConfigSchema = z.object({
  roomName: z.string().trim().max(40).optional(),
  isPublic: z.boolean(),
  maxPlayers: z.number().int().min(2).max(12),
  totalRounds: z.number().int().min(1).max(15),
  roundDurationSeconds: z.number().int().min(30).max(180),
  stopMode: z.enum(['countdown_10s', 'immediate']),
  includeRareLatinLetters: z.boolean(),
  activeCategories: z
    .array(
      z.enum([
        'player',
        'club',
        'national_team',
        'stadium',
        'coach',
        'competition',
        'term',
      ]),
    )
    .min(3, 'Wybierz minimum 3 kategorie'),
});

type RoomConfigFormValues = z.infer<typeof roomConfigSchema>;

export interface RoomConfigModalProps {
  mode: 'single' | 'multi';
  open: boolean;
  defaultHostName: string;
  isSubmitting?: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: (values: {
    roomName: string;
    isPublic: boolean;
    maxPlayers: number;
    settings: RoomSettings;
  }) => void;
}

const ROUND_PRESETS = [3, 5, 7, 10];
const DURATION_PRESETS = [45, 60, 90, 120];
const MAX_PLAYER_PRESETS = [2, 4, 6, 8, 10, 12];

export const RoomConfigModal: React.FC<RoomConfigModalProps> = ({
  mode,
  open,
  defaultHostName,
  isSubmitting = false,
  onOpenChange,
  onConfirm,
}) => {
  const { t } = useTranslation();

  const form = useForm<RoomConfigFormValues>({
    resolver: zodResolver(roomConfigSchema),
    defaultValues: {
      roomName: `${defaultHostName} — Footbus`,
      isPublic: true,
      maxPlayers: 6,
      totalRounds: 5,
      roundDurationSeconds: 60,
      stopMode: 'countdown_10s',
      includeRareLatinLetters: false,
      activeCategories: [...ALL_CATEGORIES],
    },
  });

  const watched = form.watch();

  const toggleCategory = (cat: CategoryId) => {
    const current = form.getValues('activeCategories');
    if (current.includes(cat)) {
      if (current.length <= 3) return; // keep minimum 3 categories
      form.setValue(
        'activeCategories',
        current.filter((c) => c !== cat),
        { shouldValidate: true },
      );
    } else {
      form.setValue('activeCategories', [...current, cat], {
        shouldValidate: true,
      });
    }
  };

  const handleFormSubmit = (values: RoomConfigFormValues) => {
    onConfirm({
      roomName: values.roomName?.trim() || `${defaultHostName} — Footbus`,
      isPublic: values.isPublic,
      maxPlayers: values.maxPlayers,
      settings: {
        totalRounds: values.totalRounds,
        roundDurationSeconds: values.roundDurationSeconds,
        stopMode: values.stopMode,
        activeCategories: values.activeCategories,
        includeRareLatinLetters: values.includeRareLatinLetters,
      },
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {mode === 'multi'
              ? t('roomConfig.modalTitle')
              : t('roomConfig.singleModalTitle')}
          </DialogTitle>
          <DialogDescription>
            {t('roomConfig.rankEligibleHint')}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={form.handleSubmit(handleFormSubmit)}
          className="space-y-5 pt-1"
        >
          {mode === 'multi' && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="room-name">{t('roomConfig.roomNameLabel')}</Label>
                <Input
                  id="room-name"
                  placeholder={t('roomConfig.roomNamePlaceholder')}
                  {...registerInput(form.register('roomName'))}
                />
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => form.setValue('isPublic', true)}
                  className={cn(
                    'flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all',
                    watched.isPublic
                      ? 'border-emerald-500 bg-emerald-950/40'
                      : 'border-border bg-secondary/40 opacity-75 hover:opacity-100',
                  )}
                >
                  <Globe2 className="h-5 w-5 shrink-0 text-emerald-400 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-foreground">Publiczny</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Widoczny na stronie głównej + kod
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => form.setValue('isPublic', false)}
                  className={cn(
                    'flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all',
                    !watched.isPublic
                      ? 'border-emerald-500 bg-emerald-950/40'
                      : 'border-border bg-secondary/40 opacity-75 hover:opacity-100',
                  )}
                >
                  <Lock className="h-5 w-5 shrink-0 text-amber-400 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-foreground">Prywatny</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      Ukryty na liście, wejście tylko kodem
                    </p>
                  </div>
                </button>
              </div>

              <div className="space-y-2">
                <Label className="flex items-center gap-1.5">
                  <Users className="h-4 w-4 text-emerald-400" />
                  {t('roomConfig.maxPlayersLabel')}:{' '}
                  <span className="font-bold text-emerald-300">
                    {watched.maxPlayers}
                  </span>
                </Label>
                <div className="flex flex-wrap gap-2">
                  {MAX_PLAYER_PRESETS.map((num) => (
                    <Button
                      key={num}
                      type="button"
                      size="sm"
                      variant={watched.maxPlayers === num ? 'default' : 'outline'}
                      onClick={() => form.setValue('maxPlayers', num)}
                    >
                      {num}
                    </Button>
                  ))}
                </div>
              </div>
            </>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>{t('roomConfig.roundsLabel')}</Label>
              <div className="flex flex-wrap gap-2">
                {ROUND_PRESETS.map((r) => (
                  <Button
                    key={r}
                    type="button"
                    size="sm"
                    variant={watched.totalRounds === r ? 'default' : 'outline'}
                    onClick={() => form.setValue('totalRounds', r)}
                  >
                    {r}
                  </Button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <Label>{t('roomConfig.durationLabel')}</Label>
              <div className="flex flex-wrap gap-2">
                {DURATION_PRESETS.map((sec) => (
                  <Button
                    key={sec}
                    type="button"
                    size="sm"
                    variant={
                      watched.roundDurationSeconds === sec ? 'default' : 'outline'
                    }
                    onClick={() => form.setValue('roundDurationSeconds', sec)}
                  >
                    {sec}s
                  </Button>
                ))}
              </div>
            </div>
          </div>

          {mode === 'multi' && (
            <div className="space-y-2">
              <Label>{t('roomConfig.stopModeLabel')}</Label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => form.setValue('stopMode', 'countdown_10s')}
                  className={cn(
                    'rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-all',
                    watched.stopMode === 'countdown_10s'
                      ? 'border-emerald-500 bg-emerald-950/40 text-emerald-200'
                      : 'border-border bg-secondary/40 text-muted-foreground',
                  )}
                >
                  {t('roomConfig.stopCountdown10s')}
                </button>
                <button
                  type="button"
                  onClick={() => form.setValue('stopMode', 'immediate')}
                  className={cn(
                    'rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-all',
                    watched.stopMode === 'immediate'
                      ? 'border-emerald-500 bg-emerald-950/40 text-emerald-200'
                      : 'border-border bg-secondary/40 text-muted-foreground',
                  )}
                >
                  {t('roomConfig.stopImmediate')}
                </button>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-secondary/30 p-3.5">
            <div className="space-y-0.5">
              <Label htmlFor="rare-latin" className="cursor-pointer">
                {t('roomConfig.rareLatinLabel')}
              </Label>
              <p className="text-[11px] text-muted-foreground">
                {t('roomConfig.rareLatinHint')}
              </p>
            </div>
            <Switch
              id="rare-latin"
              checked={watched.includeRareLatinLetters}
              onCheckedChange={(checked) =>
                form.setValue('includeRareLatinLetters', checked)
              }
            />
          </div>

          <div className="space-y-2">
            <Label>{t('roomConfig.categoriesLabel')}</Label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ALL_CATEGORIES.map((cat) => {
                const checked = watched.activeCategories.includes(cat);
                return (
                  <label
                    key={cat}
                    className={cn(
                      'flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-xs transition-colors',
                      checked
                        ? 'border-emerald-500/60 bg-emerald-950/30 text-foreground'
                        : 'border-border bg-secondary/20 text-muted-foreground',
                    )}
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={() => toggleCategory(cat)}
                    />
                    <span className="font-medium">
                      {t(`categories.${cat}.label`)}
                    </span>
                  </label>
                );
              })}
            </div>
            {form.formState.errors.activeCategories && (
              <p className="text-xs text-red-400">
                {form.formState.errors.activeCategories.message}
              </p>
            )}
          </div>

          <Button
            type="submit"
            size="lg"
            className="w-full"
            disabled={isSubmitting}
          >
            <Play className="h-4 w-4 fill-current" />
            {mode === 'multi'
              ? t('roomConfig.confirmCreate')
              : t('roomConfig.confirmStartSingle')}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
};
