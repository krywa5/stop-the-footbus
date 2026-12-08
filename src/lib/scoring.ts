import type { CategoryId, ValidatedCellResult } from '@/types/game';

/**
 * Calculates Multiplayer scores per category column across all participants in a round:
 * - 20 pts: Only valid answer in that category column across all players
 * - 15 pts: Unique valid answer (at least one other player also gave a valid, different answer)
 * - 10 pts: Duplicate valid answer (2+ players gave the same normalized entity)
 * - 0 pts: Invalid or empty answer
 */
export function computeMultiplayerRoundScores(
  rawValidationByParticipant: Record<string, Partial<Record<CategoryId, ValidatedCellResult>>>,
  activeCategories: CategoryId[],
): {
  resultsByParticipant: Record<string, Partial<Record<CategoryId, ValidatedCellResult>>>;
  roundScoresByParticipant: Record<string, number>;
} {
  const participantIds = Object.keys(rawValidationByParticipant);
  const resultsByParticipant: Record<string, Partial<Record<CategoryId, ValidatedCellResult>>> = {};
  const roundScoresByParticipant: Record<string, number> = {};

  for (const pid of participantIds) {
    resultsByParticipant[pid] = {};
    roundScoresByParticipant[pid] = 0;
  }

  for (const category of activeCategories) {
    const validEntries: Array<{ pid: string; entityKey: string }> = [];
    const entityFrequency = new Map<string, number>();

    for (const pid of participantIds) {
      const cell = rawValidationByParticipant[pid]?.[category];
      if (cell && cell.isValid && cell.normalizedEntity) {
        validEntries.push({ pid, entityKey: cell.normalizedEntity });
        entityFrequency.set(
          cell.normalizedEntity,
          (entityFrequency.get(cell.normalizedEntity) ?? 0) + 1,
        );
      }
    }

    const totalValidInColumn = validEntries.length;

    for (const pid of participantIds) {
      const existing = rawValidationByParticipant[pid]?.[category];
      if (!existing || !existing.isValid || !existing.normalizedEntity) {
        resultsByParticipant[pid][category] = existing
          ? { ...existing, points: 0, isSoleValidInColumn: false, isDuplicate: false }
          : {
              rawInput: '',
              normalizedEntity: '',
              canonicalName: '',
              isValid: false,
              points: 0,
              source: 'invalid',
            };
        continue;
      }

      const freq = entityFrequency.get(existing.normalizedEntity) ?? 1;
      const isSoleValidInColumn = totalValidInColumn === 1;
      const isDuplicate = freq >= 2;
      const points = isSoleValidInColumn ? 20 : isDuplicate ? 10 : 15;

      resultsByParticipant[pid][category] = {
        ...existing,
        points,
        isSoleValidInColumn,
        isDuplicate,
      };
      roundScoresByParticipant[pid] += points;
    }
  }

  return { resultsByParticipant, roundScoresByParticipant };
}

/**
 * Calculates Singleplayer round score:
 * - 10 pts per valid answer
 * - Time bonus: up to +1 pt per valid answer scaled by fraction of remaining round time
 *   (e.g. 7/7 valid with >50% time remaining grants +4..+7 speed bonus pts)
 */
export function computeSingleplayerRoundScore(
  cells: Partial<Record<CategoryId, ValidatedCellResult>>,
  activeCategories: CategoryId[],
  remainingSeconds: number,
  totalDurationSeconds: number,
): {
  updatedCells: Partial<Record<CategoryId, ValidatedCellResult>>;
  basePoints: number;
  timeBonus: number;
  totalRoundPoints: number;
} {
  const updatedCells: Partial<Record<CategoryId, ValidatedCellResult>> = {};
  let validCount = 0;

  for (const cat of activeCategories) {
    const cell = cells[cat];
    if (cell && cell.isValid) {
      validCount += 1;
      updatedCells[cat] = { ...cell, points: 10 };
    } else {
      updatedCells[cat] = cell
        ? { ...cell, points: 0 }
        : {
            rawInput: '',
            normalizedEntity: '',
            canonicalName: '',
            isValid: false,
            points: 0,
            source: 'invalid',
          };
    }
  }

  const basePoints = validCount * 10;
  const safeRatio =
    totalDurationSeconds > 0
      ? Math.max(0, Math.min(1, remainingSeconds / totalDurationSeconds))
      : 0;
  const timeBonus = validCount > 0 ? Math.round(validCount * safeRatio) : 0;

  return {
    updatedCells,
    basePoints,
    timeBonus,
    totalRoundPoints: basePoints + timeBonus,
  };
}

/**
 * Minimum filled inputs required to unlock the "STOP THE FOOTBUS!" button.
 * As agreed with the user: 5 out of 7 fields (scaled proportionally if fewer than 7 categories are enabled).
 */
export function getMinFilledFieldsToStop(activeCategoriesCount: number): number {
  if (activeCategoriesCount >= 7) return 5;
  return Math.max(1, Math.ceil((activeCategoriesCount * 5) / 7));
}
