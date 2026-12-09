import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type DatabaseEnvironmentName = 'development' | 'production';

export interface SupabaseEnvInput {
  isViteDev?: boolean;
  hostname?: string;
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  supabaseDevUrl?: string;
  supabaseDevAnonKey?: string;
  supabaseProdUrl?: string;
  supabaseProdAnonKey?: string;
  allowProdDbOnLocalhost?: string;
}

export interface ResolvedSupabaseConfig {
  environment: DatabaseEnvironmentName;
  isLocalhost: boolean;
  url: string | null;
  anonKey: string | null;
  isConfigured: boolean;
  isSameUrlWarning: boolean;
  storageNamespace: string;
}

export function isLocalhostHostname(hostname: string | undefined): boolean {
  if (!hostname) return false;
  const h = hostname.trim().toLowerCase();
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '[::1]' ||
    h === '::1' ||
    h.endsWith('.localhost') ||
    h.endsWith('.local')
  );
}

function cleanEnvValue(val: string | undefined): string | null {
  const trimmed = val?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : null;
}

/**
 * Normalizes a Supabase Project URL by stripping accidental subpaths like `/rest/v1/` or `/auth/v1/`
 * copied from the Supabase Data API settings page, preventing `/rest/v1/rest/v1/...` 404 errors.
 */
export function normalizeSupabaseUrl(val: string | undefined): string | null {
  const cleaned = cleanEnvValue(val);
  if (!cleaned) return null;
  try {
    const parsed = new URL(cleaned);
    return parsed.origin;
  } catch {
    return cleaned.replace(/\/(rest|auth|storage|realtime)\/v1\/?$/i, '').replace(/\/+$/, '');
  }
}

/**
 * Resolves completely separate Supabase database credentials for:
 * - `localhost` / development (`.env.development` / `VITE_SUPABASE_DEV_*`)
 * - hosted production (`.env.production` / hosting dashboard `VITE_SUPABASE_PROD_*` or `VITE_SUPABASE_*`)
 */
export function resolveSupabaseEnvironment(
  input: SupabaseEnvInput,
): ResolvedSupabaseConfig {
  const localHost = isLocalhostHostname(input.hostname);
  const isDevEnvironment = Boolean(input.isViteDev) || localHost;

  const devUrl = normalizeSupabaseUrl(input.supabaseDevUrl);
  const devKey = cleanEnvValue(input.supabaseDevAnonKey);
  const prodUrl = normalizeSupabaseUrl(input.supabaseProdUrl);
  const prodKey = cleanEnvValue(input.supabaseProdAnonKey);
  const genericUrl = normalizeSupabaseUrl(input.supabaseUrl);
  const genericKey = cleanEnvValue(input.supabaseAnonKey);

  const isSameUrlWarning = Boolean(
    devUrl && prodUrl && devUrl.toLowerCase() === prodUrl.toLowerCase(),
  );

  if (isDevEnvironment) {
    // 1. Prefer explicit DEV variables
    if (devUrl && devKey) {
      return {
        environment: 'development',
        isLocalhost: localHost,
        url: devUrl,
        anonKey: devKey,
        isConfigured: true,
        isSameUrlWarning,
        storageNamespace: 'footbus_dev',
      };
    }

    // 2. In `npm run dev` (which loads `.env.development` / `.env.development.local`), accept generic VITE_SUPABASE_URL
    if (input.isViteDev && genericUrl && genericKey) {
      return {
        environment: 'development',
        isLocalhost: localHost,
        url: genericUrl,
        anonKey: genericKey,
        isConfigured: true,
        isSameUrlWarning,
        storageNamespace: 'footbus_dev',
      };
    }

    // 3. Guard against `npm run preview` on localhost accidentally writing into PROD DB unless explicitly opted in
    const allowProdOnLocal =
      cleanEnvValue(input.allowProdDbOnLocalhost)?.toLowerCase() === 'true';
    if (allowProdOnLocal) {
      const fallbackUrl = prodUrl ?? genericUrl;
      const fallbackKey = prodKey ?? genericKey;
      if (fallbackUrl && fallbackKey) {
        return {
          environment: 'production',
          isLocalhost: localHost,
          url: fallbackUrl,
          anonKey: fallbackKey,
          isConfigured: true,
          isSameUrlWarning,
          storageNamespace: 'footbus_prod',
        };
      }
    }

    return {
      environment: 'development',
      isLocalhost: localHost,
      url: null,
      anonKey: null,
      isConfigured: false,
      isSameUrlWarning,
      storageNamespace: 'footbus_dev',
    };
  }

  // Hosted production domain (e.g. Cloudflare Pages, Vercel, custom domain)
  const resolvedProdUrl = prodUrl ?? genericUrl;
  const resolvedProdKey = prodKey ?? genericKey;
  const prodConfigured = Boolean(resolvedProdUrl && resolvedProdKey);

  return {
    environment: 'production',
    isLocalhost: false,
    url: prodConfigured ? resolvedProdUrl : null,
    anonKey: prodConfigured ? resolvedProdKey : null,
    isConfigured: prodConfigured,
    isSameUrlWarning,
    storageNamespace: 'footbus_prod',
  };
}

const currentHostname =
  typeof window !== 'undefined' ? window.location.hostname : 'localhost';

const isVitestRuntime = import.meta.env.MODE === 'test';

export const databaseEnv: ResolvedSupabaseConfig = isVitestRuntime
  ? {
      environment: 'development',
      isLocalhost: true,
      url: null,
      anonKey: null,
      isConfigured: false,
      isSameUrlWarning: false,
      storageNamespace: 'footbus_test',
    }
  : resolveSupabaseEnvironment({
      isViteDev: import.meta.env.DEV,
      hostname: currentHostname,
      supabaseUrl: import.meta.env.VITE_SUPABASE_URL as string | undefined,
      supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY as
        | string
        | undefined,
      supabaseDevUrl: import.meta.env.VITE_SUPABASE_DEV_URL as
        | string
        | undefined,
      supabaseDevAnonKey: import.meta.env.VITE_SUPABASE_DEV_ANON_KEY as
        | string
        | undefined,
      supabaseProdUrl: import.meta.env.VITE_SUPABASE_PROD_URL as
        | string
        | undefined,
      supabaseProdAnonKey: import.meta.env.VITE_SUPABASE_PROD_ANON_KEY as
        | string
        | undefined,
      allowProdDbOnLocalhost: import.meta.env
        .VITE_ALLOW_PROD_DB_ON_LOCALHOST as string | undefined,
    });

if (databaseEnv.isSameUrlWarning && typeof console !== 'undefined') {
  console.warn(
    '[Stop the Footbus] Uwaga: VITE_SUPABASE_DEV_URL oraz VITE_SUPABASE_PROD_URL wskazują na tę samą bazę danych!',
  );
}

export const isSupabaseConfigured = databaseEnv.isConfigured;

export const supabase: SupabaseClient | null =
  databaseEnv.isConfigured && databaseEnv.url && databaseEnv.anonKey
    ? createClient(databaseEnv.url, databaseEnv.anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          storageKey: `${databaseEnv.storageNamespace}_auth_token`,
        },
        realtime: {
          params: {
            eventsPerSecond: 20,
          },
        },
      })
    : null;

const GUEST_TOKEN_STORAGE_KEY = `${databaseEnv.storageNamespace}_device_guest_token`;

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
