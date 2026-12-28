import {
  bestStars,
  dayKey,
  newCard,
  review,
  starsForRun,
  type Rating,
  type SrsCard,
  START_TACTIC_RATING,
  tacticRatingAfter,
  type Stars,
} from '@chess-open/core';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { kvStorage } from '@/services/kvStorage';

/**
 * Learning progress (ТЗ §11 / module 17). Cards are keyed by pack + position
 * key — not by line numbers — so pack updates keep the progress (ТЗ §3).
 */
export const cardId = (packId: string, positionKey: string) => `${packId}|${positionKey}`;
export const lineKey = (packId: string, lineId: string) => `${packId}|${lineId}`;

export interface LineProgress {
  /** Epoch ms when the line was studied (walked through with comments). */
  studied?: number;
  /** Epoch ms of the last training run without mistakes. */
  cleanRun?: number;
  runs?: number;
  /** Best result of the level (training run): 1–3 stars. */
  stars?: Stars;
}

export interface Medal {
  score: number;
  at: number;
}

/** A line the user added to their own repertoire (ТЗ §4 «Личный репертуар»). */
export interface CustomLine {
  id: string;
  moves: string[];
  createdAt: number;
}

export interface TacticsStats {
  rating: number;
  /** Rated tasks played (drives the rating's K factor). */
  games: number;
  solved: number;
  streak: number;
  bestStreak: number;
  /** Ids of tasks already shown (not offered again). */
  seen: string[];
}

export const emptyTactics = (): TacticsStats => ({
  rating: START_TACTIC_RATING,
  games: 0,
  solved: 0,
  streak: 0,
  bestStreak: 0,
  seen: [],
});

export interface EndgameStats {
  played: number;
  wins: number;
  /** Fewest moves to mate. */
  best?: number;
}

interface ProgressState {
  cards: Record<string, SrsCard>;
  /** Personal lines by pack id. */
  custom: Record<string, CustomLine[]>;
  /** Puzzle results by `${packId}|${puzzleId}`. */
  puzzles: Record<string, { ok: boolean; at: number }>;
  /** Exam medals by `${packId}|${chapterId}` (best passing score). */
  medals: Record<string, Medal>;
  lines: Record<string, LineProgress>;
  /** Endgame drill results by kind. */
  endgames: Record<string, EndgameStats>;
  /** Best stars per endgame lesson id. */
  lessons: Record<string, Stars>;
  tactics: TacticsStats;
  /** Games played with the coach (middlegame to the end). */
  coach: CoachStats;
  xp: number;
  activeDays: string[];
  gradeCard: (packId: string, positionKey: string, rating: Rating, now?: number) => void;
  markStudied: (packId: string, lineId: string, now?: number) => void;
  /** Records a completed training run; returns the stars of this run. */
  finishRun: (
    packId: string,
    lineId: string,
    mistakes: number,
    hints: number,
    now?: number,
  ) => Stars;
  addXp: (amount: number, now?: number) => void;
  saveExam: (
    packId: string,
    chapterId: string,
    score: number,
    passed: boolean,
    now?: number,
  ) => void;
  addCustomLine: (packId: string, moves: string[], now?: number) => void;
  savePuzzle: (packId: string, puzzleId: string, ok: boolean, now?: number) => void;
  removeCustomLine: (packId: string, id: string) => void;
  /** Records a finished endgame drill (`moves`: the user's moves to mate). */
  recordEndgame: (kind: string, won: boolean, moves: number, now?: number) => void;
  /** Records a passed endgame lesson (keeps the best stars). */
  finishLesson: (id: string, stars: Stars, now?: number) => void;
  /** Records a finished task; returns the rating change (0 when not rated). */
  recordTactic: (
    id: string,
    solved: boolean,
    puzzleRating: number,
    rated: boolean,
    now?: number,
  ) => number;
  /** Records a finished coach game (accuracy 0–100). */
  recordCoachGame: (accuracy: number, now?: number) => void;
  reset: () => void;
}

export interface CoachStats {
  games: number;
  /** Accuracy of the last game, -1 before the first one. */
  last: number;
  best: number;
}
const emptyCoach = (): CoachStats => ({ games: 0, last: -1, best: 0 });

const touchDay = (days: string[], now: number) => {
  const d = dayKey(now);
  return days.includes(d) ? days : [...days.slice(-400), d];
};

