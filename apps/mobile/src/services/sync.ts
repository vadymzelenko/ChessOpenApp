import { mergeProgress, normalizeProgress, START_TACTIC_RATING } from '@chess-open/core';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';

import { useProgress } from '@/store/progress';
import { DEFAULT_SETTINGS, type Settings, useSettings } from '@/store/settings';

import { kvStorage } from './kvStorage';
import { supabase } from './supabase';

/**
 * Cross-device sync (Supabase). One row per user in `user_state` holds the
 * progress and the settings. Every sync pulls the row, merges it with the local
 * progress (best result of both sides wins, see core `mergeProgress`), stores
 * the result locally and pushes it back. Local changes trigger a debounced sync;
 * returning to the app pulls what other devices did.
 */

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'ok' | 'error';

interface AccountState {
  email: string | null;
  status: SyncStatus;
  lastSync: number | null;
  error: string | null;
}

export const useAccount = create<AccountState>(() => ({
  email: null,
  status: 'off',
  lastSync: null,
  error: null,
}));

const TABLE = 'user_state';
const PUSH_DELAY = 2500;
const FOREGROUND_MIN_GAP = 30_000;
/** Remote settings are applied once per user and device (on the first sign-in). */
const SETTINGS_APPLIED_KEY = 'sync-settings-applied';

let started = false;
let applying = false;
let running: Promise<void> | null = null;
let again = false;
let pushTimer: ReturnType<typeof setTimeout> | null = null;

const progressSnapshot = () => {
  const s = useProgress.getState();
  return normalizeProgress(
    {
      cards: s.cards,
      custom: s.custom,
      puzzles: s.puzzles,
      medals: s.medals,
      lines: s.lines,
      endgames: s.endgames,
      lessons: s.lessons,
      tactics: s.tactics,
      xp: s.xp,
      activeDays: s.activeDays,
    },
    START_TACTIC_RATING,
  );
};

const settingsSnapshot = (): Settings => {
  const s = useSettings.getState();
  const out = { ...DEFAULT_SETTINGS };
  for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    (out as Record<string, unknown>)[k] = s[k];
  }
  return out;
};

/** Only known keys with the right type are taken from the server. */
function cleanSettings(x: unknown): Partial<Settings> {
  if (typeof x !== 'object' || x === null) return {};
  const out: Partial<Settings> = {};
  for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    const v = (x as Record<string, unknown>)[k];
    if (typeof v === typeof DEFAULT_SETTINGS[k]) (out as Record<string, unknown>)[k] = v;
  }
  return out;
}

async function syncOnce(): Promise<void> {
  const c = supabase();
  if (!c) return;
  const { data: auth } = await c.auth.getSession();
  const user = auth.session?.user;
  if (!user) return;
  useAccount.setState({ status: 'syncing', error: null });
  try {
    const { data, error } = await c
      .from(TABLE)
      .select('progress, settings')
      .eq('user_id', user.id)
      .maybeSingle();
    if (error) throw error;
    const local = progressSnapshot();
    const merged = data
      ? mergeProgress(local, normalizeProgress(data.progress, START_TACTIC_RATING))
      : local;
    applying = true;
    try {
      useProgress.setState(merged);
      const appliedFor = kvStorage.getItem(SETTINGS_APPLIED_KEY);
      if (data && appliedFor !== user.id) {
        useSettings.setState(cleanSettings(data.settings));
      }
      kvStorage.setItem(SETTINGS_APPLIED_KEY, user.id);
    } finally {
      applying = false;
    }
    const { error: upErr } = await c.from(TABLE).upsert({
      user_id: user.id,
      progress: merged,
      settings: settingsSnapshot(),
      updated_at: new Date().toISOString(),
    });
    if (upErr) throw upErr;
    useAccount.setState({ status: 'ok', lastSync: Date.now() });
  } catch (e) {
    useAccount.setState({
      status: 'error',
      error: e instanceof Error ? e.message : String((e as { message?: string }).message ?? e),
    });
  }
}

/** Pull + merge + push. Concurrent calls are coalesced into one follow-up run. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      await syncOnce();
    } while (again);
  })().finally(() => {
    running = null;
  });
  return running;
}

function schedulePush() {
  if (applying || !useAccount.getState().email) return;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(() => void syncNow(), PUSH_DELAY);
}

/** Starts sync once per app run (after the stores have been rehydrated). */
export function startSync(): void {
  if (started) return;
  const c = supabase();
  if (!c) return;
  started = true;
  useAccount.setState({ status: 'idle' });

  const onUser = (email: string | null) => {
    const was = useAccount.getState().email;
    useAccount.setState({ email, ...(email ? {} : { status: 'idle', lastSync: null }) });
    if (email && email !== was) void syncNow();
  };
  void c.auth.getSession().then(({ data }) => onUser(data.session?.user.email ?? null));
  c.auth.onAuthStateChange((_event, session) => onUser(session?.user.email ?? null));

  useProgress.subscribe(schedulePush);
  useSettings.subscribe(schedulePush);

  let lastForeground = 0;
  const onForeground = () => {
    if (!useAccount.getState().email || Date.now() - lastForeground < FOREGROUND_MIN_GAP) return;
    lastForeground = Date.now();
    void syncNow();
  };
  if (Platform.OS === 'web') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') onForeground();
    });
  } else {
    AppState.addEventListener('change', (s) => {
      if (s === 'active') onForeground();
    });
  }
}

/** Step 1 of signing in: e-mail with a one-time code (and a magic link on the web). */
export async function sendLoginCode(email: string): Promise<string | null> {
  const c = supabase();
  if (!c) return 'not-configured';
  const redirect =
    Platform.OS === 'web' && typeof window !== 'undefined'
      ? window.location.origin + window.location.pathname
      : undefined;
  const { error } = await c.auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: true, ...(redirect ? { emailRedirectTo: redirect } : {}) },
  });
  return error ? error.message : null;
}

/** Step 2: the code from the e-mail. */
export async function verifyLoginCode(email: string, code: string): Promise<string | null> {
  const c = supabase();
  if (!c) return 'not-configured';
  const { error } = await c.auth.verifyOtp({
    email: email.trim(),
    token: code.trim(),
    type: 'email',
  });
  return error ? error.message : null;
}

export async function signOut(): Promise<void> {
  const c = supabase();
  if (!c) return;
  // Push the latest progress before leaving; local progress stays on the device.
  await syncNow();
  await c.auth.signOut();
  kvStorage.removeItem(SETTINGS_APPLIED_KEY);
}
