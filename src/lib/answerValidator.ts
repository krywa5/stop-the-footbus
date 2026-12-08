import {
  FOOTBALL_MONONYMS,
  FOOTBALL_TERMS_DICTIONARY,
  SEED_ENTITIES,
} from '@/data/footballDictionary';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import {
  extractPersonNameCandidates,
  getNormalizedFirstLetter,
  isCloseMatch,
  normalizeText,
  stripClubGenericPrefix,
} from '@/lib/textNormalization';
import type { CategoryId, LatinLetter, ValidatedCellResult } from '@/types/game';

const LOCAL_VALIDATION_CACHE_KEY = 'footbus_validated_answers_v1';

interface CachedValidationEntry {
  isValid: boolean;
  canonicalName: string;
  normalizedEntity: string;
  source: ValidatedCellResult['source'];
}

const memoryValidationCache = new Map<string, CachedValidationEntry>();

function loadLocalCache(): void {
  if (memoryValidationCache.size > 0) return;
  try {
    const raw = localStorage.getItem(LOCAL_VALIDATION_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Record<string, CachedValidationEntry>;
    for (const [k, v] of Object.entries(parsed)) {
      memoryValidationCache.set(k, v);
    }
  } catch {
    // ignore storage errors
  }
}

function saveToLocalCache(key: string, value: CachedValidationEntry): void {
  memoryValidationCache.set(key, value);
  try {
    const obj: Record<string, CachedValidationEntry> = {};
    // Cap stored cache at 600 recent entries
    const entries = Array.from(memoryValidationCache.entries()).slice(-600);
    for (const [k, v] of entries) {
      obj[k] = v;
    }
    localStorage.setItem(LOCAL_VALIDATION_CACHE_KEY, JSON.stringify(obj));
  } catch {
    // ignore storage errors
  }
}

function checkPersonMatchesLetter(rawOrCanonicalName: string, targetLetter: LatinLetter): boolean {
  const { primarySurname, particleSurname, isSingleWord, fullNormalized } =
    extractPersonNameCandidates(rawOrCanonicalName);

  // Check known single-word football mononym (e.g. Neymar, Ronaldinho, Pele, Rodri)
  for (const mono of FOOTBALL_MONONYMS) {
    const monoNorm = normalizeText(mono);
    if (
      (isCloseMatch(fullNormalized, monoNorm) || isCloseMatch(primarySurname, monoNorm)) &&
      getNormalizedFirstLetter(monoNorm) === targetLetter
    ) {
      return true;
    }
  }

  if (isSingleWord) {
    return getNormalizedFirstLetter(primarySurname) === targetLetter;
  }

  if (getNormalizedFirstLetter(primarySurname) === targetLetter) {
    return true;
  }
  if (particleSurname && getNormalizedFirstLetter(particleSurname) === targetLetter) {
    return true;
  }
  return false;
}

function matchFromBuiltInDictionary(
  category: CategoryId,
  letter: LatinLetter,
  rawInput: string,
): CachedValidationEntry | null {
  if (category === 'term') {
    const normInput = normalizeText(rawInput);
    for (const term of FOOTBALL_TERMS_DICTIONARY) {
      // Allow matching base term without parenthetical clarifications, e.g. "xG (Expected Goals)" -> "xG"
      const baseTerm = term.replace(/\s*\([^)]*\)/g, '').trim();
      const normTerm = normalizeText(term);
      const normBase = normalizeText(baseTerm);

      const termStartsOk =
        getNormalizedFirstLetter(normBase) === letter ||
        getNormalizedFirstLetter(normTerm) === letter;

      if (!termStartsOk) continue;

      if (
        normInput === normBase ||
        normInput === normTerm ||
        isCloseMatch(normInput, normBase)
      ) {
        return {
          isValid: true,
          canonicalName: baseTerm,
          normalizedEntity: normBase,
          source: 'dictionary',
        };
      }
    }
    return null;
  }

  if (category === 'player' || category === 'coach') {
    const inputInfo = extractPersonNameCandidates(rawInput);

    // 1. Check mononyms list for players & coaches (e.g. Tite, Xavi, Neymar, Pele)
    for (const mono of FOOTBALL_MONONYMS) {
      const monoNorm = normalizeText(mono);
      if (getNormalizedFirstLetter(monoNorm) !== letter) continue;
      if (
        inputInfo.fullNormalized === monoNorm ||
        isCloseMatch(inputInfo.fullNormalized, monoNorm)
      ) {
        return {
          isValid: true,
          canonicalName: mono,
          normalizedEntity: monoNorm,
          source: 'dictionary',
        };
      }
    }

    // 2. Check seed players / coaches by surname or full name
    const list = SEED_ENTITIES[category];
    for (const fullName of list) {
      const seedInfo = extractPersonNameCandidates(fullName);
      const surnameMatchesLetter =
        getNormalizedFirstLetter(seedInfo.primarySurname) === letter ||
        (seedInfo.particleSurname !== null &&
          getNormalizedFirstLetter(seedInfo.particleSurname) === letter);

      if (!surnameMatchesLetter) continue;

      const matchesFull = isCloseMatch(inputInfo.fullNormalized, seedInfo.fullNormalized);
      const matchesPrimarySurname =
        inputInfo.isSingleWord &&
        isCloseMatch(inputInfo.primarySurname, seedInfo.primarySurname);
      const matchesParticleSurname =
        seedInfo.particleSurname !== null &&
        isCloseMatch(inputInfo.fullNormalized, seedInfo.particleSurname);

      if (matchesFull || matchesPrimarySurname || matchesParticleSurname) {
        return {
          isValid: true,
          canonicalName: fullName.trim(),
          normalizedEntity: seedInfo.primarySurname,
          source: 'dictionary',
        };
      }
    }

    return null;
  }

  if (category === 'club') {
    const { coreName } = stripClubGenericPrefix(rawInput);
    const normCoreInput = normalizeText(coreName);
    if (getNormalizedFirstLetter(normCoreInput) !== letter) {
      return null;
    }

    for (const club of SEED_ENTITIES.club) {
      const { coreName: seedCore } = stripClubGenericPrefix(club);
      const normSeed = normalizeText(seedCore);
      if (getNormalizedFirstLetter(normSeed) !== letter) continue;

      // Also allow matching primary club token when distinctive (e.g. "Legia" for "Legia Warszawa", "Ajax" for "Ajax Amsterdam", "Benfica" for "Benfica Lizbona")
      const firstWord = normSeed.split(' ')[0];
      const distinctiveSingleWord =
        firstWord.length >= 4 &&
        !['real', 'inter', 'united', 'city', 'sporting', 'olympique', 'dinamo', 'dynamo', 'red'].includes(
          firstWord,
        );

      if (
        isCloseMatch(normCoreInput, normSeed) ||
        (distinctiveSingleWord && isCloseMatch(normCoreInput, firstWord))
      ) {
        return {
          isValid: true,
          canonicalName: club.trim(),
          normalizedEntity: normSeed,
          source: 'dictionary',
        };
      }
    }
    return null;
  }

  // national_team, stadium, competition
  const normInput = normalizeText(rawInput);
  // Strip optional "Reprezentacja ..." or "Stadion ..." if user wrote e.g. "Stadion Wembley" on W?
  // Note: If letter is S and user wrote "Stadion Narodowy" or "San Siro", normInput starts with S.
  for (const item of SEED_ENTITIES[category]) {
    const normSeed = normalizeText(item);
    if (getNormalizedFirstLetter(normSeed) !== letter) continue;
    if (isCloseMatch(normInput, normSeed)) {
      return {
        isValid: true,
        canonicalName: item.trim(),
        normalizedEntity: normSeed,
        source: 'dictionary',
      };
    }
  }

  return null;
}

