import {
  ChessGame,
  isEquivalentMove,
  judgeMove,
  type LineStep,
  type PackIndex,
  type Square,
} from '@chess-open/core';

import { useSettings } from '@/store/settings';

/** A strong move the user played instead of the course move. */
export interface AltMove {
  mine: string;
  course: string;
}

/**
 * When the user's move is as strong as the course move (pre-computed engine
 * scores), it is not a mistake: the course move is shown instead. Returns
 * null for weaker moves or when the scores are unknown, and always in the
 * strict mode (the default): there only the course move is accepted.
 */
export function equivalentAlternative(
  index: PackIndex,
  step: LineStep,
  m: { from: Square; to: Square; promotion?: 'q' | 'r' | 'b' | 'n' },
): AltMove | null {
  if (useSettings.getState().strictMoves) return null;
  const rec = new ChessGame(step.fenBefore).play({
    from: m.from,
    to: m.to,
    promotion: m.promotion,
  });
  if (!rec || rec.uci === step.move.uci) return null;
  const verdict = judgeMove({
    fenBefore: step.fenBefore,
    uci: rec.uci,
    courseUci: step.move.uci,
    scores: index.pack.moveEvals[step.keyBefore],
  });
  return isEquivalentMove(verdict, index.side) ? { mine: rec.san, course: step.move.san } : null;
}
