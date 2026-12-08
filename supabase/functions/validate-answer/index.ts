// Supabase Edge Function: validate-answer
// Server-side proxy + cache for Wikidata & TheSportsDB validation so verified answers are shared across all players.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const WIKIDATA_QIDS_BY_CATEGORY: Record<string, string[]> = {
  player: ['Q937857', 'Q628099'], // association football player
  coach: ['Q628099', 'Q19204627', 'Q5137571'], // association football manager / coach
  club: ['Q476028', 'Q847017', 'Q103229495'], // association football club
  national_team: ['Q6979593', 'Q23847779', 'Q6256', 'Q3624078'], // national football team / sovereign country
  stadium: ['Q483110', 'Q1154710', 'Q1076486'], // stadium / football stadium / sports venue
  competition: ['Q15991303', 'Q27020041', 'Q1478437', 'Q18608583', 'Q618779'], // football league / tournament / award
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { category, letter, normalizedInput, rawQuery } = await req.json();

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );

    const { data: cached } = await supabase
      .from('validated_answers_cache')
      .select('*')
      .eq('category', category)
      .eq('letter', letter)
      .eq('normalized_input', normalizedInput)
      .maybeSingle();

    if (cached) {
      return new Response(
        JSON.stringify({
          isValid: cached.is_valid,
          canonicalName: cached.canonical_name,
          source: 'cache',
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const searchUrl = new URL('https://www.wikidata.org/w/api.php');
    searchUrl.searchParams.set('action', 'wbsearchentities');
    searchUrl.searchParams.set('search', rawQuery);
    searchUrl.searchParams.set('language', 'pl');
    searchUrl.searchParams.set('uselang', 'pl');
    searchUrl.searchParams.set('format', 'json');
    searchUrl.searchParams.set('limit', '6');

    const searchRes = await fetch(searchUrl.toString());
    const searchJson = await searchRes.json();
    const candidates: Array<{ id: string; label?: string; description?: string }> =
      searchJson?.search ?? [];

    if (candidates.length === 0) {
      return new Response(
        JSON.stringify({ isValid: false, canonicalName: rawQuery, source: 'wikidata' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      );
    }

    const ids = candidates.map((c) => c.id).join('|');
    const entityUrl = new URL('https://www.wikidata.org/w/api.php');
    entityUrl.searchParams.set('action', 'wbgetentities');
    entityUrl.searchParams.set('ids', ids);
    entityUrl.searchParams.set('props', 'claims|labels|descriptions');
    entityUrl.searchParams.set('languages', 'pl|en');
    entityUrl.searchParams.set('format', 'json');

    const entityRes = await fetch(entityUrl.toString());
    const entityJson = await entityRes.json();
    const allowedQids = new Set(WIKIDATA_QIDS_BY_CATEGORY[category] ?? []);

    let matchedLabel: string | null = null;
    let matchedId: string | null = null;

    for (const candidate of candidates) {
      const entity = entityJson?.entities?.[candidate.id];
      if (!entity?.claims) continue;

      const p31 = entity.claims.P31 ?? []; // instance of
      const p106 = entity.claims.P106 ?? []; // occupation
      const p641 = entity.claims.P641 ?? []; // sport (Q2736 = association football)

      const claimIds = [...p31, ...p106]
        .map((c: { mainsnak?: { datavalue?: { value?: { id?: string } } } }) => c?.mainsnak?.datavalue?.value?.id)
        .filter(Boolean);

      const sportIds = p641
        .map((c: { mainsnak?: { datavalue?: { value?: { id?: string } } } }) => c?.mainsnak?.datavalue?.value?.id)
        .filter(Boolean);

      const desc = (
        entity.descriptions?.pl?.value ??
        entity.descriptions?.en?.value ??
        candidate.description ??
        ''
      ).toLowerCase();

      const hasAllowedQid = claimIds.some((qid: string) => allowedQids.has(qid));
      const isFootballRelated =
        sportIds.includes('Q2736') ||
        /piłk|football|soccer|futbol|stadion|stadium|trener|manager/.test(desc);

      if (hasAllowedQid || isFootballRelated) {
        matchedLabel =
          entity.labels?.pl?.value ?? entity.labels?.en?.value ?? candidate.label ?? rawQuery;
        matchedId = candidate.id;
        break;
      }
    }

    const isValid = matchedLabel !== null;
    const canonicalName = matchedLabel ?? rawQuery;

    if (isValid) {
      await supabase.from('validated_answers_cache').upsert({
        category,
        letter,
        normalized_input: normalizedInput,
        canonical_name: canonicalName,
        is_valid: true,
        source: 'wikidata',
        entity_id: matchedId,
      });
    }

    return new Response(
      JSON.stringify({ isValid, canonicalName, source: 'wikidata', entityId: matchedId }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Validation failed' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
