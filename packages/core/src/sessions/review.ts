import type { PackIndex } from '../pack/indexer';
import type { SrsCard } from '../srs/fsrs';

/** One review task: replay `lineId` from the start and find our move at `stepIndex`. */
export interface ReviewItem {
  key: string;
  lineId: string;
  /** 0-based index of the step (our move) to answer. */
  stepIndex: number;
  due: number;
}

/**
 * Daily review queue (ТЗ §6 «Повторение (SRS)», module 21): due cards of a
 * pack, most overdue first. Each card is replayed along the shortest line
 * that reaches it, so the user sees how the position arises.
 * `cards` is keyed by position key (already filtered to this pack).
 */
export function reviewQueue(
  index: PackIndex,
  cards: Readonly<Record<string, SrsCard>>,
  now: number,
  limit = 20,
): ReviewItem[] {
  const items: ReviewItem[] = [];
  for (const [key, card] of Object.entries(cards)) {
    if (card.state === 'new' || card.due > now) continue;
    const best = shortestPath(index, key);
    if (best) items.push({ key, ...best, due: card.due });
  }
  return items.sort((a, b) => a.due - b.due || a.stepIndex - b.stepIndex).slice(0, limit);
}

/** The line that reaches the position soonest, and our step there. */
function shortestPath(index: PackIndex, key: string): { lineId: string; stepIndex: number } | null {
  let best: { lineId: string; stepIndex: number } | null = null;
  for (const lineId of index.linesByPosition.get(key) ?? []) {
    const steps = index.lines.get(lineId)?.steps ?? [];
    const stepIndex = steps.findIndex((s) => s.ours && s.keyBefore === key);
    if (stepIndex >= 0 && (!best || stepIndex < best.stepIndex)) best = { lineId, stepIndex };
  }
  return best;
}

/** FSRS difficulty after a first «Hard» answer: cards at or above it are weak. */
export const WEAK_THRESHOLD = 6.4;

/**
 * How badly a position is known (higher = weaker). FSRS difficulty rises with
 * every miss and falls with clean answers; a card being relearned, or missed
 * recently while its memory is still short, counts extra. 0 for unseen cards.
 */
export function weakness(card: SrsCard): number {
  if (card.state === 'new' || card.reps === 0) return 0;
  let w = card.difficulty;
  if (card.state === 'relearning' || card.state === 'learning') w += 1;
  if (card.lapses > 0 && card.stability < 10) w += 1;
  return w;
}

/**
 * «Слабые места»: the positions the user gets wrong most, weakest first,
 * whether they are due or not. Answering them well lowers their weakness, so
 * the queue empties as the user improves.
 */
export function weakQueue(
  index: PackIndex,
  cards: Readonly<Record<string, SrsCard>>,
  limit = 15,
): ReviewItem[] {
  const items: (ReviewItem & { w: number })[] = [];
  for (const [key, card] of Object.entries(cards)) {
    const w = weakness(card);
    if (w < WEAK_THRESHOLD) continue;
    const best = shortestPath(index, key);
    if (best) items.push({ key, ...best, due: card.due, w });
  }
  return items
    .sort((a, b) => b.w - a.w || a.stepIndex - b.stepIndex)
    .slice(0, limit)
    .map(({ w: _w, ...item }) => item);
}

/** Number of weak positions (for badges). */
export function weakCount(cards: Readonly<Record<string, SrsCard>>): number {
  return Object.values(cards).filter((c) => weakness(c) >= WEAK_THRESHOLD).length;
}

/** Number of due cards (for badges), regardless of the queue limit. */
export function dueCount(cards: Readonly<Record<string, SrsCard>>, now: number): number {
  return Object.values(cards).filter((c) => c.state !== 'new' && c.due <= now).length;
}
