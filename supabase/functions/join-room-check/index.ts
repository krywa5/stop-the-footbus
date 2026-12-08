// Supabase Edge Function: join-room-check
// Hashes caller IP with SHA-256 + server salt so raw IPs are never stored in DB,
// and executes `check_room_ban` RPC to enforce room-specific and host-global bans even for unauthenticated guests.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

async function hashIpAddress(ip: string, salt: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(`${ip}:${salt}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const { roomCode, userId, guestToken, action, banPayload } = await req.json();
    const forwardedFor = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? '0.0.0.0';
    const salt = Deno.env.get('BAN_IP_SALT') ?? 'footbus-default-salt';
    const callerIpHash = await hashIpAddress(forwardedFor, salt);

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    );

    if (action === 'check') {
      const { data, error } = await supabase.rpc('check_room_ban', {
        p_room_code: roomCode,
        p_user_id: userId ?? null,
        p_guest_token: guestToken ?? null,
        p_ip_hash: callerIpHash,
      });

      if (error) throw error;

      return new Response(JSON.stringify({ ...data, ipHash: callerIpHash }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'ban' && banPayload) {
      const { error } = await supabase.from('player_bans').insert({
        scope: banPayload.scope,
        room_id: banPayload.roomId ?? null,
        host_user_id: banPayload.hostUserId ?? null,
        host_guest_token: banPayload.hostGuestToken,
        banned_user_id: banPayload.bannedUserId ?? null,
        banned_guest_token: banPayload.bannedGuestToken ?? null,
        banned_ip_hash: banPayload.bannedIpHash ?? null,
        banned_display_name: banPayload.bannedDisplayName,
      });

      if (error) throw error;

      return new Response(JSON.stringify({ ok: true }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Unsupported action' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : 'Unknown error' }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    );
  }
});
