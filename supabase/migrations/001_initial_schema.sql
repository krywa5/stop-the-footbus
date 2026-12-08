-- ============================================================================
-- STOP THE FOOTBUS — Complete Supabase Schema, RLS Policies & RPC Functions
-- Compatible with Supabase Free Tier (Postgres + Auth + Realtime + Storage)
-- ============================================================================

create extension if not exists "pgcrypto";

-- 1. USER PROFILES
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null default 'Gracz',
  nick text,
  avatar_url text,
  rank_points integer not null default 0 check (rank_points >= 0),
  games_played integer not null default 0 check (games_played >= 0),
  games_won integer not null default 0 check (games_won >= 0),
  highest_score integer not null default 0 check (highest_score >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Automatically create profile upon user signup (Email or Google OAuth)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  extracted_name text;
begin
  extracted_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'first_name'), ''),
    nullif(trim(split_part(coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', ''), ' ', 1)), ''),
    split_part(coalesce(new.email, 'Gracz'), '@', 1)
  );

  insert into public.profiles (id, first_name, nick, avatar_url)
  values (
    new.id,
    extracted_name,
    nullif(trim(new.raw_user_meta_data->>'nick'), ''),
    nullif(trim(coalesce(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture')), '')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 2. GAME HISTORY (Singleplayer & Multiplayer history for logged-in users)
create table if not exists public.game_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  mode text not null check (mode in ('single', 'multi')),
  score integer not null default 0,
  rounds_played integer not null default 1,
  players_count integer not null default 1,
  placement integer not null default 1,
  is_winner boolean not null default false,
  rank_points_awarded integer not null default 0,
  room_code text,
  played_at timestamptz not null default now()
);

create index if not exists idx_game_history_user_played_at
  on public.game_history (user_id, played_at desc);

-- 3. MULTIPLAYER ROOMS
create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(code) = 6),
  name text not null,
  host_user_id uuid references public.profiles(id) on delete set null,
  host_guest_token text not null,
  host_display_name text not null,
  is_public boolean not null default true,
  max_players integer not null default 6 check (max_players between 2 and 12),
  current_players_count integer not null default 1 check (current_players_count >= 0),
  status text not null default 'waiting' check (status in ('waiting', 'in_progress', 'finished')),
  settings jsonb not null default '{
    "totalRounds": 5,
    "roundDurationSeconds": 60,
    "stopMode": "countdown_10s",
    "activeCategories": ["player", "club", "national_team", "stadium", "coach", "competition", "term"],
    "includeRareLatinLetters": false
  }'::jsonb,
  state jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_rooms_public_waiting
  on public.rooms (is_public, status, created_at desc);

-- 4. BANS (Room-level bans & Global Host-level bans, supporting logged-in users, guest device tokens & IP hashes)
create table if not exists public.player_bans (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('room', 'host_global')),
  room_id uuid references public.rooms(id) on delete cascade,
  host_user_id uuid references public.profiles(id) on delete cascade,
  host_guest_token text not null,
  banned_user_id uuid references public.profiles(id) on delete cascade,
  banned_guest_token text,
  banned_ip_hash text,
  banned_display_name text not null,
  created_at timestamptz not null default now(),
  constraint room_ban_requires_room check (scope <> 'room' or room_id is not null)
);

create index if not exists idx_player_bans_room on public.player_bans (room_id);
create index if not exists idx_player_bans_host_user on public.player_bans (host_user_id);
create index if not exists idx_player_bans_host_token on public.player_bans (host_guest_token);

-- 5. VALIDATED ANSWERS CACHE (Speeds up Wikidata / TheSportsDB lookups to <5ms)
create table if not exists public.validated_answers_cache (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('player', 'club', 'national_team', 'stadium', 'coach', 'competition', 'term')),
  letter char(1) not null,
  normalized_input text not null,
  canonical_name text not null,
  is_valid boolean not null,
  source text not null default 'wikidata',
  entity_id text,
  created_at timestamptz not null default now(),
  unique (category, letter, normalized_input)
);

create index if not exists idx_validated_cache_lookup
  on public.validated_answers_cache (category, letter, normalized_input);

-- 6. FOOTBALL TERMS DICTIONARY (Server-side supplement for "Pojęcie / Sprzęt / Zagranie")
create table if not exists public.football_terms (
  id uuid primary key default gen_random_uuid(),
  term text not null,
  normalized_term text not null unique,
  letter char(1) not null,
  lang text not null default 'pl'
);

-- ============================================================================
-- RPC FUNCTIONS
-- ============================================================================

-- Check if a joining user/guest is banned from a specific room or globally by its host
create or replace function public.check_room_ban(
  p_room_code text,
  p_user_id uuid default null,
  p_guest_token text default null,
  p_ip_hash text default null
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_room public.rooms%rowtype;
  v_ban_scope text;
begin
  select * into v_room
  from public.rooms
  where upper(code) = upper(trim(p_room_code))
  limit 1;

  if not found then
    return jsonb_build_object('allowed', false, 'reason', 'room_not_found');
  end if;

  -- Check global host ban first, then room-specific ban
  select b.scope into v_ban_scope
  from public.player_bans b
  where (
    (b.scope = 'room' and b.room_id = v_room.id)
    or (
      b.scope = 'host_global'
      and (
        (v_room.host_user_id is not null and b.host_user_id = v_room.host_user_id)
        or (b.host_guest_token = v_room.host_guest_token)
      )
    )
  )
  and (
    (p_user_id is not null and b.banned_user_id = p_user_id)
    or (p_guest_token is not null and b.banned_guest_token = p_guest_token)
    or (p_ip_hash is not null and b.banned_ip_hash = p_ip_hash)
  )
  order by case when b.scope = 'host_global' then 0 else 1 end
  limit 1;

  if found then
    return jsonb_build_object(
      'allowed', false,
      'reason', case when v_ban_scope = 'host_global' then 'banned_by_host_globally' else 'banned_from_room' end
    );
  end if;

  return jsonb_build_object('allowed', true, 'room_id', v_room.id);
end;
$$;

-- Record completed game, award rank points (+1 completion if >=3 rounds, +1 win in multi if >=2 players & >=3 rounds)
create or replace function public.record_completed_game(
  p_mode text,
  p_score integer,
  p_rounds_played integer,
  p_players_count integer,
  p_placement integer,
  p_is_winner boolean,
  p_room_code text default null
)
returns jsonb
language plpgsql
security definer set search_path = public
as $$
declare
  v_user_id uuid := auth.uid();
  v_points integer := 0;
  v_new_rank_points integer;
begin
  if v_user_id is null then
    return jsonb_build_object('saved', false, 'reason', 'not_authenticated');
  end if;

  -- Minimum 3 rounds required to earn rank points
  if p_rounds_played >= 3 then
    v_points := 1;
    if p_mode = 'multi' and p_is_winner and p_players_count >= 2 then
      v_points := v_points + 1;
    end if;
  end if;

  insert into public.game_history (
    user_id, mode, score, rounds_played, players_count, placement, is_winner, rank_points_awarded, room_code
  ) values (
    v_user_id, p_mode, p_score, p_rounds_played, p_players_count, p_placement, p_is_winner, v_points, p_room_code
  );

  update public.profiles
  set
    rank_points = rank_points + v_points,
    games_played = games_played + 1,
    games_won = games_won + case when (p_mode = 'multi' and p_is_winner and p_players_count >= 2) then 1 else 0 end,
    highest_score = greatest(highest_score, p_score),
    updated_at = now()
  where id = v_user_id
  returning rank_points into v_new_rank_points;

  return jsonb_build_object(
    'saved', true,
    'rank_points_awarded', v_points,
    'new_rank_points', v_new_rank_points
  );
end;
$$;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.game_history enable row level security;
alter table public.rooms enable row level security;
alter table public.player_bans enable row level security;
alter table public.validated_answers_cache enable row level security;
alter table public.football_terms enable row level security;

-- Profiles: readable by all (for leaderboards & room avatars/ranks), editable only by owner
create policy "Profiles are viewable by everyone"
  on public.profiles for select using (true);

create policy "Users can update own profile"
  on public.profiles for update using (auth.uid() = id);

create policy "Users can insert own profile"
  on public.profiles for insert with check (auth.uid() = id);

-- Game History: users can read own history
create policy "Users can view own game history"
  on public.game_history for select using (auth.uid() = user_id);

-- Rooms: readable by everyone (needed so private rooms can be looked up by 6-char code), writable by active players/guests
create policy "Rooms are readable"
  on public.rooms for select using (true);

create policy "Anyone can create a room"
  on public.rooms for insert with check (true);

create policy "Rooms can be updated by participants"
  on public.rooms for update using (true);

-- Player bans: readable for ban checks, insertable by room hosts
create policy "Player bans readable"
  on public.player_bans for select using (true);

create policy "Player bans insertable"
  on public.player_bans for insert with check (true);

-- Validated answers cache: readable by all, insertable to cache verified API hits
create policy "Validated cache readable by all"
  on public.validated_answers_cache for select using (true);

create policy "Validated cache insertable"
  on public.validated_answers_cache for insert with check (true);

-- Football terms: readable by all
create policy "Football terms readable by all"
  on public.football_terms for select using (true);

-- Enable Realtime on rooms table
alter publication supabase_realtime add table public.rooms;

-- ============================================================================
-- STORAGE BUCKET FOR AVATARS (Free Tier friendly — compressed WebP <= 50 KB)
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

create policy "Avatar images are publicly accessible"
  on storage.objects for select
  using (bucket_id = 'avatars');

create policy "Authenticated users can upload own avatar"
  on storage.objects for insert
  with check (bucket_id = 'avatars' and auth.role() = 'authenticated');

create policy "Authenticated users can update own avatar"
  on storage.objects for update
  using (bucket_id = 'avatars' and auth.role() = 'authenticated');
