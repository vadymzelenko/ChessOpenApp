import './urlPolyfill';

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { kvStorage } from './kvStorage';

/**
 * Supabase (accounts + cross-device sync). Configured at build time with
 * EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY (the anon key is
 * public by design; access is limited by row-level security, see
 * supabase/migrations). Without them the app works offline-only as before.
 */
const URL_ = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '';

export const syncConfigured = URL_.length > 0 && KEY.length > 0;

let client: SupabaseClient | null = null;

/** The client, or null when sync is not configured or during static rendering. */
export function supabase(): SupabaseClient | null {
  if (!syncConfigured) return null;
  if (Platform.OS === 'web' && typeof window === 'undefined') return null;
  if (client) return client;
  client = createClient(URL_, KEY, {
    auth: {
      // Web: localStorage (default). Native: the app's SQLite key-value store.
      ...(Platform.OS === 'web' ? {} : { storage: kvStorage }),
      persistSession: true,
      autoRefreshToken: true,
      // Web: the magic link lands back on the site with the session in the URL.
      detectSessionInUrl: Platform.OS === 'web',
      flowType: 'implicit',
    },
  });
  if (Platform.OS !== 'web') {
    // Refresh tokens only while the app is in the foreground (Supabase RN guide).
    const c = client;
    AppState.addEventListener('change', (s) => {
      if (s === 'active') void c.auth.startAutoRefresh();
      else void c.auth.stopAutoRefresh();
    });
  }
  return client;
}
