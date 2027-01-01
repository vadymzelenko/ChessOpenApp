import type { Color } from '../chess';
import {
  classifyMove,
  combineAccuracies,
  moveAccuracy,
  type MoveGrade,
  type Score,
} from '../engine/score';
import type { UciInfo } from '../engine/uci';

/** Score of an engine line (side to move's view) turned to White's view. */
export function lineScore(info: Pick<UciInfo, 'cp' | 'mate'>, turn: Color): Score {
  const sign = turn === 'w' ? 1 : -1;
  if (info.mate !== undefined) return { mate: sign * info.mate };
  return { cp: sign * (info.cp ?? 0) };
}

/** One of the user's moves, judged by the coach. */
export interface CoachedMove {
  san: string;
  grade: MoveGrade;
  /** 0–100 (Lichess move accuracy). */
  accuracy: number;
  /** Engine's best move (SAN) when the user's move was not it. */
  bestSan?: string;
}

/**
 * Judge a move: `before` is the position's evaluation with best play, `after`
 * the evaluation once the move is made (both White's view).
 */
export function coachMove(
  before: Score,
  after: Score,
  mover: Color,
  isBest: boolean,
): { grade: MoveGrade; accuracy: number } {
  return {
    grade: classifyMove(before, after, mover, isBest),
    accuracy: isBest ? 100 : moveAccuracy(before, after, mover),
  };
}

export interface GameSummary {
  /** Mean move accuracy, rounded (0 when no moves were played). */
  accuracy: number;
  counts: Record<MoveGrade, number>;
}

/** Accuracy and grade counts of a coached game. */
export function summarizeGame(
  moves: readonly Pick<CoachedMove, 'grade' | 'accuracy'>[],
): GameSummary {
  const counts: Record<MoveGrade, number> = {
    best: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
  };
  for (const m of moves) counts[m.grade]++;
  // Lichess-style mean: one blunder weighs more than in a plain average.
  const accuracy = Math.round(combineAccuracies(moves.map((m) => m.accuracy)));
  return { accuracy, counts };
}

/** Engine lines for the opponent's reply: move + score for the side to move (cp). */
export interface ReplyCandidate {
  uci: string;
  cp: number;
}

/** Engine line → reply candidate (mates mapped to ±10000). */
export function toCandidate(info: Pick<UciInfo, 'cp' | 'mate' | 'pv'>): ReplyCandidate | null {
  const uci = info.pv[0];
  if (!uci) return null;
  const cp =
    info.mate !== undefined
      ? info.mate > 0
        ? 10000 - info.mate
        : -10000 - info.mate
      : (info.cp ?? 0);
  return { uci, cp };
}

/**
 * The coach's opponent plays human-like: usually the best move, sometimes a
 * slightly weaker one (at most `maxLoss` centipawns worse), never a blunder.
 */
export function pickReply(
  candidates: readonly ReplyCandidate[],
  rand: () => number,
  maxLoss = 60,
): string | null {
  if (!candidates.length) return null;
  const best = Math.max(...candidates.map((c) => c.cp));
  const ok = candidates.filter((c) => best - c.cp <= maxLoss);
  // Weight: the best move twice as likely as each acceptable alternative.
  const weights = ok.map((c) => (c.cp === best ? 2 : 1));
  let r = rand() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < ok.length; i++) {
    r -= weights[i]!;
    if (r < 0) return ok[i]!.uci;
  }
  return ok[ok.length - 1]!.uci;
}
