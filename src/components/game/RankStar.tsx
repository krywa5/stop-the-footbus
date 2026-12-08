import type React from 'react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { getRankStarColors, getRankTierByPoints } from '@/lib/ranks';
import { cn } from '@/lib/utils';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';

export interface RankStarProps {
  points: number;
  size?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  className?: string;
}

const SIZE_PX: Record<'sm' | 'md' | 'lg', number> = {
  sm: 15,
  md: 19,
  lg: 26,
};

export const RankStar: React.FC<RankStarProps> = ({
  points,
  size = 'md',
  showLabel = false,
  className,
}) => {
  const { t } = useTranslation();
  const uniqueGradId = useId();
  const tier = getRankTierByPoints(points);

  if (tier.id === 'none' && !showLabel) {
    return null;
  }

  const px = SIZE_PX[size];
  const colors = getRankStarColors(tier.id);
  const isMaster = tier.id === 'master';
  const tierLabel = t(tier.labelKey);

  const starIcon =
    tier.id === 'none' ? null : (
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center',
          isMaster && 'animate-master-shimmer',
        )}
        aria-label={`${tierLabel} (${points} pkt)`}
      >
        <svg
          width={px}
          height={px}
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={cn(
            'transition-transform',
            isMaster && 'drop-shadow-[0_0_7px_rgba(250,204,21,0.85)]',
            tier.id === 'diamond' && 'drop-shadow-[0_0_5px_rgba(56,189,248,0.65)]',
            tier.id === 'emerald' && 'drop-shadow-[0_0_5px_rgba(16,185,129,0.6)]',
            tier.id === 'gold' && 'drop-shadow-[0_0_4px_rgba(250,204,21,0.5)]',
          )}
        >
          {isMaster && (
            <defs>
              <linearGradient
                id={`master-grad-${uniqueGradId}`}
                x1="0%"
                y1="0%"
                x2="100%"
                y2="100%"
              >
                <stop offset="0%" stopColor="#c084fc" />
                <stop offset="45%" stopColor="#fde047" />
                <stop offset="100%" stopColor="#2dd4bf" />
              </linearGradient>
            </defs>
          )}
          <path
            d="M12 1.8L15.09 8.06L22 9.07L17 13.94L18.18 20.82L12 17.57L5.82 20.82L7 13.94L2 9.07L8.91 8.06L12 1.8Z"
            fill={isMaster ? `url(#master-grad-${uniqueGradId})` : colors.fill}
            stroke={colors.stroke}
            strokeWidth={isMaster ? '1.6' : '1.3'}
            strokeLinejoin="round"
          />
          {isMaster && (
            <>
              <circle cx="19.5" cy="4.2" r="1.2" fill="#fef08a" />
              <circle cx="4.5" cy="4.8" r="0.95" fill="#5eead4" />
              <path
                d="M12 5.6L13.3 8.8L16.7 9.2L14.1 11.6L14.8 15L12 13.3L9.2 15L9.9 11.6L7.3 9.2L10.7 8.8L12 5.6Z"
                fill="#ffffff"
                fillOpacity="0.3"
              />
            </>
          )}
        </svg>
      </span>
    );

  if (showLabel) {
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
          colors.badgeClass,
          className,
        )}
      >
        {starIcon}
        <span>{tierLabel}</span>
      </span>
    );
  }

  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className={cn('inline-flex cursor-help items-center', className)}>
            {starIcon}
          </span>
        </TooltipTrigger>
        <TooltipContent>
          <p className="font-semibold">{tierLabel}</p>
          <p className="text-[11px] text-muted-foreground">
            {t('ranks.pointsLabel', { points })}
          </p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};
