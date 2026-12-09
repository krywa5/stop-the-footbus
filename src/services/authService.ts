import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { blobToDataUrl, compressImageToWebp, PRESET_AVATARS } from '@/lib/utils';
import type { UserProfile } from '@/types/game';

const LOCAL_USERS_KEY = 'footbus_local_users_v1';
const LOCAL_SESSION_KEY = 'footbus_local_session_uid_v1';

interface LocalStoredUser {
  profile: UserProfile;
  email: string;
  passwordHash: string;
}

function readLocalUsers(): Record<string, LocalStoredUser> {
  try {
    const raw = localStorage.getItem(LOCAL_USERS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, LocalStoredUser>) : {};
  } catch {
    return {};
  }
}

function writeLocalUsers(users: Record<string, LocalStoredUser>): void {
  localStorage.setItem(LOCAL_USERS_KEY, JSON.stringify(users));
}

function mapDbProfileToUserProfile(row: {
  id: string;
  first_name: string;
  nick: string | null;
  avatar_url: string | null;
  rank_points: number;
  games_played: number;
  games_won: number;
  highest_score: number;
  created_at: string;
}, email?: string): UserProfile {
  return {
    id: row.id,
    email,
    firstName: row.first_name || 'Gracz',
    nick: row.nick,
    avatarUrl: row.avatar_url,
    rankPoints: row.rank_points ?? 0,
    gamesPlayed: row.games_played ?? 0,
    gamesWon: row.games_won ?? 0,
    highestScore: row.highest_score ?? 0,
    createdAt: row.created_at,
  };
}

export async function getCurrentProfile(): Promise<UserProfile | null> {
  if (isSupabaseConfigured && supabase) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (!session?.user) return null;

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', session.user.id)
      .maybeSingle();

    if (error || !data) {
      // Auto-create fallback profile row if trigger hasn't fired yet
      const meta = session.user.user_metadata ?? {};
      const fallbackFirstName =
        meta.first_name ||
        (typeof meta.full_name === 'string' ? meta.full_name.split(' ')[0] : '') ||
        session.user.email?.split('@')[0] ||
        'Gracz';

      const insertPayload = {
        id: session.user.id,
        first_name: fallbackFirstName,
        nick: meta.nick ?? null,
        avatar_url: meta.avatar_url ?? meta.picture ?? null,
      };
      const { data: created } = await supabase
        .from('profiles')
        .upsert(insertPayload)
        .select('*')
        .single();

      return created
        ? mapDbProfileToUserProfile(created, session.user.email)
        : null;
    }

    return mapDbProfileToUserProfile(data, session.user.email);
  }

  // Local fallback mode
  const uid = localStorage.getItem(LOCAL_SESSION_KEY);
  if (!uid) return null;
  const users = readLocalUsers();
  return users[uid]?.profile ?? null;
}

export interface RegisterWithEmailResult {
  profile: UserProfile;
  requiresEmailConfirmation: boolean;
}

export async function registerWithEmail(params: {
  email: string;
  password: string;
  firstName: string;
  nick?: string;
}): Promise<RegisterWithEmailResult> {
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanFirstName = params.firstName.trim();
  const cleanNick = params.nick?.trim() ? params.nick.trim() : null;

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password: params.password,
      options: {
        emailRedirectTo:
          typeof window !== 'undefined' ? window.location.origin : undefined,
        data: {
          first_name: cleanFirstName,
          nick: cleanNick,
        },
      },
    });
    if (error) throw new Error(error.message);
    if (!data.user) throw new Error('Nie udało się utworzyć konta.');

    const requiresEmailConfirmation = !data.session;
    const profile = !requiresEmailConfirmation
      ? await getCurrentProfile()
      : null;

    return {
      requiresEmailConfirmation,
      profile: profile ?? {
        id: data.user.id,
        email: cleanEmail,
        firstName: cleanFirstName,
        nick: cleanNick,
        avatarUrl: null,
        rankPoints: 0,
        gamesPlayed: 0,
        gamesWon: 0,
        highestScore: 0,
        createdAt: new Date().toISOString(),
      },
    };
  }

  // Local fallback mode
  const users = readLocalUsers();
  const existing = Object.values(users).find((u) => u.email === cleanEmail);
  if (existing) {
    throw new Error('Konto z tym adresem e-mail już istnieje.');
  }

  const id = `usr_${crypto.randomUUID()}`;
  const profile: UserProfile = {
    id,
    email: cleanEmail,
    firstName: cleanFirstName,
    nick: cleanNick,
    avatarUrl: PRESET_AVATARS[0].svgDataUrl,
    rankPoints: 0,
    gamesPlayed: 0,
    gamesWon: 0,
    highestScore: 0,
    createdAt: new Date().toISOString(),
  };

  users[id] = {
    profile,
    email: cleanEmail,
    passwordHash: btoa(encodeURIComponent(params.password)),
  };
  writeLocalUsers(users);
  localStorage.setItem(LOCAL_SESSION_KEY, id);
  window.dispatchEvent(new Event('footbus-auth-changed'));
  return { profile, requiresEmailConfirmation: false };
}

