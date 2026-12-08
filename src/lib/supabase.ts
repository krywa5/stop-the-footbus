import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseUrl.trim().length > 0 &&
    supabaseAnonKey &&
    supabaseAnonKey.trim().length > 0,
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl!, supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      realtime: {
        params: {
          eventsPerSecond: 20,
        },
      },
    })
  : null;

const GUEST_TOKEN_STORAGE_KEY = 'footbus_device_guest_token';

/**
 * Persistent anonymous device token used to identify guest sessions across tabs/reloads
 * for room ownership and ban enforcement when playing without an account.
 */
export function getOrCreateGuestDeviceToken(): string {
  try {
    const existing = localStorage.getItem(GUEST_TOKEN_STORAGE_KEY);
    if (existing && existing.length >= 16) {
      return existing;
    }
    const generated = `gst_${crypto.randomUUID().replace(/-/g, '')}`;
    localStorage.setItem(GUEST_TOKEN_STORAGE_KEY, generated);
    document.cookie = `${GUEST_TOKEN_STORAGE_KEY}=${generated}; path=/; max-age=31536000; SameSite=Lax`;
    return generated;
  } catch {
    return `gst_fallback_${Math.random().toString(36).slice(2, 14)}`;
  }
}
