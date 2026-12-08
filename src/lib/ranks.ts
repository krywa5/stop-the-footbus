import type { RankTierId, RankTierInfo } from '@/types/game';

/**
 * Rank tiers based on total rank points:
 * 0-4: none
 * 5-9: iron (żelazna)
 * 10-14: bronze (brązowa)
 * 15-19: silver (srebrna)
 * 20-29: gold (złota)
 * 30-44: platinum (platynowa)
 * 45-64: emerald (szmaragdowa)
 * 65-99: diamond (diamentowa)
 * 100+: master (mistrzowska)
 */
export const RANK_TIERS: RankTierInfo[] = [
  { id: 'none', minPoints: 0, maxPoints: 4, nextTierPoints: 5, labelKey: 'ranks.none' },
  { id: 'iron', minPoints: 5, maxPoints: 9, nextTierPoints: 10, labelKey: 'ranks.iron' },
  { id: 'bronze', minPoints: 10, maxPoints: 14, nextTierPoints: 15, labelKey: 'ranks.bronze' },
  { id: 'silver', minPoints: 15, maxPoints: 19, nextTierPoints: 20, labelKey: 'ranks.silver' },
  { id: 'gold', minPoints: 20, maxPoints: 29, nextTierPoints: 30, labelKey: 'ranks.gold' },
  { id: 'platinum', minPoints: 30, maxPoints: 44, nextTierPoints: 45, labelKey: 'ranks.platinum' },
  { id: 'emerald', minPoints: 45, maxPoints: 64, nextTierPoints: 65, labelKey: 'ranks.emerald' },
  { id: 'diamond', minPoints: 65, maxPoints: 99, nextTierPoints: 100, labelKey: 'ranks.diamond' },
  { id: 'master', minPoints: 100, maxPoints: null, nextTierPoints: null, labelKey: 'ranks.master' },
];

export function getRankTierByPoints(points: number): RankTierInfo {
  const safePoints = Math.max(0, Math.floor(points || 0));
  for (let i = RANK_TIERS.length - 1; i >= 0; i--) {
    if (safePoints >= RANK_TIERS[i].minPoints) {
      return RANK_TIERS[i];
    }
  }
  return RANK_TIERS[0];
}

export function getRankProgressPercent(points: number): number {
  const tier = getRankTierByPoints(points);
  if (tier.nextTierPoints === null) return 100;
  const span = tier.nextTierPoints - tier.minPoints;
  if (span <= 0) return 100;
  const currentInTier = Math.max(0, points - tier.minPoints);
  return Math.min(100, Math.round((currentInTier / span) * 100));
}

export function calculateMatchRankPointsToAward(params: {
  isAuthenticated: boolean;
  mode: 'single' | 'multi';
  roundsPlayed: number;
  playersCount: number;
  isWinner: boolean;
}): number {
  if (!params.isAuthenticated) return 0;
  // Minimum 3 rounds required so players cannot farm rank stars on 1-round matches
  if (params.roundsPlayed < 3) return 0;

  let points = 1; // +1 for completing a valid match (both Single & Multi)
  if (params.mode === 'multi' && params.isWinner && params.playersCount >= 2) {
    points += 1; // +1 bonus for winning (or tying for 1st place) in Multiplayer
  }
  return points;
}

export function getRankStarColors(tierId: RankTierId): {
  fill: string;
  stroke: string;
  badgeClass: string;
} {
  switch (tierId) {
    case 'iron':
      return {
        fill: '#94a3b8',
        stroke: '#cbd5e1',
        badgeClass: 'bg-slate-800/80 text-slate-200 border-slate-500/50',
      };
    case 'bronze':
      return {
        fill: '#cd7f32',
        stroke: '#fdba74',
        badgeClass: 'bg-amber-950/80 text-amber-300 border-amber-600/50',
      };
    case 'silver':
      return {
        fill: '#e2e8f0',
        stroke: '#ffffff',
        badgeClass: 'bg-slate-700/80 text-slate-100 border-slate-300/60',
      };
    case 'gold':
      return {
        fill: '#facc15',
        stroke: '#fef08a',
        badgeClass: 'bg-yellow-950/80 text-yellow-300 border-yellow-400/60',
      };
    case 'platinum':
      return {
        fill: '#bae6fd',
        stroke: '#e0f2fe',
        badgeClass: 'bg-sky-950/80 text-sky-200 border-sky-300/60',
      };
    case 'emerald':
      return {
        fill: '#10b981',
        stroke: '#6ee7b7',
        badgeClass: 'bg-emerald-950/80 text-emerald-300 border-emerald-400/60',
      };
    case 'diamond':
      return {
        fill: '#38bdf8',
        stroke: '#cffafe',
        badgeClass: 'bg-cyan-950/80 text-cyan-200 border-cyan-400/70',
      };
    case 'master':
      return {
        fill: 'url(#master-star-gradient)',
        stroke: '#fde047',
        badgeClass:
          'bg-gradient-to-r from-purple-900/90 via-amber-700/80 to-teal-800/90 text-amber-100 border-amber-300/80 shadow-[0_0_14px_rgba(250,204,21,0.35)]',
      };
    default:
      return {
        fill: 'transparent',
        stroke: 'transparent',
        badgeClass: 'bg-muted text-muted-foreground border-border',
      };
  }
}
