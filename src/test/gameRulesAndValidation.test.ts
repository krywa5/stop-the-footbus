import { describe, expect, it } from 'vitest';
import { drawNextLatinLetter, validateAnswer } from '@/lib/answerValidator';
import {
  calculateMatchRankPointsToAward,
  getRankTierByPoints,
} from '@/lib/ranks';
import {
  computeMultiplayerRoundScores,
  computeSingleplayerRoundScore,
  getMinFilledFieldsToStop,
} from '@/lib/scoring';
import { resolveProfileDisplayName } from '@/lib/utils';
import { CORE_LATIN_LETTERS, RARE_LATIN_LETTERS } from '@/types/game';

describe('Stop the Footbus — Core Game Rules, Alphabet & Validation', () => {
  it('draws strictly Latin alphabet letters without any Polish diacritic letters (Ą, Ć, Ł, Ż)', () => {
    const polishDiacritics = ['Ą', 'Ć', 'Ę', 'Ł', 'Ń', 'Ó', 'Ś', 'Ź', 'Ż'];
    const allAllowed = new Set<string>([
      ...CORE_LATIN_LETTERS,
      ...RARE_LATIN_LETTERS,
    ]);

    for (const forbidden of polishDiacritics) {
      expect(allAllowed.has(forbidden)).toBe(false);
    }

    for (let i = 0; i < 40; i++) {
      const standard = drawNextLatinLetter([], false);
      expect(standard).toMatch(/^[A-Z]$/);
      expect(['Q', 'V', 'X', 'Y']).not.toContain(standard);

      const withRare = drawNextLatinLetter([], true);
      expect(withRare).toMatch(/^[A-Z]$/);
    }
  });

  it('validates footballer by surname or mononym and tolerates 1 typo + missing diacritics', async () => {
    // Surname matches L
    const lewySurname = await validateAnswer('player', 'L', 'Lewandowski');
    expect(lewySurname.isValid).toBe(true);

    // Full name on L -> valid (surname starts with L)
    const lewyFullOnL = await validateAnswer('player', 'L', 'Robert Lewandowski');
    expect(lewyFullOnL.isValid).toBe(true);
    expect(lewyFullOnL.normalizedEntity).toBe(lewySurname.normalizedEntity);

    // Full name on R -> rejected (first name starts with R, surname starts with L!)
    const lewyOnR = await validateAnswer('player', 'R', 'Robert Lewandowski');
    expect(lewyOnR.isValid).toBe(false);

    // 1-typo tolerance on >=6 chars ("Lewandowki")
    const lewyTypo = await validateAnswer('player', 'L', 'Lewandowki');
    expect(lewyTypo.isValid).toBe(true);
    expect(lewyTypo.normalizedEntity).toBe('lewandowski');

    // Mononyms (Ronaldinho on R, Neymar on N, Pele on P)
    const ronaldinho = await validateAnswer('player', 'R', 'Ronaldinho');
    expect(ronaldinho.isValid).toBe(true);

    const peleNoAccent = await validateAnswer('player', 'P', 'Pele');
    expect(peleNoAccent.isValid).toBe(true);
  });

  it('strips generic club prefixes (FC/KS/AC) so FC Barcelona counts on B and NOT on F', async () => {
    const barcaOnF = await validateAnswer('club', 'F', 'FC Barcelona');
    expect(barcaOnF.isValid).toBe(false);
    expect(barcaOnF.reason).toBe('club_generic_prefix_ignored');

    const barcaOnB = await validateAnswer('club', 'B', 'FC Barcelona');
    expect(barcaOnB.isValid).toBe(true);

    const cracoviaOnK = await validateAnswer('club', 'K', 'KS Cracovia');
    expect(cracoviaOnK.isValid).toBe(false);

    const cracoviaOnC = await validateAnswer('club', 'C', 'KS Cracovia');
    expect(cracoviaOnC.isValid).toBe(true);

    // Non-generic prefix club name like Real Madryt works on R
    const realOnR = await validateAnswer('club', 'R', 'Real Madryt');
    expect(realOnR.isValid).toBe(true);
  });

  it('validates football terms, gear, and skills from built-in dictionary', async () => {
    expect((await validateAnswer('term', 'S', 'Spalony')).isValid).toBe(true);
    expect((await validateAnswer('term', 'P', 'Przewrotka')).isValid).toBe(true);
    expect((await validateAnswer('term', 'K', 'Korki')).isValid).toBe(true);
    // Diacritic term "Żółta kartka" normalizes to Latin Z
    expect((await validateAnswer('term', 'Z', 'Żółta kartka')).isValid).toBe(
      true,
    );
  });

  it('computes Multiplayer 20 / 15 / 10 / 0 scoring and 5-of-7 stop button threshold', () => {
    expect(getMinFilledFieldsToStop(7)).toBe(5);

    const { resultsByParticipant, roundScoresByParticipant } =
      computeMultiplayerRoundScores(
        {
          p1: {
            // Duplicate with p2 -> 10 pts
            player: {
              rawInput: 'Lewandowski',
              normalizedEntity: 'lewandowski',
              canonicalName: 'Robert Lewandowski',
              isValid: true,
              points: 0,
              source: 'dictionary',
            },
            // Unique while p2 also has valid different club -> 15 pts
            club: {
              rawInput: 'Legia',
              normalizedEntity: 'legia warszawa',
              canonicalName: 'Legia Warszawa',
              isValid: true,
              points: 0,
              source: 'dictionary',
            },
            // Sole valid in column (p2 has invalid/empty) -> 20 pts
            stadium: {
              rawInput: 'Luzhniki',
              normalizedEntity: 'luzhniki',
              canonicalName: 'Luzhniki',
              isValid: true,
              points: 0,
              source: 'dictionary',
            },
          },
          p2: {
            player: {
              rawInput: 'Robert Lewandowski',
              normalizedEntity: 'lewandowski',
              canonicalName: 'Robert Lewandowski',
              isValid: true,
              points: 0,
              source: 'dictionary',
            },
            club: {
              rawInput: 'Liverpool',
              normalizedEntity: 'liverpool',
              canonicalName: 'Liverpool',
              isValid: true,
              points: 0,
              source: 'dictionary',
            },
            stadium: {
              rawInput: '',
              normalizedEntity: '',
              canonicalName: '',
              isValid: false,
              points: 0,
              source: 'invalid',
            },
          },
        },
        ['player', 'club', 'stadium'],
      );

    expect(resultsByParticipant.p1.player?.points).toBe(10);
    expect(resultsByParticipant.p1.club?.points).toBe(15);
    expect(resultsByParticipant.p1.stadium?.points).toBe(20);
    expect(roundScoresByParticipant.p1).toBe(45);

    expect(resultsByParticipant.p2.player?.points).toBe(10);
    expect(resultsByParticipant.p2.club?.points).toBe(15);
    expect(resultsByParticipant.p2.stadium?.points).toBe(0);
    expect(roundScoresByParticipant.p2).toBe(25);
  });

  it('computes Singleplayer 10 pts per valid answer + speed bonus', () => {
    const res = computeSingleplayerRoundScore(
      {
        player: {
          rawInput: 'Messi',
          normalizedEntity: 'messi',
          canonicalName: 'Lionel Messi',
          isValid: true,
          points: 0,
          source: 'dictionary',
        },
        club: {
          rawInput: 'Milan',
          normalizedEntity: 'milan',
          canonicalName: 'Milan',
          isValid: true,
          points: 0,
          source: 'dictionary',
        },
      },
      ['player', 'club'],
      30,
      60,
    );

    expect(res.basePoints).toBe(20);
    expect(res.timeBonus).toBe(1);
    expect(res.totalRoundPoints).toBe(21);
  });

  it('maps rank tiers accurately and protects rank points with >=3 rounds & >=2 players rules', () => {
    expect(getRankTierByPoints(0).id).toBe('none');
    expect(getRankTierByPoints(4).id).toBe('none');
    expect(getRankTierByPoints(5).id).toBe('iron');
    expect(getRankTierByPoints(10).id).toBe('bronze');
    expect(getRankTierByPoints(15).id).toBe('silver');
    expect(getRankTierByPoints(20).id).toBe('gold');
    expect(getRankTierByPoints(30).id).toBe('platinum');
    expect(getRankTierByPoints(45).id).toBe('emerald');
    expect(getRankTierByPoints(65).id).toBe('diamond');
    expect(getRankTierByPoints(99).id).toBe('diamond');
    expect(getRankTierByPoints(100).id).toBe('master');

    // < 3 rounds -> 0 rank points
    expect(
      calculateMatchRankPointsToAward({
        isAuthenticated: true,
        mode: 'multi',
        roundsPlayed: 2,
        playersCount: 4,
        isWinner: true,
      }),
    ).toBe(0);

    // Singleplayer >= 3 rounds -> always +1
    expect(
      calculateMatchRankPointsToAward({
        isAuthenticated: true,
        mode: 'single',
        roundsPlayed: 5,
        playersCount: 1,
        isWinner: true,
      }),
    ).toBe(1);

    // Multiplayer winner >= 3 rounds & >= 2 players -> +2
    expect(
      calculateMatchRankPointsToAward({
        isAuthenticated: true,
        mode: 'multi',
        roundsPlayed: 3,
        playersCount: 3,
        isWinner: true,
      }),
    ).toBe(2);

    // Guest -> 0
    expect(
      calculateMatchRankPointsToAward({
        isAuthenticated: false,
        mode: 'multi',
        roundsPlayed: 5,
        playersCount: 4,
        isWinner: true,
      }),
    ).toBe(0);
  });

  it('resolves logged-in display name prioritizing nick over firstName', () => {
    expect(
      resolveProfileDisplayName({ firstName: 'Robert', nick: 'Lewy9' }),
    ).toBe('Lewy9');
    expect(
      resolveProfileDisplayName({ firstName: 'Robert', nick: '   ' }),
    ).toBe('Robert');
    expect(
      resolveProfileDisplayName({ firstName: 'Robert', nick: null }),
    ).toBe('Robert');
  });
});
