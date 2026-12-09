import { describe, expect, it } from 'vitest';
import {
  isLocalhostHostname,
  normalizeSupabaseUrl,
  resolveSupabaseEnvironment,
} from '@/lib/supabase';

describe('Supabase Environment Separation — Localhost (DEV) vs Hosting (PROD)', () => {
  it('strips accidental /rest/v1/ suffix from Supabase Data API URLs', () => {
    expect(
      normalizeSupabaseUrl('https://qtztfrqkpbsdzqfxwldg.supabase.co/rest/v1/'),
    ).toBe('https://qtztfrqkpbsdzqfxwldg.supabase.co');
    expect(
      normalizeSupabaseUrl('https://zlsraajftrlyhribbtat.supabase.co/rest/v1'),
    ).toBe('https://zlsraajftrlyhribbtat.supabase.co');
  });

  it('recognizes localhost and loopback hostnames accurately', () => {
    expect(isLocalhostHostname('localhost')).toBe(true);
    expect(isLocalhostHostname('127.0.0.1')).toBe(true);
    expect(isLocalhostHostname('[::1]')).toBe(true);
    expect(isLocalhostHostname('app.localhost')).toBe(true);
    expect(isLocalhostHostname('stop-the-footbus.pages.dev')).toBe(false);
    expect(isLocalhostHostname('footbus.vercel.app')).toBe(false);
  });

  it('connects localhost exclusively to DEV database when both DEV and PROD keys exist', () => {
    const resolved = resolveSupabaseEnvironment({
      isViteDev: true,
      hostname: 'localhost',
      supabaseDevUrl: 'https://footbus-dev.supabase.co',
      supabaseDevAnonKey: 'dev-anon-key',
      supabaseProdUrl: 'https://footbus-prod.supabase.co',
      supabaseProdAnonKey: 'prod-anon-key',
    });

    expect(resolved.environment).toBe('development');
    expect(resolved.url).toBe('https://footbus-dev.supabase.co');
    expect(resolved.anonKey).toBe('dev-anon-key');
    expect(resolved.storageNamespace).toBe('footbus_dev');
    expect(resolved.isSameUrlWarning).toBe(false);
  });

  it('connects hosted production domain exclusively to PROD database and ignores DEV keys', () => {
    const resolved = resolveSupabaseEnvironment({
      isViteDev: false,
      hostname: 'stop-the-footbus.pages.dev',
      supabaseDevUrl: 'https://footbus-dev.supabase.co',
      supabaseDevAnonKey: 'dev-anon-key',
      supabaseProdUrl: 'https://footbus-prod.supabase.co',
      supabaseProdAnonKey: 'prod-anon-key',
    });

    expect(resolved.environment).toBe('production');
    expect(resolved.url).toBe('https://footbus-prod.supabase.co');
    expect(resolved.anonKey).toBe('prod-anon-key');
    expect(resolved.storageNamespace).toBe('footbus_prod');
  });

  it('prevents accidental writes to PROD database when running a production preview build on localhost', () => {
    const blockedPreview = resolveSupabaseEnvironment({
      isViteDev: false,
      hostname: 'localhost',
      supabaseProdUrl: 'https://footbus-prod.supabase.co',
      supabaseProdAnonKey: 'prod-anon-key',
    });

    expect(blockedPreview.environment).toBe('development');
    expect(blockedPreview.isConfigured).toBe(false);
    expect(blockedPreview.url).toBeNull();

    // Only connects to PROD on localhost if explicitly opted in
    const optedInPreview = resolveSupabaseEnvironment({
      isViteDev: false,
      hostname: 'localhost',
      supabaseProdUrl: 'https://footbus-prod.supabase.co',
      supabaseProdAnonKey: 'prod-anon-key',
      allowProdDbOnLocalhost: 'true',
    });

    expect(optedInPreview.environment).toBe('production');
    expect(optedInPreview.url).toBe('https://footbus-prod.supabase.co');
  });

  it('flags a warning if identical Supabase project URL is pasted into both DEV and PROD', () => {
    const resolved = resolveSupabaseEnvironment({
      isViteDev: true,
      hostname: 'localhost',
      supabaseDevUrl: 'https://same-project.supabase.co',
      supabaseDevAnonKey: 'key-1',
      supabaseProdUrl: 'https://same-project.supabase.co',
      supabaseProdAnonKey: 'key-1',
    });

    expect(resolved.isSameUrlWarning).toBe(true);
  });
});