const WIKIDATA_CATEGORY_KEYWORDS: Record<Exclude<CategoryId, 'term'>, RegExp> = {
  player: /piłkarz|pilkarz|footballer|football player|soccer player|goalkeeper|bramkarz/i,
  coach: /trener|selekcjoner|football manager|football coach|soccer coach|piłkarz i trener/i,
  club: /klub piłkarski|klub pilkarski|football club|soccer club|sports club|drużyna piłkarska/i,
  national_team: /reprezentacja|national.*football team|państwo|kraj|country|sovereign state/i,
  stadium: /stadion|stadium|arena|sports venue|obiekt sportowy/i,
  competition:
    /liga piłkarska|rozgrywki|turniej|puchar|football league|football competition|cup|championship|trofeum|nagroda piłkarska|ballon/i,
};

const WIKIDATA_CATEGORY_QIDS: Record<Exclude<CategoryId, 'term'>, Set<string>> = {
  player: new Set(['Q937857', 'Q628099']),
  coach: new Set(['Q628099', 'Q19204627', 'Q5137571']),
  club: new Set(['Q476028', 'Q847017', 'Q103229495']),
  national_team: new Set(['Q6979593', 'Q23847779', 'Q6256', 'Q3624078', 'Q3336843']),
  stadium: new Set(['Q483110', 'Q1154710', 'Q1076486']),
  competition: new Set(['Q15991303', 'Q27020041', 'Q1478437', 'Q18608583', 'Q618779', 'Q13406554']),
};