export async function signInWithEmail(params: {
  email: string;
  password: string;
}): Promise<UserProfile> {
  const cleanEmail = params.email.trim().toLowerCase();

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password: params.password,
    });
    if (error) throw new Error(error.message);
    const profile = await getCurrentProfile();
    if (!profile) throw new Error('Nie znaleziono profilu użytkownika.');
    return profile;
  }

  const users = readLocalUsers();
  const found = Object.values(users).find((u) => u.email === cleanEmail);
  if (!found || found.passwordHash !== btoa(encodeURIComponent(params.password))) {
    throw new Error('Nieprawidłowy e-mail lub hasło.');
  }

  localStorage.setItem(LOCAL_SESSION_KEY, found.profile.id);
  window.dispatchEvent(new Event('footbus-auth-changed'));
  return found.profile;
}

export async function signInWithGoogle(): Promise<UserProfile | null> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: window.location.origin,
      },
    });
    if (error) throw new Error(error.message);
    return null; // OAuth redirects browser
  }

  // Local fallback Google simulation so user can test Google login flow without .env keys
  const users = readLocalUsers();
  const googleEmail = 'google.player@footbus.local';
  const existing = Object.values(users).find((u) => u.email === googleEmail);
  if (existing) {
    localStorage.setItem(LOCAL_SESSION_KEY, existing.profile.id);
    window.dispatchEvent(new Event('footbus-auth-changed'));
    return existing.profile;
  }

  const id = `usr_google_${crypto.randomUUID()}`;
  const profile: UserProfile = {
    id,
    email: googleEmail,
    firstName: 'Kamil',
    nick: null,
    avatarUrl: PRESET_AVATARS[1].svgDataUrl,
    rankPoints: 6, // Starts with Iron star in local demo or 0? Let's keep 0 so scoring progression is clean & honest!
    gamesPlayed: 0,
    gamesWon: 0,
    highestScore: 0,
    createdAt: new Date().toISOString(),
  };
  profile.rankPoints = 0;

  users[id] = {
    profile,
    email: googleEmail,
    passwordHash: 'google_oauth',
  };
  writeLocalUsers(users);
  localStorage.setItem(LOCAL_SESSION_KEY, id);
  window.dispatchEvent(new Event('footbus-auth-changed'));
  return profile;
}

export async function signOutUser(): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    await supabase.auth.signOut();
    return;
  }
  localStorage.removeItem(LOCAL_SESSION_KEY);
  window.dispatchEvent(new Event('footbus-auth-changed'));
}

export async function updateUserProfile(
  userId: string,
  updates: {
    firstName: string;
    nick: string | null;
    avatarUrl?: string | null;
  },
): Promise<UserProfile> {
  const cleanFirstName = updates.firstName.trim() || 'Gracz';
  const cleanNick = updates.nick?.trim() ? updates.nick.trim() : null;

  if (isSupabaseConfigured && supabase) {
    const payload: Record<string, unknown> = {
      first_name: cleanFirstName,
      nick: cleanNick,
      updated_at: new Date().toISOString(),
    };
    if (updates.avatarUrl !== undefined) {
      payload.avatar_url = updates.avatarUrl;
    }

    const { data, error } = await supabase
      .from('profiles')
      .update(payload)
      .eq('id', userId)
      .select('*')
      .single();

    if (error) throw new Error(error.message);
    return mapDbProfileToUserProfile(data);
  }

  const users = readLocalUsers();
  const target = users[userId];
  if (!target) throw new Error('Nie znaleziono profilu.');

  target.profile = {
    ...target.profile,
    firstName: cleanFirstName,
    nick: cleanNick,
    avatarUrl:
      updates.avatarUrl !== undefined ? updates.avatarUrl : target.profile.avatarUrl,
  };
  writeLocalUsers(users);
  window.dispatchEvent(new Event('footbus-auth-changed'));
  return target.profile;
}

export async function uploadCompressedAvatar(
  userId: string,
  file: File,
): Promise<string> {
  const compressedBlob = await compressImageToWebp(file, 192);

  if (isSupabaseConfigured && supabase) {
    const filePath = `${userId}/avatar_${Date.now()}.webp`;
    const { error } = await supabase.storage
      .from('avatars')
      .upload(filePath, compressedBlob, {
        contentType: 'image/webp',
        upsert: true,
      });

    if (error) throw new Error(error.message);
    const { data } = supabase.storage.from('avatars').getPublicUrl(filePath);
    return data.publicUrl;
  }

  return blobToDataUrl(compressedBlob);
}

export function subscribeToAuthChanges(callback: () => void): () => void {
  if (isSupabaseConfigured && supabase) {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      callback();
    });
    return () => subscription.unsubscribe();
  }

  const handler = () => callback();
  window.addEventListener('footbus-auth-changed', handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener('footbus-auth-changed', handler);
    window.removeEventListener('storage', handler);
  };
}
