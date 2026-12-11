import { ChessGame } from '../chess/game';
import type { Square } from '../chess/position';

/** A «find the best move» task from a real game (Lichess puzzle database, CC0). */
export interface Tactic {
  id: string;
  /** Position before the opponent's last move. */
  fen: string;
  /** UCI moves: the opponent's move, then the solution (user, reply, user…). */
  moves: string[];
  rating: number;
  themes: string[];
}

/** Compact data file: `[id, fen, "uci uci …", rating, [theme indexes]]`. */
export interface TacticsFile {
  source: string;
  themes: string[];
  puzzles: [string, string, string, number, number[]][];
}

export function decodeTactics(file: TacticsFile): Tactic[] {
  return file.puzzles.map(([id, fen, moves, rating, th]) => ({
    id,
    fen,
    moves: moves.split(' '),
    rating,
    themes: th.map((i) => file.themes[i]).filter((t): t is string => t !== undefined),
  }));
}

/** Task filters shown as chips; `themes` empty = everything. */
export const TACTIC_FILTERS = [
  { id: 'all', themes: [] },
  { id: 'middlegame', themes: ['middlegame'] },
  { id: 'opening', themes: ['opening'] },
  { id: 'endgame', themes: ['endgame'] },
  { id: 'mate', themes: ['mate'] },
  { id: 'fork', themes: ['fork'] },
  { id: 'pin', themes: ['pin', 'skewer'] },
  { id: 'discovered', themes: ['discoveredAttack', 'discoveredCheck', 'doubleCheck'] },
  { id: 'sacrifice', themes: ['sacrifice', 'deflection', 'attraction'] },
  { id: 'attack', themes: ['kingsideAttack', 'exposedKing', 'queensideAttack'] },
  { id: 'defence', themes: ['defensiveMove'] },
  { id: 'quiet', themes: ['quietMove', 'zugzwang', 'intermezzo'] },
] as const;
export type TacticFilterId = (typeof TACTIC_FILTERS)[number]['id'];

export function matchesFilter(t: Pick<Tactic, 'themes'>, filter: TacticFilterId): boolean {
  const f = TACTIC_FILTERS.find((x) => x.id === filter);
  if (!f || f.themes.length === 0) return true;
  return t.themes.some((th) => (f.themes as readonly string[]).includes(th));
}

/**
 * Picks an unseen task close to the user's rating. The rating window widens
 * until something is found; among the closest few the choice is random.
 * Returns undefined only when every matching task has been seen.
 */
export function pickTactic(
  list: readonly Tactic[],
  rating: number,
  seen: ReadonlySet<string>,
  filter: TacticFilterId,
  rand: () => number,
): Tactic | undefined {
  const pool = list.filter((t) => !seen.has(t.id) && matchesFilter(t, filter));
  if (pool.length === 0) return undefined;
  for (const window of [75, 150, 300, 600]) {
    const near = pool.filter((t) => Math.abs(t.rating - rating) <= window);
    if (near.length >= 3 || (window === 600 && near.length > 0)) {
      return near[Math.floor(rand() * near.length)];
    }
  }
  const sorted = [...pool].sort(
    (a, b) => Math.abs(a.rating - rating) - Math.abs(b.rating - rating),
  );
  return sorted[Math.floor(rand() * Math.min(5, sorted.length))];
}

export interface UciMove {
  from: Square;
  to: Square;
  promotion?: 'q' | 'r' | 'b' | 'n';
}

export function parseUci(uci: string): UciMove {
  const p = uci[4];
  return {
    from: uci.slice(0, 2) as Square,
    to: uci.slice(2, 4) as Square,
    promotion: p === 'q' || p === 'r' || p === 'b' || p === 'n' ? p : undefined,
  };
}

export type TacticVerdict = 'correct' | 'solved' | 'wrong';

/**
 * Judges the user's move at solution step `ply` (index into `moves`, always odd:
 * the user's moves). Any move that mates is accepted, like on Lichess.
 */
export function judgeTacticMove(
  t: Pick<Tactic, 'moves'>,
  fenBefore: string,
  ply: number,
  played: string,
): TacticVerdict {
  const expected = t.moves[ply];
  const last = ply >= t.moves.length - 1;
  if (played === expected) return last ? 'solved' : 'correct';
  const g = new ChessGame(fenBefore);
  const rec = g.play(parseUci(played));
  if (rec && new ChessGame(rec.fenAfter).status === 'checkmate') return 'solved';
  return 'wrong';
}

/** Elo update; K shrinks as the user plays more (fast at first, stable later). */
export function tacticRatingAfter(
  rating: number,
  games: number,
  puzzleRating: number,
  solved: boolean,
): number {
  const k = games < 10 ? 48 : games < 40 ? 32 : 20;
  const expected = 1 / (1 + 10 ** ((puzzleRating - rating) / 400));
  const next = rating + k * ((solved ? 1 : 0) - expected);
  return Math.round(Math.min(3000, Math.max(400, next)));
}

export const START_TACTIC_RATING = 1000;
