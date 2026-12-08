import type { Href } from 'expo-router';

export interface AnalysisStart {
  startFen: string;
  /** Moves played from `startFen`, in UCI. */
  moves: readonly string[];
  orientation: 'w' | 'b';
}

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Link that opens a position (with its move history) in the live analyzer. */
export function analysisHref({ startFen, moves, orientation }: AnalysisStart): Href {
  const q = new URLSearchParams();
  if (startFen !== START) q.set('fen', startFen);
  q.set('moves', moves.join(' '));
  q.set('side', orientation);
  return `/analyze?${q.toString()}` as Href;
}