async function queryWikidataLive(
  category: Exclude<CategoryId, 'term'>,
  letter: LatinLetter,
  queryText: string,
): Promise<CachedValidationEntry | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4500);

  try {
    // Search Wikidata in Polish and English with CORS origin=*
    const searchUrl = new URL('https://www.wikidata.org/w/api.php');
    searchUrl.searchParams.set('action', 'wbsearchentities');
    searchUrl.searchParams.set('search', queryText);
    searchUrl.searchParams.set('language', 'pl');
    searchUrl.searchParams.set('uselang', 'pl');
    searchUrl.searchParams.set('format', 'json');
    searchUrl.searchParams.set('limit', '6');
    searchUrl.searchParams.set('origin', '*');

    const searchRes = await fetch(searchUrl.toString(), { signal: controller.signal });
    if (!searchRes.ok) return null;
    const searchJson = (await searchRes.json()) as {
      search?: Array<{ id: string; label?: string; description?: string }>;
    };

    let candidates = searchJson.search ?? [];
    if (candidates.length === 0) {
      // Fallback search in English for international names/stadiums
      searchUrl.searchParams.set('language', 'en');
      searchUrl.searchParams.set('uselang', 'en');
      const enRes = await fetch(searchUrl.toString(), { signal: controller.signal });
      if (enRes.ok) {
        const enJson = (await enRes.json()) as {
          search?: Array<{ id: string; label?: string; description?: string }>;
        };
        candidates = enJson.search ?? [];
      }
    }

    if (candidates.length === 0) return null;

    const ids = candidates.map((c) => c.id).join('|');
    const entityUrl = new URL('https://www.wikidata.org/w/api.php');
    entityUrl.searchParams.set('action', 'wbgetentities');
    entityUrl.searchParams.set('ids', ids);
    entityUrl.searchParams.set('props', 'claims|labels|descriptions');
    entityUrl.searchParams.set('languages', 'pl|en');
    entityUrl.searchParams.set('format', 'json');
    entityUrl.searchParams.set('origin', '*');

    const entityRes = await fetch(entityUrl.toString(), { signal: controller.signal });
    if (!entityRes.ok) return null;
    const entityJson = (await entityRes.json()) as {
      entities?: Record<
        string,
        {
          labels?: Record<string, { value: string }>;
          descriptions?: Record<string, { value: string }>;
          claims?: Record<
            string,
            Array<{ mainsnak?: { datavalue?: { value?: { id?: string } } } }>
          >;
        }
      >;
    };

    const allowedQids = WIKIDATA_CATEGORY_QIDS[category];
    const descRegex = WIKIDATA_CATEGORY_KEYWORDS[category];

    for (const candidate of candidates) {
      const entity = entityJson.entities?.[candidate.id];
      if (!entity) continue;

      const labelPl = entity.labels?.pl?.value;
      const labelEn = entity.labels?.en?.value;
      const canonicalLabel = labelPl ?? labelEn ?? candidate.label ?? queryText;
      const descCombined = `${entity.descriptions?.pl?.value ?? ''} ${
        entity.descriptions?.en?.value ?? ''
      } ${candidate.description ?? ''}`;

      const claims = entity.claims ?? {};
      const p31 = claims.P31 ?? []; // instance of
      const p106 = claims.P106 ?? []; // occupation
      const p641 = claims.P641 ?? []; // sport (Q2736 = association football)
      const p39 = claims.P39 ?? []; // position held

      const claimQids = [...p31, ...p106, ...p39]
        .map((c) => c.mainsnak?.datavalue?.value?.id)
        .filter((v): v is string => Boolean(v));
      const sportQids = p641
        .map((c) => c.mainsnak?.datavalue?.value?.id)
        .filter((v): v is string => Boolean(v));

      const matchesQid = claimQids.some((id) => allowedQids.has(id));
      const matchesDesc = descRegex.test(descCombined);
      const isFootballSport =
        sportQids.includes('Q2736') || /piłk|pilk|football|soccer|futbol/i.test(descCombined);

      // Reject non-football athletes (e.g. basketball/tennis players)
      if ((category === 'player' || category === 'coach') && !matchesQid && !matchesDesc) {
        continue;
      }
      if (category === 'club' && !matchesQid && !(matchesDesc && isFootballSport)) {
        continue;
      }
      if (!matchesQid && !matchesDesc) {
        continue;
      }

      // Verify letter rule against canonical entity label!
      if (category === 'player' || category === 'coach') {
        if (
          !checkPersonMatchesLetter(canonicalLabel, letter) &&
          !checkPersonMatchesLetter(labelEn ?? canonicalLabel, letter)
        ) {
          continue;
        }
        const surnameKey = extractPersonNameCandidates(canonicalLabel).primarySurname;
        return {
          isValid: true,
          canonicalName: canonicalLabel,
          normalizedEntity: surnameKey || normalizeText(canonicalLabel),
          source: 'wikidata',
        };
      }

      if (category === 'club') {
        const { coreName } = stripClubGenericPrefix(canonicalLabel);
        const { coreName: coreInput } = stripClubGenericPrefix(queryText);
        if (
          getNormalizedFirstLetter(coreName) !== letter &&
          getNormalizedFirstLetter(coreInput) !== letter
        ) {
          continue;
        }
        // Reject explicit reserve / 3rd+ division amateur teams if description mentions 4th/5th tier
        if (/ czwart| piąt| 4th| 5th|amateur|rezerw/i.test(descCombined)) {
          continue;
        }
        return {
          isValid: true,
          canonicalName: canonicalLabel,
          normalizedEntity: normalizeText(coreName),
          source: 'wikidata',
        };
      }

      const normCanonical = normalizeText(canonicalLabel);
      const normQuery = normalizeText(queryText);
      if (
        getNormalizedFirstLetter(normCanonical) !== letter &&
        getNormalizedFirstLetter(normQuery) !== letter
      ) {
        continue;
      }

      return {
        isValid: true,
        canonicalName: canonicalLabel,
        normalizedEntity: candidate.id.toLowerCase(),
        source: 'wikidata',
      };
    }

    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function queryTheSportsDbLive(
  category: Exclude<CategoryId, 'term'>,
  letter: LatinLetter,
  queryText: string,
): Promise<CachedValidationEntry | null> {
  if (category !== 'player' && category !== 'club') return null;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3500);

  try {
    if (category === 'player') {
      const url = `https://www.thesportsdb.com/api/v1/json/3/searchplayers.php?p=${encodeURIComponent(
        queryText,
      )}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        player?: Array<{ strPlayer: string; strSport: string }>;
      };
      const soccerPlayer = (json.player ?? []).find(
        (p) =>
          p.strSport?.toLowerCase() === 'soccer' &&
          checkPersonMatchesLetter(p.strPlayer, letter),
      );
      if (soccerPlayer) {
        const surname = extractPersonNameCandidates(soccerPlayer.strPlayer).primarySurname;
        return {
          isValid: true,
          canonicalName: soccerPlayer.strPlayer,
          normalizedEntity: surname || normalizeText(soccerPlayer.strPlayer),
          source: 'thesportsdb',
        };
      }
    }

    if (category === 'club') {
      const url = `https://www.thesportsdb.com/api/v1/json/3/searchteams.php?t=${encodeURIComponent(
        queryText,
      )}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return null;
      const json = (await res.json()) as {
        teams?: Array<{ strTeam: string; strSport: string }>;
      };
      const soccerTeam = (json.teams ?? []).find((t) => {
        if (t.strSport?.toLowerCase() !== 'soccer') return false;
        const { coreName } = stripClubGenericPrefix(t.strTeam);
        return getNormalizedFirstLetter(coreName) === letter;
      });
      if (soccerTeam) {
        const { coreName } = stripClubGenericPrefix(soccerTeam.strTeam);
        return {
          isValid: true,
          canonicalName: soccerTeam.strTeam,
          normalizedEntity: normalizeText(coreName),
          source: 'thesportsdb',
        };
      }
    }

    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Validates a single player answer against letter constraints, prefix/surname rules,
 * local + Supabase DB cache, built-in dictionary, and live Wikidata + TheSportsDB APIs.
 */
