import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  CalendarClock,
  History,
  Loader2,
  Save,
  ShieldOff,
  Trophy,
  Upload,
} from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { RankStar } from '@/components/game/RankStar';
import { AUTH_PROFILE_QUERY_KEY, useAuthProfile } from '@/hooks/useAuthProfile';
import {
  updateUserProfile,
  uploadCompressedAvatar,
} from '@/services/authService';
import {
  fetchHostGlobalBans,
  fetchUserGameHistory,
  removePlayerBan,
} from '@/services/historyAndLeaderboardService';
import { getOrCreateGuestDeviceToken } from '@/lib/supabase';
import {
  getRankProgressPercent,
  getRankTierByPoints,
  RANK_TIERS,
} from '@/lib/ranks';
import {
  cn,
  formatDateTime,
  PRESET_AVATARS,
  registerInput,
  resolveProfileDisplayName,
} from '@/lib/utils';
import { showToast } from '@/store/useToastStore';

const profileFormSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(2, 'Imię musi mieć min. 2 znaki')
    .max(30, 'Maksymalnie 30 znaków'),
  nick: z
    .string()
    .trim()
    .max(24, 'Maksymalnie 24 znaki')
    .optional()
    .or(z.literal('')),
});

type ProfileFormValues = z.infer<typeof profileFormSchema>;

