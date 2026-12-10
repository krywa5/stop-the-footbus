import type React from 'react';
import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import {
  Bus,
  Clock,
  Gamepad2,
  Globe,
  LogIn,
  LogOut,
  Menu,
  Trophy,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PlayerIdentityBadge } from '@/components/game/PlayerIdentityBadge';
import { RankStar } from '@/components/game/RankStar';
import { AuthModal } from '@/components/auth/AuthModal';
import { AUTH_PROFILE_QUERY_KEY, useAuthProfile } from '@/hooks/useAuthProfile';
import { databaseEnv } from '@/lib/supabase';
import { signOutUser } from '@/services/authService';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { useActiveRoundHudStore } from '@/store/useActiveRoundHudStore';
import { cn, resolveProfileDisplayName } from '@/lib/utils';

export const AppHeader: React.FC = () => {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const { data: profile } = useAuthProfile();
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const soundMuted = usePreferencesStore((s) => s.soundMuted);
  const toggleSoundMuted = usePreferencesStore((s) => s.toggleSoundMuted);
  const language = usePreferencesStore((s) => s.language);
  const setLanguage = usePreferencesStore((s) => s.setLanguage);

  const roundHudActive = useActiveRoundHudStore((s) => s.isActive);
  const roundHudLetter = useActiveRoundHudStore((s) => s.letter);
  const roundHudRemaining = useActiveRoundHudStore((s) => s.remainingSeconds);
  const roundHudUrgent = useActiveRoundHudStore((s) => s.isUrgent);

  const handleToggleLanguage = () => {
    const next = language === 'pl' ? 'en' : 'pl';
    setLanguage(next);
    void i18n.changeLanguage(next);
  };

  const handleSignOut = async () => {
    await signOutUser();
    await queryClient.invalidateQueries({ queryKey: AUTH_PROFILE_QUERY_KEY });
  };

  const displayName = profile ? resolveProfileDisplayName(profile) : '';

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-border/70 bg-background/85 backdrop-blur-md">
        <div className="container flex h-16 items-center justify-between gap-2">
          {/* Left: Brand Logo + Desktop Nav */}
          <div className="flex items-center gap-3 sm:gap-5 min-w-0">
            <Link
              to="/"
              className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink-0 font-extrabold tracking-tight text-foreground hover:opacity-90 transition-opacity"
            >
              <span className="flex h-8 w-8 sm:h-9 sm:w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-800 text-emerald-950 shadow-md shadow-emerald-950/60">
                <Bus className="h-4 w-4 sm:h-5 sm:w-5 text-white" />
              </span>
              <span className="whitespace-nowrap text-sm sm:text-lg">
                <span
                  className={cn(
                    roundHudActive
                      ? 'hidden min-[440px]:inline'
                      : 'hidden min-[380px]:inline',
                  )}
                >
                  Stop the{' '}
                </span>
                <span
                  className={cn(
                    'text-emerald-400',
                    roundHudActive && 'hidden min-[360px]:inline',
                  )}
                >
                  Footbus
                </span>
              </span>
              {databaseEnv.environment === 'development' && (
                <span
                  title={
                    databaseEnv.isConfigured
                      ? `Połączono z bazą DEV (${databaseEnv.url})`
                      : 'Lokalny tryb wielokartowy (brak kluczy DEV w .env.development.local)'
                  }
                  className="hidden sm:inline-flex shrink-0 items-center rounded-md border border-amber-400/40 bg-amber-950/60 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300"
                >
                  {databaseEnv.isConfigured ? 'DEV DB' : 'LOCAL'}
                </span>
              )}
            </Link>

            <nav className="hidden md:flex items-center gap-1">
              <Button variant="ghost" size="sm" asChild>
                <Link
                  to="/"
                  activeProps={{ className: 'bg-secondary text-emerald-300' }}
                >
                  {t('nav.home')}
                </Link>
              </Button>
              <Button variant="ghost" size="sm" asChild>
                <Link
                  to="/leaderboard"
                  activeProps={{ className: 'bg-secondary text-emerald-300' }}
                >
                  <Trophy className="h-4 w-4 text-amber-400" />
                  {t('nav.leaderboard')}
                </Link>
              </Button>
              {profile && (
                <Button variant="ghost" size="sm" asChild>
                  <Link
                    to="/profile"
                    activeProps={{ className: 'bg-secondary text-emerald-300' }}
                  >
                    <User className="h-4 w-4" />
                    {t('nav.profile')}
                  </Link>
                </Button>
              )}
            </nav>
          </div>

          {/* Mobile Sticky Active-Round HUD: Drawn Letter + Countdown Timer */}
          {roundHudActive && roundHudLetter && (
            <div
              data-testid="mobile-header-round-hud"
              aria-live="off"
              className="flex md:hidden items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/60 px-2 py-1 shadow-inner shrink-0"
            >
              <span
                title={`${t('common.letter')}: ${roundHudLetter}`}
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-400/70 bg-emerald-500/25 font-black text-sm text-white"
              >
                {roundHudLetter}
              </span>
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-lg px-2 py-1 font-mono text-xs font-extrabold tabular-nums transition-colors',
                  roundHudUrgent
                    ? 'bg-red-500/25 text-red-200 border border-red-500/60 animate-pulse-urgent'
                    : 'bg-secondary/70 text-emerald-200',
                )}
              >
                <Clock
                  className={cn(
                    'h-3.5 w-3.5 shrink-0',
                    roundHudUrgent ? 'text-red-400' : 'text-emerald-400',
                  )}
                />
                <span>{roundHudRemaining}s</span>
              </span>
            </div>
          )}

          {/* Right: Controls & Profile / Mobile Menu */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Tablet Leaderboard shortcut (on mobile < sm it's inside dropdown menu) */}
            <Button
              variant="ghost"
              size="icon"
              className="hidden sm:inline-flex md:hidden h-9 w-9 shrink-0"
              asChild
              aria-label={t('nav.leaderboard')}
            >
              <Link to="/leaderboard">
                <Trophy className="h-4 w-4 text-amber-400" />
              </Link>
            </Button>

            {/* Desktop/Tablet Language Toggle (on mobile < sm it's inside dropdown menu) */}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleToggleLanguage}
              className="hidden sm:inline-flex px-2.5 text-xs font-bold uppercase shrink-0"
              title="PL / EN"
            >
              <Globe className="h-3.5 w-3.5 text-muted-foreground" />
              {language}
            </Button>

            {/* Sound toggle — always accessible with one tap */}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9 shrink-0"
              onClick={toggleSoundMuted}
              title={soundMuted ? t('common.soundOff') : t('common.soundOn')}
              aria-label={soundMuted ? t('common.soundOff') : t('common.soundOn')}
            >
              {soundMuted ? (
                <VolumeX className="h-4 w-4 text-muted-foreground" />
              ) : (
                <Volume2 className="h-4 w-4 text-emerald-400" />
              )}
            </Button>

            {profile ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    aria-label={t('nav.profile')}
                    className="flex items-center max-w-full rounded-full border border-border/80 bg-card/90 p-0.5 sm:py-1 sm:pl-1.5 sm:pr-3 hover:border-emerald-500/50 transition-colors focus:outline-none focus:ring-2 focus:ring-ring shrink-0"
                  >
                    <PlayerIdentityBadge
                      displayName={displayName}
                      avatarUrl={profile.avatarUrl}
                      rankPoints={profile.rankPoints}
                      size="sm"
                      compactMobile
                    />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                  <div className="px-2.5 py-2 space-y-1.5">
                    <p className="text-sm font-bold text-foreground truncate">
                      {displayName}
                    </p>
                    <RankStar
                      points={profile.rankPoints}
                      size="sm"
                      showLabel
                    />
                  </div>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild className="md:hidden">
                    <Link to="/" className="w-full cursor-pointer">
                      <Gamepad2 className="h-4 w-4 text-emerald-400" />
                      {t('nav.home')}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/profile" className="w-full cursor-pointer">
                      <User className="h-4 w-4" />
                      {t('nav.profile')}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to="/leaderboard" className="w-full cursor-pointer">
                      <Trophy className="h-4 w-4 text-amber-400" />
                      {t('nav.leaderboard')}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={handleToggleLanguage}
                    className="sm:hidden"
                  >
                    <Globe className="h-4 w-4 text-muted-foreground" />
                    <span>
                      {language === 'pl' ? 'Język: Polski (PL)' : 'Language: English (EN)'}
                    </span>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={handleSignOut}
                    className="text-red-300 focus:text-red-200"
                  >
                    <LogOut className="h-4 w-4" />
                    {t('nav.logout')}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <div className="flex items-center gap-1 shrink-0">
                <Button
                  type="button"
                  size="sm"
                  className="h-9 px-2.5 sm:px-3 shrink-0"
                  onClick={() => setAuthModalOpen(true)}
                >
                  <LogIn className="h-4 w-4 shrink-0" />
                  <span className="text-xs sm:text-sm">{t('nav.login')}</span>
                </Button>

                {/* Mobile navigation & language menu for unauthenticated guests */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label="Menu"
                      className={cn(
                        buttonVariants({ variant: 'ghost', size: 'icon' }),
                        'sm:hidden h-9 w-9 shrink-0',
                      )}
                    >
                      <Menu className="h-5 w-5" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-52">
                    <DropdownMenuItem asChild>
                      <Link to="/" className="w-full cursor-pointer">
                        <Gamepad2 className="h-4 w-4 text-emerald-400" />
                        {t('nav.home')}
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to="/leaderboard" className="w-full cursor-pointer">
                        <Trophy className="h-4 w-4 text-amber-400" />
                        {t('nav.leaderboard')}
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleToggleLanguage}>
                      <Globe className="h-4 w-4 text-muted-foreground" />
                      <span>
                        {language === 'pl' ? 'Język: Polski (PL)' : 'Language: English (EN)'}
                      </span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}
          </div>
        </div>
      </header>

      <AuthModal open={authModalOpen} onOpenChange={setAuthModalOpen} />
    </>
  );
};
