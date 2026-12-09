import type React from 'react';
import { Crown } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { RankStar } from '@/components/game/RankStar';
import { cn } from '@/lib/utils';

export interface PlayerIdentityBadgeProps {
  displayName: string;
  avatarUrl?: string | null;
  rankPoints?: number;
  isHost?: boolean;
  isCurrentUser?: boolean;
  youLabel?: string;
  size?: 'sm' | 'md';
  compactMobile?: boolean;
  className?: string;
}

export const PlayerIdentityBadge: React.FC<PlayerIdentityBadgeProps> = ({
  displayName,
  avatarUrl,
  rankPoints = 0,
  isHost = false,
  isCurrentUser = false,
  youLabel = 'Ty',
  size = 'md',
  compactMobile = false,
  className,
}) => {
  const initials = (displayName || 'G')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div
      className={cn(
        'inline-flex items-center min-w-0 max-w-full',
        compactMobile ? 'gap-0 sm:gap-2' : 'gap-2.5',
        className,
      )}
    >
      <div className="relative shrink-0">
        <Avatar
          className={cn(
            compactMobile
              ? 'h-8 w-8 sm:h-7 sm:w-7'
              : size === 'sm'
                ? 'h-7 w-7'
                : 'h-9 w-9',
          )}
        >
          {avatarUrl ? <AvatarImage src={avatarUrl} alt={displayName} /> : null}
          <AvatarFallback className={cn(size === 'sm' && 'text-[10px]')}>
            {initials || 'G'}
          </AvatarFallback>
        </Avatar>

        {compactMobile && rankPoints >= 5 && (
          <span className="pointer-events-none absolute -bottom-1 -right-1 flex items-center justify-center rounded-full bg-background/95 p-0.5 shadow sm:hidden">
            <RankStar points={rankPoints} size="sm" />
          </span>
        )}
      </div>

      <div
        className={cn(
          'items-center gap-1.5 min-w-0',
          compactMobile ? 'hidden sm:flex' : 'flex',
        )}
      >
        <span
          className={cn(
            'truncate font-semibold text-foreground',
            size === 'sm' ? 'text-xs' : 'text-sm',
            compactMobile && 'max-w-[120px] md:max-w-[150px] lg:max-w-[180px]',
          )}
        >
          {displayName}
        </span>

        <RankStar points={rankPoints} size={size === 'sm' ? 'sm' : 'md'} />

        {isHost && (
          <span
            title="Host"
            className="inline-flex items-center text-amber-400 shrink-0"
          >
            <Crown className="h-3.5 w-3.5 fill-amber-400/30" />
          </span>
        )}

        {isCurrentUser && (
          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300 shrink-0">
            {youLabel}
          </span>
        )}
      </div>
    </div>
  );
};
