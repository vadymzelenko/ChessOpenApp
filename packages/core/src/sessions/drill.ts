import type { PackIndex } from '../pack/indexer';

/** A «find the continuation» task (ТЗ: режим «Позиции»). */
export interface DrillTask {
  lineId: string;
  /** Number of moves already played on the board (the position to solve). */
  startPly: number;
  /** How many of our moves the user has to find. */
  ourMoves: number;
}

/**
 * Pick a random position from the course where it is our move, with at least
 * one of our moves ahead; the user has to find up to `maxMoves` of them.
 * Positions right at the start (first two moves) are skipped — too easy.
 */
export function pickDrill(
  index: PackIndex,
  rand: () => number = Math.random,
  maxMoves = 3,
  avoid?: { lineId: string; startPly: number },
): DrillTask | null {
  const candidates: { lineId: string; ply: number; ahead: number }[] = [];
  for (const [lineId, il] of index.lines) {
    const ours = il.steps.filter((s) => s.ours);
    il.steps.forEach((s, i) => {
      if (!s.ours || i < 2) return;
      const ahead = ours.filter((o) => o.ply > i).length;
      if (ahead < 1) return;
      if (avoid && avoid.lineId === lineId && avoid.startPly === i) return;
      candidates.push({ lineId, ply: i, ahead });
    });
  }
  if (!candidates.length) return null;
  const c = candidates[Math.floor(rand() * candidates.length) % candidates.length]!;
  return { lineId: c.lineId, startPly: c.ply, ourMoves: Math.min(maxMoves, c.ahead) };
}
