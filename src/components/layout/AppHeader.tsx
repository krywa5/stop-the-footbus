import type React from 'react';
import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import {
  Bus,
  Globe,
  LogIn,
  LogOut,
  Trophy,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PlayerIdentityBadge } from '@/components/game/PlayerIdentityBadge';
import { AuthModal } from '@/components/auth/AuthModal';
import { AUTH_PROFILE_QUERY_KEY, useAuthProfile } from '@/hooks/useAuthProfile';
import { databaseEnv } from '@/lib/supabase';
import { signOutUser } from '@/services/authService';
import { usePreferencesStore } from '@/store/usePreferencesStore';
import { resolveProfileDisplayName } from '@/lib/utils';

export const AppHeader: React.FC = () => {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const { data: profile } = useAuthProfile();
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const soundMuted = usePreferencesStore((s) => s.soundMuted);
  const toggleSoundMuted = usePreferencesStore((s) => s.toggleSoundMuted);
  const language = usePreferencesStore((s) => s.language);
  const setLanguage = usePreferencesStore((s) => s.setLanguage);

  const handleToggleLanguage = () => {
    const next = language === 'pl' ? 'en' : 'pl';
    setLanguage(next);
    void i18n.changeLanguage(next);
  };

  const handleSignOut = async () => {
    await signOutUser();
    await queryClient.invalidateQueries({ queryKey: AUTH_PROFILE_QUERY_KEY });
  };

  return (
    <>
      <header className="sticky top-0 z-40 w-full border-b border-border/70 bg-background/85 backdrop-blur-md">
        <div className="container flex h-16 items-center justify-between gap-2">
          <div className="flex items-center gap-4 sm:gap-6">
            <Link
              to="/"
              className="flex items-center gap-2.5 font-extrabold tracking-tight text-foreground hover:opacity-90 transition-opacity"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-emerald-800 text-emerald-950 shadow-md shadow-emerald-950/60">
                <Bus className="h-5 w-5 text-white" />
              </span>
              <span className="text-base sm:text-lg">
                Stop the <span className="text-emerald-400">Footbus</span>
              </span>
              {databaseEnv.environment === 'development' && (
                <span
                  title={
                    databaseEnv.isConfigured
                      ? `Połączono z bazą DEV (${databaseEnv.url})`
                      : 'Lokalny tryb wielokartowy (brak kluczy DEV w .env.development.local)'
                  }
                  className="hidden sm:inline-flex items-center rounded-md border border-amber-400/40 bg-amber-950/60 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-amber-300"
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

          <div className="flex items-center gap-1.5 sm:gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              asChild
              aria-label={t('nav.leaderboard')}
            >
              <Link to="/leaderboard">
                <Trophy className="h-4 w-4 text-amber-400" />
              </Link>
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleToggleLanguage}
              className="px-2.5 text-xs font-bold uppercase"
              title="PL / EN"
            >
              <Globe className="h-3.5 w-3.5 text-muted-foreground" />
              {language}
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="icon"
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
                    className="flex items-center rounded-full border border-border/80 bg-card/90 py-1 pl-1.5 pr-3 hover:border-emerald-500/50 transition-colors focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <PlayerIdentityBadge
                      displayName={resolveProfileDisplayName(profile)}
                      avatarUrl={profile.avatarUrl}
                      rankPoints={profile.rankPoints}
                      size="sm"
                    />
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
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
              <Button
                type="button"
                size="sm"
                onClick={() => setAuthModalOpen(true)}
              >
                <LogIn className="h-4 w-4" />
                <span>{t('nav.login')}</span>
              </Button>
            )}
          </div>
        </div>
      </header>

      <AuthModal open={authModalOpen} onOpenChange={setAuthModalOpen} />
    </>
  );
};
