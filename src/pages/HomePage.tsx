import type React from 'react';
import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  Clock,
  Globe2,
  Hash,
  Layers,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  UserCheck,
  Users,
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
import { PlayerIdentityBadge } from '@/components/game/PlayerIdentityBadge';
import { RankStar } from '@/components/game/RankStar';
import { RoomConfigModal } from '@/components/lobby/RoomConfigModal';
import { useAuthProfile } from '@/hooks/useAuthProfile';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { useSingleConfigStore } from '@/store/useSingleConfigStore';
import {
  createMultiplayerRoom,
  joinMultiplayerRoom,
  listPublicRooms,
  RoomJoinError,
} from '@/services/roomService';
import { resolveProfileDisplayName } from '@/lib/utils';
import { showToast } from '@/store/useToastStore';
import type { JoinRoomErrorReason, RoomSettings } from '@/types/game';

export const HomePage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { data: profile } = useAuthProfile();

  const guestNick = usePreferencesStore((s) => s.guestNick);
  const setGuestNick = usePreferencesStore((s) => s.setGuestNick);
  const setSingleSettings = useSingleConfigStore((s) => s.setSettings);

  const [joinCode, setJoinCode] = useState('');
  const [nickError, setNickError] = useState<string | null>(null);
  const [joinBanAlert, setJoinBanAlert] = useState<string | null>(null);
  const [configModalMode, setConfigModalMode] = useState<'single' | 'multi' | null>(
    null,
  );
  const [isBusy, setIsBusy] = useState(false);

  const publicRoomsQuery = useQuery({
    queryKey: ['rooms', 'public'],
    queryFn: listPublicRooms,
    refetchInterval: 4000,
  });

  const effectiveDisplayName = profile
    ? resolveProfileDisplayName(profile)
    : guestNick.trim();

  const ensureDisplayName = (): string | null => {
    if (profile) {
      setNickError(null);
      return resolveProfileDisplayName(profile);
    }
    const clean = guestNick.trim();
    if (clean.length < 2) {
      setNickError(t('home.nickRequiredError'));
      showToast(t('home.nickRequiredError'), undefined, 'destructive');
      return null;
    }
    setNickError(null);
    return clean;
  };

  const translateJoinError = (reason: JoinRoomErrorReason): string => {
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
  };

  const handleOpenConfig = (mode: 'single' | 'multi') => {
    if (!ensureDisplayName()) return;
    setConfigModalMode(mode);
  };

  const handleConfirmConfig = async (values: {
    roomName: string;
    isPublic: boolean;
    maxPlayers: number;
    settings: RoomSettings;
  }) => {
    const displayName = ensureDisplayName();
    if (!displayName) return;

    if (configModalMode === 'single') {
      setSingleSettings(values.settings);
      setConfigModalMode(null);
      void navigate({ to: '/single' });
      return;
    }

    setIsBusy(true);
    try {
      const room = await createMultiplayerRoom({
        name: values.roomName,
        isPublic: values.isPublic,
        maxPlayers: values.maxPlayers,
        settings: values.settings,
        hostUserId: profile?.id ?? null,
        hostDisplayName: displayName,
        hostAvatarUrl: profile?.avatarUrl ?? null,
        hostRankPoints: profile?.rankPoints ?? 0,
      });
      setConfigModalMode(null);
      void navigate({ to: '/room/$code', params: { code: room.code } });
    } catch (err) {
      showToast(
        'Nie udało się utworzyć pokoju',
        err instanceof Error ? err.message : undefined,
        'destructive',
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleJoinRoomByCode = async (rawCode: string) => {
    const displayName = ensureDisplayName();
    if (!displayName) return;

    const cleanCode = rawCode.trim().toUpperCase();
    if (cleanCode.length < 4) {
      showToast(t('moderation.roomNotFoundError'), undefined, 'destructive');
      return;
    }

    setJoinBanAlert(null);
    setIsBusy(true);
    try {
      const room = await joinMultiplayerRoom({
        code: cleanCode,
        userId: profile?.id ?? null,
        displayName,
        avatarUrl: profile?.avatarUrl ?? null,
        rankPoints: profile?.rankPoints ?? 0,
      });
      void navigate({ to: '/room/$code', params: { code: room.code } });
    } catch (err) {
      if (err instanceof RoomJoinError) {
        const msg = translateJoinError(err.reason);
        if (
          err.reason === 'banned_from_room' ||
          err.reason === 'banned_by_host_globally'
        ) {
          setJoinBanAlert(msg);
        }
        showToast(msg, undefined, 'destructive');
      } else {
        showToast(
          'Błąd dołączania do pokoju',
          err instanceof Error ? err.message : undefined,
          'destructive',
        );
      }
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div className="space-y-8 pb-12">
      {/* Hero + Player Identity / Guest Nick Bar */}
      <section className="relative overflow-hidden rounded-3xl border border-emerald-500/30 bg-gradient-to-br from-emerald-950/70 via-card to-card p-6 sm:p-8 lg:p-10 shadow-2xl pitch-pattern">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7 space-y-3">
            <Badge variant="default" className="px-3 py-1">
              <Sparkles className="h-3.5 w-3.5 text-amber-300" />
              7 kategorii piłkarskich • Single & Multiplayer Live
            </Badge>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-white leading-tight">
              {t('home.heroTitle')}
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground max-w-2xl leading-relaxed">
              {t('home.heroSubtitle')}
            </p>
          </div>

          <div className="lg:col-span-5">
            <Card className="border-emerald-500/30 bg-background/80">
              <CardContent className="p-5 space-y-3">
                {profile ? (
                  <div className="space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                      <UserCheck className="h-4 w-4" />
                      <span>{t('home.loggedAsLabel')}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-border bg-secondary/50 p-3">
                      <PlayerIdentityBadge
                        displayName={resolveProfileDisplayName(profile)}
                        avatarUrl={profile.avatarUrl}
                        rankPoints={profile.rankPoints}
                      />
                      <RankStar
                        points={profile.rankPoints}
                        size="sm"
                        showLabel
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Nie musisz podawać nicku — automatycznie używamy Twojego{' '}
                      {profile.nick?.trim() ? 'nicku z profilu' : 'imienia z konta'}.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <Label htmlFor="guest-nick-input" className="text-sm font-bold">
                      {t('home.guestNickLabel')}
                    </Label>
                    <Input
                      id="guest-nick-input"
                      maxLength={24}
                      value={guestNick}
                      onChange={(e) => {
                        setGuestNick(e.target.value);
                        if (nickError) setNickError(null);
                      }}
                      placeholder={t('home.guestNickPlaceholder')}
                      className="text-base font-semibold"
                    />
                    {nickError && (
                      <p className="text-xs font-medium text-red-400">
                        {nickError}
                      </p>
                    )}
                    <p className="text-[11px] text-muted-foreground">
                      Możesz grać od razu bez konta lub zalogować się u góry, aby zdobywać gwiazdki rang.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Prominent Ban Alert if user tried to join a room from which they are banned */}
      {joinBanAlert && (
        <div
          role="alert"
          className="rounded-2xl border border-red-500/70 bg-red-950/80 p-4 text-sm font-semibold text-red-100 shadow-lg"
        >
          {joinBanAlert}
        </div>
      )}

      {/* 3 Quick Action Cards: Singleplayer, Create Room, Join by Code */}
      <section className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <Card className="flex flex-col justify-between hover:border-emerald-500/50 transition-colors">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Play className="h-5 w-5 text-emerald-400" />
              {t('home.singleTitle')}
            </CardTitle>
            <CardDescription>{t('home.singleDesc')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              size="lg"
              className="w-full"
              onClick={() => handleOpenConfig('single')}
            >
              {t('home.startSingleBtn')}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </CardContent>
        </Card>

        <Card className="flex flex-col justify-between hover:border-emerald-500/50 transition-colors">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="h-5 w-5 text-emerald-400" />
              {t('home.multiCreateTitle')}
            </CardTitle>
            <CardDescription>{t('home.multiCreateDesc')}</CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              size="lg"
              variant="secondary"
              className="w-full border border-emerald-500/40 hover:border-emerald-400"
              onClick={() => handleOpenConfig('multi')}
            >
              <Users className="h-4 w-4 text-emerald-400" />
              {t('home.createRoomBtn')}
            </Button>
          </CardContent>
        </Card>

        <Card className="flex flex-col justify-between hover:border-emerald-500/50 transition-colors">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Hash className="h-5 w-5 text-amber-400" />
              {t('home.joinByCodeTitle')}
            </CardTitle>
            <CardDescription>
              Wpisz 6-znakowy kod pokoju publicznego lub prywatnego.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleJoinRoomByCode(joinCode);
              }}
              className="flex gap-2"
            >
              <Input
                value={joinCode}
                maxLength={6}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder={t('home.joinByCodePlaceholder')}
                className="font-mono uppercase tracking-widest font-bold"
              />
              <Button type="submit" size="lg" disabled={isBusy}>
                {t('home.joinBtn')}
              </Button>
            </form>
          </CardContent>
        </Card>
      </section>

      {/* Live Public Rooms Directory */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <Globe2 className="h-5 w-5 text-emerald-400" />
            <h2 className="text-xl font-extrabold tracking-tight">
              {t('home.publicRoomsTitle')}
            </h2>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => void publicRoomsQuery.refetch()}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Odśwież
          </Button>
        </div>

        {!publicRoomsQuery.data || publicRoomsQuery.data.length === 0 ? (
          <Card className="border-dashed">
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              {t('home.publicRoomsEmpty')}
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {publicRoomsQuery.data.map((room) => {
              const host = room.participants.find((p) => p.isHost);
              const isFull = room.participants.length >= room.maxPlayers;

              return (
                <Card
                  key={room.id}
                  className="flex flex-col justify-between hover:border-emerald-500/40 transition-all"
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-base truncate">
                        {room.name}
                      </CardTitle>
                      <Badge variant="outline" className="font-mono shrink-0">
                        #{room.code}
                      </Badge>
                    </div>
                    <div className="pt-1">
                      <PlayerIdentityBadge
                        displayName={host?.displayName ?? room.hostDisplayName}
                        avatarUrl={host?.avatarUrl}
                        rankPoints={host?.rankPoints ?? 0}
                        isHost
                        size="sm"
                      />
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <Badge variant="secondary">
                        <Users className="h-3 w-3" />
                        {t('home.playersSlots', {
                          current: room.participants.length,
                          max: room.maxPlayers,
                        })}
                      </Badge>
                      <Badge variant="secondary">
                        <Layers className="h-3 w-3" />
                        {t('home.roundsCount', {
                          count: room.settings.totalRounds,
                        })}
                      </Badge>
                      <Badge variant="secondary">
                        <Clock className="h-3 w-3" />
                        {room.settings.roundDurationSeconds}s
                      </Badge>
                    </div>

                    <Button
                      className="w-full"
                      disabled={isFull || isBusy}
                      onClick={() => void handleJoinRoomByCode(room.code)}
                    >
                      {isFull
                        ? t('moderation.roomFullError')
                        : t('home.joinBtn')}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {configModalMode && (
        <RoomConfigModal
          mode={configModalMode}
          open={Boolean(configModalMode)}
          defaultHostName={effectiveDisplayName || 'Footbus'}
          isSubmitting={isBusy}
          onOpenChange={(open) => {
            if (!open) setConfigModalMode(null);
          }}
          onConfirm={(vals) => void handleConfirmConfig(vals)}
        />
      )}
    </div>
  );
};
