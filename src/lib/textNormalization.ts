const SPECIAL_CHAR_MAP: Record<string, string> = {
  ł: 'l',
  Ł: 'L',
  đ: 'd',
  Đ: 'D',
  ø: 'o',
  Ø: 'O',
  ß: 'ss',
  æ: 'ae',
  Æ: 'AE',
  œ: 'oe',
  Œ: 'OE',
};

/**
 * Strips Polish and European diacritics to pure ASCII Latin letters, lowercases,
 * collapses whitespace, and removes punctuation around words.
 */
export function normalizeText(input: string): string {
  if (!input) return '';
  let mapped = '';
  for (const ch of input.trim()) {
    mapped += SPECIAL_CHAR_MAP[ch] ?? ch;
  }
  return mapped
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’`".]/g, '')
    .replace(/\s*-\s*/g, '-')
    .replace(/[_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Returns the uppercase ASCII Latin starting letter (A-Z) of a given word/phrase,
 * or null if empty / non-alphabetic.
 */
export function getNormalizedFirstLetter(input: string): string | null {
  const norm = normalizeText(input);
  if (!norm) return null;
  const first = norm[0]?.toUpperCase();
  return first && /^[A-Z]$/.test(first) ? first : null;
}

const GENERIC_CLUB_PREFIXES = new Set([
  'fc',
  'cf',
  'ks',
  'mks',
  'wks',
  'gks',
  'rks',
  'lks',
  'cwks',
  'rts',
  'ac',
  'as',
  'sc',
  'ss',
  'ssc',
  'cd',
  'ud',
  'rc',
  'rcd',
  'sv',
  'tsv',
  'vfb',
  'vfl',
  'bv',
  'bvb',
  'fk',
  'sk',
  'nk',
  'hnk',
  'afc',
  'bsc',
  'kks',
  'zaglebie', // keep zaglebie? No, Zagłębie Lubin IS named Zagłębie! Remove zaglebie from prefixes.
]);

// Ensure Zagłębie is NOT treated as a generic prefix
GENERIC_CLUB_PREFIXES.delete('zaglebie');

/**
 * Strips generic football club prefixes (e.g. "FC Barcelona" -> "Barcelona", "1. FC Köln" -> "Köln", "KS Cracovia" -> "Cracovia")
 * so players cannot exploit "FC ..." for letter F or "KS ..." for letter K.
 */
export function stripClubGenericPrefix(rawClubName: string): {
  coreName: string;
  hadGenericPrefix: boolean;
} {
  const cleaned = rawClubName.trim().replace(/^1\.\s*/i, '');
  const hadNumericPrefix = cleaned.length !== rawClubName.trim().length;
  const parts = cleaned.split(/\s+/);

  if (parts.length <= 1) {
    return { coreName: cleaned, hadGenericPrefix: hadNumericPrefix };
  }

  const firstTokenNorm = normalizeText(parts[0]);
  if (GENERIC_CLUB_PREFIXES.has(firstTokenNorm)) {
    return {
      coreName: parts.slice(1).join(' ').trim(),
      hadGenericPrefix: true,
    };
  }

  return { coreName: cleaned, hadGenericPrefix: hadNumericPrefix };
}

const SURNAME_PARTICLES = new Set([
  'van',
  'von',
  'de',
  'del',
  'della',
  'di',
  'da',
  'dos',
  'das',
  'al',
  'el',
  'bin',
  'le',
  'la',
  'st',
]);

const SUFFIX_TOKENS = new Set(['jr', 'junior', 'sr', 'senior', 'ii', 'iii']);

/**
 * Extracts acceptable starting letters and surname candidates for a Player or Coach name.
 * E.g.
 * - "Lewandowski" -> surname "lewandowski", valid letters: ['L']
 * - "Robert Lewandowski" -> surname "lewandowski", valid letters: ['L']
 * - "Virgil van Dijk" -> surname "van dijk" / "dijk", valid letters: ['V', 'D']
 * - "Kevin De Bruyne" -> surname "de bruyne" / "bruyne", valid letters: ['D', 'B']
 */
export function extractPersonNameCandidates(rawName: string): {
  fullNormalized: string;
  primarySurname: string;
  particleSurname: string | null;
  isSingleWord: boolean;
} {
  const fullNormalized = normalizeText(rawName);
  const rawTokens = fullNormalized.split(' ').filter(Boolean);
  const tokens =
    rawTokens.length > 1 && SUFFIX_TOKENS.has(rawTokens[rawTokens.length - 1])
      ? rawTokens.slice(0, -1)
      : rawTokens;

  if (tokens.length <= 1) {
    const single = tokens[0] ?? '';
    return {
      fullNormalized,
      primarySurname: single,
      particleSurname: null,
      isSingleWord: true,
    };
  }

  const primarySurname = tokens[tokens.length - 1];
  let particleIndex = -1;
  for (let i = 1; i < tokens.length - 1; i++) {
    if (SURNAME_PARTICLES.has(tokens[i])) {
      particleIndex = i;
      break;
    }
  }
  // Also handle input starting directly with particle, e.g. "van Dijk"
  if (particleIndex === -1 && SURNAME_PARTICLES.has(tokens[0])) {
    particleIndex = 0;
  }

  const particleSurname =
    particleIndex >= 0 ? tokens.slice(particleIndex).join(' ') : null;

  return {
    fullNormalized,
    primarySurname,
    particleSurname,
    isSingleWord: false,
  };
}

/**
 * Standard Levenshtein edit distance for 1-typo tolerance on longer names (>= 6 chars).
 */
export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  if (Math.abs(a.length - b.length) > 2) return Math.abs(a.length - b.length);

  const prev = new Array<number>(b.length + 1);
  const curr = new Array<number>(b.length + 1);

  for (let j = 0; j <= b.length; j++) prev[j] = j;

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) prev[j] = curr[j];
  }

  return prev[b.length];
}

export function isCloseMatch(inputNorm: string, targetNorm: string): boolean {
  if (!inputNorm || !targetNorm) return false;
  const a = inputNorm.replace(/-/g, ' ');
  const b = targetNorm.replace(/-/g, ' ');
  if (a === b) return true;
  // Require identical first letter and minimum length 6 for 1-typo tolerance
  if (a[0] !== b[0]) return false;
  if (Math.min(a.length, b.length) < 6) return false;
  return levenshteinDistance(a, b) <= 1;
}