export const ProfilePage: React.FC = () => {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const { data: profile, isLoading } = useAuthProfile();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedAvatarUrl, setSelectedAvatarUrl] = useState<string | null>(
    null,
  );
  const [isSaving, setIsSaving] = useState(false);

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: {
      firstName: '',
      nick: '',
    },
  });

  useEffect(() => {
    if (profile) {
      form.reset({
        firstName: profile.firstName,
        nick: profile.nick ?? '',
      });
      setSelectedAvatarUrl(profile.avatarUrl);
    }
  }, [profile, form]);

  const historyQuery = useQuery({
    queryKey: ['history', profile?.id],
    queryFn: () => fetchUserGameHistory(profile!.id),
    enabled: Boolean(profile?.id),
  });

  const globalBansQuery = useQuery({
    queryKey: ['bans', 'global', profile?.id],
    queryFn: () =>
      fetchHostGlobalBans(profile?.id ?? null, getOrCreateGuestDeviceToken()),
    enabled: Boolean(profile?.id),
  });

  if (isLoading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-emerald-400" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-md py-12 text-center">
        <Card>
          <CardHeader>
            <CardTitle>{t('profile.title')}</CardTitle>
            <CardDescription>{t('game.loginToSavePrompt')}</CardDescription>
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

  const currentTier = getRankTierByPoints(profile.rankPoints);
  const progressPercent = getRankProgressPercent(profile.rankPoints);
  const winRate =
    profile.gamesPlayed > 0
      ? Math.round((profile.gamesWon / profile.gamesPlayed) * 100)
      : 0;

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsSaving(true);
    try {
      const uploadedUrl = await uploadCompressedAvatar(profile.id, file);
      setSelectedAvatarUrl(uploadedUrl);
      await updateUserProfile(profile.id, {
        firstName: form.getValues('firstName') || profile.firstName,
        nick: form.getValues('nick') || null,
        avatarUrl: uploadedUrl,
      });
      await queryClient.invalidateQueries({ queryKey: AUTH_PROFILE_QUERY_KEY });
      showToast('Awatar zaktualizowany!', undefined, 'success');
    } catch (err) {
      showToast(
        'Nie udało się wgrać awatara',
        err instanceof Error ? err.message : undefined,
        'destructive',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveProfile = async (values: ProfileFormValues) => {
    setIsSaving(true);
    try {
      await updateUserProfile(profile.id, {
        firstName: values.firstName,
        nick: values.nick || null,
        avatarUrl: selectedAvatarUrl,
      });
      await queryClient.invalidateQueries({ queryKey: AUTH_PROFILE_QUERY_KEY });
      showToast('Profil zapisany!', undefined, 'success');
    } catch (err) {
      showToast(
        'Błąd zapisu profilu',
        err instanceof Error ? err.message : undefined,
        'destructive',
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Profile Edit & Avatar */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>{t('profile.editSection')}</CardTitle>
            <CardDescription>
              W grze wyświetlamy Cię jako:{' '}
              <strong className="text-emerald-300">
                {resolveProfileDisplayName(profile)}
              </strong>
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            <div className="flex items-center gap-4">
              <Avatar className="h-16 w-16 border-2 border-emerald-500/50">
                {selectedAvatarUrl ? (
                  <AvatarImage src={selectedAvatarUrl} alt={profile.firstName} />
                ) : null}
                <AvatarFallback className="text-lg">
                  {profile.firstName[0]?.toUpperCase()}
                </AvatarFallback>
              </Avatar>

              <div className="space-y-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleAvatarUpload(e)}
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSaving}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  {t('profile.uploadAvatarBtn')}
                </Button>
                <p className="text-[11px] text-muted-foreground">
                  Automatyczna kompresja w przeglądarce do ≤ 50 KB.
                </p>
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground">
                {t('profile.presetAvatarsLabel')}
              </Label>
              <div className="flex flex-wrap gap-2">
                {PRESET_AVATARS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setSelectedAvatarUrl(preset.svgDataUrl)}
                    className={cn(
                      'rounded-full p-0.5 border-2 transition-transform hover:scale-105',
                      selectedAvatarUrl === preset.svgDataUrl
                        ? 'border-emerald-400 shadow-md shadow-emerald-500/30'
                        : 'border-transparent opacity-75 hover:opacity-100',
                    )}
                    title={preset.label}
                  >
                    <img
                      src={preset.svgDataUrl}
                      alt={preset.label}
                      className="h-10 w-10 rounded-full"
                    />
                  </button>
                ))}
              </div>
            </div>

            <form
              onSubmit={form.handleSubmit(handleSaveProfile)}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="prof-firstname">
                  {t('profile.firstNameLabel')}
                </Label>
                <Input
                  id="prof-firstname"
                  {...registerInput(form.register('firstName'))}
                />
                {form.formState.errors.firstName && (
                  <p className="text-xs text-red-400">
                    {form.formState.errors.firstName.message}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prof-nick">{t('profile.nickLabel')}</Label>
                <Input
                  id="prof-nick"
                  placeholder="Zostaw puste, aby używać imienia"
                  {...registerInput(form.register('nick'))}
                />
                <p className="text-[11px] text-muted-foreground">
                  {t('profile.nickHint')}
                </p>
              </div>

              <Button type="submit" className="w-full" disabled={isSaving}>
                <Save className="h-4 w-4" />
                {t('common.save')}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Right: Rank Progression, Stats & Tiers Legend */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <Trophy className="h-5 w-5 text-amber-400" />
                {t('profile.statsTitle')}
              </CardTitle>
              <RankStar points={profile.rankPoints} size="md" showLabel />
            </div>
          </CardHeader>

          <CardContent className="space-y-6">
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-sm">
                <span className="font-bold">
                  {t('ranks.pointsLabel', { points: profile.rankPoints })}
                </span>
                <span className="text-xs text-muted-foreground">
                  {currentTier.nextTierPoints
                    ? t('ranks.nextRankIn', {
                        target: currentTier.nextTierPoints,
                      })
                    : t('ranks.maxRankReached')}
                </span>
              </div>
              <Progress value={progressPercent} className="h-2.5" />
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-border bg-secondary/40 p-3.5">
                <p className="text-[11px] text-muted-foreground">
                  {t('profile.gamesPlayed')}
                </p>
                <p className="mt-1 text-2xl font-black">{profile.gamesPlayed}</p>
              </div>
              <div className="rounded-xl border border-border bg-secondary/40 p-3.5">
                <p className="text-[11px] text-muted-foreground">
                  {t('profile.gamesWon')}
                </p>
                <p className="mt-1 text-2xl font-black text-emerald-400">
                  {profile.gamesWon}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-secondary/40 p-3.5">
                <p className="text-[11px] text-muted-foreground">
                  {t('profile.winRate')}
                </p>
                <p className="mt-1 text-2xl font-black">{winRate}%</p>
              </div>
              <div className="rounded-xl border border-border bg-secondary/40 p-3.5">
                <p className="text-[11px] text-muted-foreground">
                  {t('profile.highestScore')}
                </p>
                <p className="mt-1 text-2xl font-black text-amber-300">
                  {profile.highestScore}
                </p>
              </div>
            </div>

            {/* All Rank Stars Visual Overview */}
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                Progi rang w Stop the Footbus
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {RANK_TIERS.filter((tier) => tier.id !== 'none').map((tier) => {
                  const unlocked = profile.rankPoints >= tier.minPoints;
                  return (
                    <div
                      key={tier.id}
                      className={cn(
                        'flex items-center justify-between rounded-xl border px-3 py-2 text-xs',
                        unlocked
                          ? 'border-emerald-500/40 bg-emerald-950/20'
                          : 'border-border/60 bg-secondary/20 opacity-65',
                      )}
                    >
                      <div className="flex items-center gap-1.5 min-w-0">
                        <RankStar points={tier.minPoints} size="sm" />
                        <span className="truncate font-semibold">
                          {t(tier.labelKey).replace(' Gwiazda', '').replace(' Star', '')}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-muted-foreground shrink-0">
                        {tier.maxPoints
                          ? `${tier.minPoints}–${tier.maxPoints}`
                          : `${tier.minPoints}+`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Match History (Date, Time & Score) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="h-5 w-5 text-emerald-400" />
            {t('profile.historyTitle')}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {!historyQuery.data || historyQuery.data.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {t('profile.historyEmpty')}
            </p>
          ) : (
            <div className="space-y-2.5">
              {historyQuery.data.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary/30 p-3.5"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Badge
                      variant={item.mode === 'multi' ? 'default' : 'secondary'}
                    >
                      {item.mode === 'multi'
                        ? t('profile.modeMulti')
                        : t('profile.modeSingle')}
                    </Badge>

                    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <CalendarClock className="h-3.5 w-3.5" />
                      {formatDateTime(
                        item.playedAt,
                        i18n.language === 'en' ? 'en-GB' : 'pl-PL',
                      )}
                    </span>

                    <span className="text-xs text-muted-foreground">
                      ({item.roundsPlayed} rund)
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5">
                    {item.rankPointsAwarded > 0 && (
                      <Badge variant="gold">
                        +{item.rankPointsAwarded} pkt rangi
                      </Badge>
                    )}
                    <span className="font-extrabold text-sm text-emerald-300">
                      {item.score} {t('common.pointsShort')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Global Host Bans Management */}
      {globalBansQuery.data && globalBansQuery.data.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {t('profile.bansManagedTitle')}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {globalBansQuery.data.map((ban) => (
              <div
                key={ban.id}
                className="flex items-center justify-between rounded-xl border border-border bg-secondary/30 px-3.5 py-2.5"
              >
                <div>
                  <p className="text-sm font-bold">{ban.bannedDisplayName}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {formatDateTime(ban.createdAt)}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    await removePlayerBan(ban.id);
                    await globalBansQuery.refetch();
                    showToast('Usunięto blokadę gracza', undefined, 'success');
                  }}
                >
                  <ShieldOff className="h-3.5 w-3.5" />
                  {t('profile.unbanBtn')}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
};
