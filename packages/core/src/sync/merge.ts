import type { Stars } from '../levels/levels';
import type { SrsCard } from '../srs/fsrs';

/**
 * Progress as it is synced between devices. Merging never loses a result:
 * every field keeps the best / latest value from either side, so two devices
 * that trained offline end up with the union of their work.
 */
export interface SyncProgress {
  cards: Record<string, SrsCard>;
  custom: Record<string, { id: string; moves: string[]; createdAt: number }[]>;
  puzzles: Record<string, { ok: boolean; at: number }>;
  medals: Record<string, { score: number; at: number }>;
  lines: Record<string, { studied?: number; cleanRun?: number; runs?: number; stars?: Stars }>;
  endgames: Record<string, { played: number; wins: number; best?: number }>;
  lessons: Record<string, Stars>;
  tactics: {
    rating: number;
    games: number;
    solved: number;
    streak: number;
    bestStreak: number;
    seen: string[];
  };
  xp: number;
  activeDays: string[];
}

const MAX_SEEN = 6000;
const MAX_DAYS = 400;

const isObj = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);
const num = (x: unknown, d = 0): number => (typeof x === 'number' && Number.isFinite(x) ? x : d);
const rec = <T>(x: unknown): Record<string, T> => (isObj(x) ? (x as Record<string, T>) : {});

/** Fills missing fields (old app versions, empty server rows). */
export function normalizeProgress(x: unknown, startRating: number): SyncProgress {
  const p = isObj(x) ? x : {};
  const t = isObj(p.tactics) ? p.tactics : {};
  return {
    cards: rec(p.cards),
    custom: rec(p.custom),
    puzzles: rec(p.puzzles),
    medals: rec(p.medals),
    lines: rec(p.lines),
    endgames: rec(p.endgames),
    lessons: rec(p.lessons),
    tactics: {
      rating: num(t.rating, startRating),
      games: num(t.games),
      solved: num(t.solved),
      streak: num(t.streak),
      bestStreak: num(t.bestStreak),
      seen: Array.isArray(t.seen) ? t.seen.filter((s): s is string => typeof s === 'string') : [],
    },
    xp: num(p.xp),
    activeDays: Array.isArray(p.activeDays)
      ? p.activeDays.filter((s): s is string => typeof s === 'string')
      : [],
  };
}

function mergeRecords<T>(
  a: Record<string, T>,
  b: Record<string, T>,
  pick: (x: T, y: T) => T,
): Record<string, T> {
  const out: Record<string, T> = { ...a };
  for (const [k, v] of Object.entries(b)) {
    const mine = out[k];
    out[k] = mine === undefined ? v : pick(mine, v);
  }
  return out;
}

const maxOpt = (x?: number, y?: number) =>
  x === undefined ? y : y === undefined ? x : Math.max(x, y);
const minOpt = (x?: number, y?: number) =>
  x === undefined ? y : y === undefined ? x : Math.min(x, y);

function unionOrdered(a: readonly string[], b: readonly string[], cap: number): string[] {
  const seen = new Set(a);
  const out = [...a];
  for (const s of b) {
    if (seen.has(s)) continue;
    seen.add(s);
    out.push(s);
  }
  return out.slice(-cap);
}

export function mergeProgress(a: SyncProgress, b: SyncProgress): SyncProgress {
  const ta = a.tactics;
  const tb = b.tactics;
  const lead = tb.games > ta.games ? tb : ta;
  return {
    cards: mergeRecords(a.cards, b.cards, (x, y) =>
      y.lastReview > x.lastReview || (y.lastReview === x.lastReview && y.reps > x.reps) ? y : x,
    ),
    custom: mergeRecords(a.custom, b.custom, (x, y) => {
      const ids = new Set(x.map((l) => l.id));
      return [...x, ...y.filter((l) => !ids.has(l.id))];
    }),
    puzzles: mergeRecords(a.puzzles, b.puzzles, (x, y) => (y.at > x.at ? y : x)),
    medals: mergeRecords(a.medals, b.medals, (x, y) => (y.score > x.score ? y : x)),
    lines: mergeRecords(a.lines, b.lines, (x, y) => {
      const out: SyncProgress['lines'][string] = {};
      const studied = maxOpt(x.studied, y.studied);
      const cleanRun = maxOpt(x.cleanRun, y.cleanRun);
      const runs = maxOpt(x.runs, y.runs);
      const stars = maxOpt(x.stars, y.stars) as Stars | undefined;
      if (studied !== undefined) out.studied = studied;
      if (cleanRun !== undefined) out.cleanRun = cleanRun;
      if (runs !== undefined) out.runs = runs;
      if (stars !== undefined) out.stars = stars;
      return out;
    }),
    endgames: mergeRecords(a.endgames, b.endgames, (x, y) => {
      const best = minOpt(x.best, y.best);
      return {
        played: Math.max(x.played, y.played),
        wins: Math.max(x.wins, y.wins),
        ...(best !== undefined ? { best } : {}),
      };
    }),
    lessons: mergeRecords(a.lessons, b.lessons, (x, y) => (y > x ? y : x)),
    tactics: {
      rating: lead.rating,
      games: lead.games,
      streak: lead.streak,
      solved: Math.max(ta.solved, tb.solved),
      bestStreak: Math.max(ta.bestStreak, tb.bestStreak),
      seen: unionOrdered(ta.seen, tb.seen, MAX_SEEN),
    },
    xp: Math.max(a.xp, b.xp),
    activeDays: [...new Set([...a.activeDays, ...b.activeDays])].sort().slice(-MAX_DAYS),
  };
}
