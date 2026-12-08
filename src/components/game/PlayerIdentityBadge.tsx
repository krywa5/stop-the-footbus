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
  className,
}) => {
  const initials = (displayName || 'G')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div className={cn('inline-flex items-center gap-2.5 min-w-0', className)}>
      <Avatar className={cn(size === 'sm' ? 'h-7 w-7' : 'h-9 w-9')}>
        {avatarUrl ? <AvatarImage src={avatarUrl} alt={displayName} /> : null}
        <AvatarFallback className={cn(size === 'sm' && 'text-[10px]')}>
          {initials || 'G'}
        </AvatarFallback>
      </Avatar>

      <div className="flex items-center gap-1.5 min-w-0">
        <span
          className={cn(
            'truncate font-semibold text-foreground',
            size === 'sm' ? 'text-xs' : 'text-sm',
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