export async function validateAnswer(
  category: CategoryId,
  letter: LatinLetter,
  rawInput: string,
): Promise<ValidatedCellResult> {
  loadLocalCache();
  const trimmed = (rawInput ?? '').trim();

  if (trimmed.length < 2) {
    return {
      rawInput: trimmed,
      normalizedEntity: '',
      canonicalName: '',
      isValid: false,
      points: 0,
      source: 'invalid',
      reason: 'empty_or_too_short',
    };
  }

  // 1. Pre-check category-specific starting letter rules BEFORE hitting external APIs
  if (category === 'club') {
    const { coreName, hadGenericPrefix } = stripClubGenericPrefix(trimmed);
    const coreLetter = getNormalizedFirstLetter(coreName);
    if (coreLetter !== letter) {
      return {
        rawInput: trimmed,
        normalizedEntity: '',
        canonicalName: trimmed,
        isValid: false,
        points: 0,
        source: 'invalid',
        reason: hadGenericPrefix ? 'club_generic_prefix_ignored' : 'wrong_letter',
      };
    }
  } else if (category === 'player' || category === 'coach') {
    if (!checkPersonMatchesLetter(trimmed, letter)) {
      return {
        rawInput: trimmed,
        normalizedEntity: '',
        canonicalName: trimmed,
        isValid: false,
        points: 0,
        source: 'invalid',
        reason: 'surname_wrong_letter',
      };
    }
  } else {
    const firstLetter = getNormalizedFirstLetter(trimmed);
    if (firstLetter !== letter) {
      return {
        rawInput: trimmed,
        normalizedEntity: '',
        canonicalName: trimmed,
        isValid: false,
        points: 0,
        source: 'invalid',
        reason: 'wrong_letter',
      };
    }
  }

  const normalizedInput =
    category === 'club'
      ? normalizeText(stripClubGenericPrefix(trimmed).coreName)
      : normalizeText(trimmed);

  const cacheKey = `${category}:${letter}:${normalizedInput}`;

  // 2. Check in-memory / LocalStorage cache
  const cachedLocal = memoryValidationCache.get(cacheKey);
  if (cachedLocal) {
    return {
      rawInput: trimmed,
      normalizedEntity: cachedLocal.normalizedEntity,
      canonicalName: cachedLocal.canonicalName,
      isValid: cachedLocal.isValid,
      points: 0,
      source: 'cache',
    };
  }

  // 3. Check built-in dictionary & curated high-frequency seed entities (<1ms)
  const dictHit = matchFromBuiltInDictionary(category, letter, trimmed);
  if (dictHit) {
    saveToLocalCache(cacheKey, dictHit);
    return {
      rawInput: trimmed,
      normalizedEntity: dictHit.normalizedEntity,
      canonicalName: dictHit.canonicalName,
      isValid: true,
      points: 0,
      source: dictHit.source,
    };
  }

  // 4. Check Supabase shared cache (if Supabase is configured)
  if (isSupabaseConfigured && supabase) {
    try {
      if (category === 'term') {
        const { data: termRow } = await supabase
          .from('football_terms')
          .select('term, normalized_term')
          .eq('letter', letter)
          .eq('normalized_term', normalizedInput)
          .maybeSingle();

        if (termRow) {
          const hit: CachedValidationEntry = {
            isValid: true,
            canonicalName: termRow.term,
            normalizedEntity: termRow.normalized_term,
            source: 'dictionary',
          };
          saveToLocalCache(cacheKey, hit);
          return {
            rawInput: trimmed,
            normalizedEntity: hit.normalizedEntity,
            canonicalName: hit.canonicalName,
            isValid: true,
            points: 0,
            source: 'dictionary',
          };
        }
      } else {
        const { data: dbCache } = await supabase
          .from('validated_answers_cache')
          .select('canonical_name, is_valid')
          .eq('category', category)
          .eq('letter', letter)
          .eq('normalized_input', normalizedInput)
          .maybeSingle();

        if (dbCache) {
          const normEnt =
            category === 'player' || category === 'coach'
              ? extractPersonNameCandidates(dbCache.canonical_name).primarySurname
              : normalizeText(dbCache.canonical_name);
          const hit: CachedValidationEntry = {
            isValid: dbCache.is_valid,
            canonicalName: dbCache.canonical_name,
            normalizedEntity: normEnt,
            source: 'cache',
          };
          saveToLocalCache(cacheKey, hit);
          return {
            rawInput: trimmed,
            normalizedEntity: hit.normalizedEntity,
            canonicalName: hit.canonicalName,
            isValid: hit.isValid,
            points: 0,
            source: 'cache',
          };
        }
      }
    } catch {
      // proceed to live external APIs
    }
  }

  // For "Pojęcie / Sprzęt / Zagranie", dictionary is authoritative (plus VAR voting in Multiplayer!)
  if (category === 'term') {
    return {
      rawInput: trimmed,
      normalizedEntity: '',
      canonicalName: trimmed,
      isValid: false,
      points: 0,
      source: 'invalid',
      reason: 'not_found_in_dictionary',
    };
  }

  // 5. Query Live External APIs (Wikidata first, then TheSportsDB fallback)
  const searchQuery =
    category === 'club' ? stripClubGenericPrefix(trimmed).coreName : trimmed;

  const wikidataHit = await queryWikidataLive(category, letter, searchQuery);
  const apiHit =
    wikidataHit ?? (await queryTheSportsDbLive(category, letter, searchQuery));

  if (apiHit) {
    saveToLocalCache(cacheKey, apiHit);

    if (isSupabaseConfigured && supabase) {
      supabase
        .from('validated_answers_cache')
        .upsert({
          category,
          letter,
          normalized_input: normalizedInput,
          canonical_name: apiHit.canonicalName,
          is_valid: true,
          source: apiHit.source,
        })
        .then(() => undefined, () => undefined);
    }

    return {
      rawInput: trimmed,
      normalizedEntity: apiHit.normalizedEntity,
      canonicalName: apiHit.canonicalName,
      isValid: true,
      points: 0,
      source: apiHit.source,
    };
  }

  return {
    rawInput: trimmed,
    normalizedEntity: '',
    canonicalName: trimmed,
    isValid: false,
    points: 0,
    source: 'invalid',
    reason: 'not_verified_by_api',
  };
}

/**
 * Draws a random unused Latin letter from the room's allowed pool (strictly Latin A-Z).
 */
export function drawNextLatinLetter(
  usedLetters: LatinLetter[],
  includeRareLatinLetters: boolean,
): LatinLetter {
  const core: LatinLetter[] = [
    'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K',
    'L', 'M', 'N', 'O', 'P', 'R', 'S', 'T', 'U', 'W', 'Z',
  ];
  const rare: LatinLetter[] = ['Q', 'V', 'X', 'Y'];
  const fullPool = includeRareLatinLetters ? [...core, ...rare] : core;
  const usedSet = new Set(usedLetters);
  const available = fullPool.filter((l) => !usedSet.has(l));
  const pool = available.length > 0 ? available : fullPool;
  return pool[Math.floor(Math.random() * pool.length)];
}
