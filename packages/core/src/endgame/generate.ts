import { ChessGame, type GameStatus } from '../chess/game';
import { FILES, RANKS, type Color, type PieceType, type Square } from '../chess/position';

/** Endgame drills: the user has the extra material and has to mate. */
export type EndgameKind = 'kq' | 'kr' | 'kbb' | 'kp' | 'kqkr' | 'kbn';

export interface EndgameSpec {
  kind: EndgameKind;
  /** Pieces of the stronger side besides its king. */
  strong: readonly PieceType[];
  /** Pieces of the weaker side besides its king. */
  weak: readonly PieceType[];
  /** 1 = beginner … 3 = hard. */
  level: 1 | 2 | 3;
  /** Some random placements are draws: the app checks them with the engine first. */
  needsEngineCheck: boolean;
}

/** In learning order. */
export const ENDGAMES: readonly EndgameSpec[] = [
  { kind: 'kq', strong: ['q'], weak: [], level: 1, needsEngineCheck: false },
  { kind: 'kr', strong: ['r'], weak: [], level: 1, needsEngineCheck: false },
  { kind: 'kp', strong: ['p'], weak: [], level: 2, needsEngineCheck: true },
  { kind: 'kbb', strong: ['b', 'b'], weak: [], level: 2, needsEngineCheck: false },
  { kind: 'kqkr', strong: ['q'], weak: ['r'], level: 3, needsEngineCheck: true },
  { kind: 'kbn', strong: ['b', 'n'], weak: [], level: 3, needsEngineCheck: false },
];

export function endgameSpec(kind: string): EndgameSpec | undefined {
  return ENDGAMES.find((e) => e.kind === kind);
}

const sq = (f: number, r: number) => `${FILES[f]}${RANKS[r]}` as Square;
const distance = (a: Square, b: Square) =>
  Math.max(Math.abs(a.charCodeAt(0) - b.charCodeAt(0)), Math.abs(Number(a[1]) - Number(b[1])));
const isLight = (s: Square) => (s.charCodeAt(0) - 97 + Number(s[1])) % 2 === 1;

function toFen(placed: Map<Square, string>, turn: Color): string {
  const rows: string[] = [];
  for (let r = 7; r >= 0; r--) {
    let row = '';
    let empty = 0;
    for (let f = 0; f < 8; f++) {
      const p = placed.get(sq(f, r));
      if (p) {
        if (empty) row += String(empty);
        empty = 0;
        row += p;
      } else empty++;
    }
    rows.push(row + (empty ? String(empty) : ''));
  }
  return `${rows.join('/')} ${turn} - - 0 1`;
}

/**
 * A random legal position of the given endgame with the stronger side to move:
 * kings not touching, nobody in check, the game not already over, pawns off the
 * first and last ranks (and not about to promote at once), two bishops on
 * different colours. `rand` returns numbers in [0, 1).
 */
export function generateEndgame(kind: EndgameKind, rand: () => number, strongSide: Color): string {
  const spec = endgameSpec(kind);
  if (!spec) throw new Error(`unknown endgame ${kind}`);
  const weakSide: Color = strongSide === 'w' ? 'b' : 'w';
  const pick = () => sq(Math.floor(rand() * 8), Math.floor(rand() * 8));
  for (let attempt = 0; attempt < 5000; attempt++) {
    const placed = new Map<Square, string>();
    const letter = (p: PieceType, c: Color) => (c === 'w' ? p.toUpperCase() : p);
    const sk = pick();
    const wk = pick();
    if (distance(sk, wk) < 2) continue;
    placed.set(sk, letter('k', strongSide));
    placed.set(wk, letter('k', weakSide));
    let ok = true;
    let bishopLight: boolean | null = null;
    const put = (p: PieceType, c: Color) => {
      for (let i = 0; i < 64; i++) {
        const s = pick();
        if (placed.has(s)) continue;
        if (p === 'p') {
          // Own ranks 2–6 (White) / 7–3 (Black): no promotion on the first move.
          const rank = Number(s[1]);
          const rel = c === 'w' ? rank : 9 - rank;
          if (rel < 2 || rel > 6) continue;
        }
        if (p === 'b' && c === strongSide && bishopLight !== null && isLight(s) === bishopLight) {
          continue;
        }
        if (p === 'b' && c === strongSide) bishopLight = isLight(s);
        placed.set(s, letter(p, c));
        return;
      }
      ok = false;
    };
    for (const p of spec.strong) put(p, strongSide);
    for (const p of spec.weak) put(p, weakSide);
    if (!ok) continue;
    const fen = toFen(placed, strongSide);
    let game: ChessGame;
    try {
      game = new ChessGame(fen);
    } catch {
      continue;
    }
    if (game.inCheck || game.status !== 'playing') continue;
    // The weaker king must not be in check either (that would be illegal).
    const flipped = new ChessGame(toFen(placed, weakSide));
    if (flipped.inCheck) continue;
    return fen;
  }
  throw new Error(`could not place ${kind}`);
}

export type EndgameOutcome = 'win' | 'draw' | 'loss';

/** Result of a finished drill from the stronger side's view; null while it goes on. */
export function endgameOutcome(
  status: GameStatus,
  turn: Color,
  strongSide: Color,
): EndgameOutcome | null {
  if (status === 'playing') return null;
  if (status === 'checkmate') return turn === strongSide ? 'loss' : 'win';
  return 'draw';
}