export const useProgress = create<ProgressState>()(
  persist(
    (set) => ({
      cards: {},
      custom: {},
      puzzles: {},
      medals: {},
      lines: {},
      endgames: {},
      lessons: {},
      tactics: emptyTactics(),
      coach: emptyCoach(),
      xp: 0,
      activeDays: [],
      gradeCard: (packId, key, rating, now = Date.now()) =>
        set((s) => {
          const id = cardId(packId, key);
          const card = s.cards[id] ?? newCard(now);
          return {
            cards: { ...s.cards, [id]: review(card, rating, now) },
            activeDays: touchDay(s.activeDays, now),
          };
        }),
      markStudied: (packId, lineId, now = Date.now()) =>
        set((s) => {
          const k = lineKey(packId, lineId);
          return {
            lines: { ...s.lines, [k]: { ...s.lines[k], studied: now } },
            activeDays: touchDay(s.activeDays, now),
          };
        }),
      finishRun: (packId, lineId, mistakes, hints, now = Date.now()) => {
        const stars = starsForRun(mistakes, hints);
        set((s) => {
          const k = lineKey(packId, lineId);
          const prev = s.lines[k] ?? {};
          return {
            lines: {
              ...s.lines,
              [k]: {
                ...prev,
                runs: (prev.runs ?? 0) + 1,
                stars: bestStars(prev.stars, stars),
                ...(mistakes === 0 ? { cleanRun: now } : {}),
              },
            },
            activeDays: touchDay(s.activeDays, now),
          };
        });
        return stars;
      },
      addXp: (amount, now = Date.now()) =>
        set((s) => ({ xp: s.xp + amount, activeDays: touchDay(s.activeDays, now) })),
      saveExam: (packId, chapterId, score, passed, now = Date.now()) =>
        set((s) => {
          const k = lineKey(packId, chapterId);
          const prev = s.medals[k];
          const medals =
            passed && (!prev || score > prev.score)
              ? { ...s.medals, [k]: { score, at: now } }
              : s.medals;
          return { medals, activeDays: touchDay(s.activeDays, now) };
        }),
      addCustomLine: (packId, moves, now = Date.now()) =>
        set((s) => {
          const list = s.custom[packId] ?? [];
          if (list.some((l) => l.moves.join(' ') === moves.join(' '))) return {};
          return {
            custom: {
              ...s.custom,
              [packId]: [...list, { id: `my-${now.toString(36)}`, moves, createdAt: now }],
            },
          };
        }),
      savePuzzle: (packId, puzzleId, ok, now = Date.now()) =>
        set((s) => {
          const k = lineKey(packId, puzzleId);
          // A first failure stays recorded; a later success does not erase it.
          const prev = s.puzzles[k];
          return {
            puzzles: { ...s.puzzles, [k]: { ok: prev ? prev.ok && ok : ok, at: now } },
            activeDays: touchDay(s.activeDays, now),
          };
        }),
      removeCustomLine: (packId, id) =>
        set((s) => ({
          custom: { ...s.custom, [packId]: (s.custom[packId] ?? []).filter((l) => l.id !== id) },
        })),
      recordEndgame: (kind, won, moves, now = Date.now()) =>
        set((s) => {
          const prev = s.endgames[kind] ?? { played: 0, wins: 0 };
          const best = won && (prev.best === undefined || moves < prev.best) ? moves : prev.best;
          return {
            endgames: {
              ...s.endgames,
              [kind]: { played: prev.played + 1, wins: prev.wins + (won ? 1 : 0), best },
            },
            activeDays: touchDay(s.activeDays, now),
          };
        }),
      finishLesson: (id, stars, now = Date.now()) =>
        set((s) => ({
          lessons: { ...s.lessons, [id]: bestStars(s.lessons[id], stars) },
          activeDays: touchDay(s.activeDays, now),
        })),
      recordTactic: (id, solved, puzzleRating, rated, now = Date.now()) => {
        let delta = 0;
        set((s) => {
          const t = s.tactics;
          const rating = rated
            ? tacticRatingAfter(t.rating, t.games, puzzleRating, solved)
            : t.rating;
          delta = rating - t.rating;
          const streak = solved ? t.streak + 1 : 0;
          return {
            tactics: {
              rating,
              games: t.games + (rated ? 1 : 0),
              solved: t.solved + (solved ? 1 : 0),
              streak,
              bestStreak: Math.max(t.bestStreak, streak),
              seen: t.seen.includes(id) ? t.seen : [...t.seen.slice(-6000), id],
            },
            activeDays: touchDay(s.activeDays, now),
          };
        });
        return delta;
      },
      recordCoachGame: (accuracy, now = Date.now()) =>
        set((s) => ({
          coach: {
            games: s.coach.games + 1,
            last: accuracy,
            best: Math.max(s.coach.best, accuracy),
          },
          xp: s.xp + 10,
          activeDays: touchDay(s.activeDays, now),
        })),
      reset: () =>
        set({
          coach: emptyCoach(),
          cards: {},
          custom: {},
          puzzles: {},
          medals: {},
          lines: {},
          endgames: {},
          lessons: {},
          tactics: emptyTactics(),
          xp: 0,
          activeDays: [],
        }),
    }),
    {
      name: 'progress',
      version: 1,
      storage: createJSONStorage(() => kvStorage),
      partialize: ({
        cards,
        custom,
        puzzles,
        medals,
        lines,
        endgames,
        lessons,
        coach,
        xp,
        activeDays,
      }) => ({
        coach,
        cards,
        endgames,
        lessons,
        custom,
        puzzles,
        medals,
        lines,
        xp,
        activeDays,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<ProgressState>;
        return {
          ...current,
          ...p,
          medals: p.medals ?? {},
          custom: p.custom ?? {},
          puzzles: p.puzzles ?? {},
          endgames: p.endgames ?? {},
          lessons: p.lessons ?? {},
          tactics: { ...emptyTactics(), ...p.tactics },
          coach: { ...emptyCoach(), ...p.coach },
        };
      },
      skipHydration: Platform.OS === 'web',
    },
  ),
);

/** Cards of one pack, keyed by position key (for core session helpers). */
export function packCards(
  cards: Readonly<Record<string, SrsCard>>,
  packId: string,
): Record<string, SrsCard> {
  const prefix = `${packId}|`;
  const out: Record<string, SrsCard> = {};
  for (const [id, card] of Object.entries(cards))
    if (id.startsWith(prefix)) out[id.slice(prefix.length)] = card;
  return out;
}

const subscribeHydration = (cb: () => void) => useProgress.persist.onFinishHydration(cb);
/** True once stored progress has been loaded (async on web, immediate on native). */
export function useProgressHydrated(): boolean {
  return useSyncExternalStore(
    subscribeHydration,
    () => useProgress.persist.hasHydrated(),
    () => false,
  );
}

/** Stars of a level; runs from before stars existed count as 3 (clean) or 1. */
export function lineStars(lp: LineProgress | undefined): Stars {
  if (!lp) return 0;
  if (lp.stars) return lp.stars;
  return lp.cleanRun ? 3 : lp.runs ? 1 : 0;
}
