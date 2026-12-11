import { ChessGame, type MoveRecord } from '../chess/game';
import { START_FEN, positionKey, type Color } from '../chess/position';
import type { Chapter, Idea, Line, MoveAnnotation, OpeningPack } from './schema';

/** One move of a line, with everything a training screen needs. */
export interface LineStep {
  /** 1-based ply in the line. */
  ply: number;
  move: MoveRecord;
  fenBefore: string;
  keyBefore: string;
  /** True when this is our (the course side's) move — the user has to find it. */
  ours: boolean;
  annotation?: MoveAnnotation;
}

export interface IndexedLine {
  line: Line;
  chapter: Chapter;
  steps: LineStep[];
}

/** Lookup structures over a validated pack (ТЗ module 16: «индекс по хешу позиции»). */
export interface PackIndex {
  pack: OpeningPack;
  side: Color;
  startFen: string;
  lines: Map<string, IndexedLine>;
  ideas: Map<string, Idea>;
  /** Our repertoire move per position key (first line wins). */
  ourMoves: Map<string, string>;
  /** Lines passing through each position key. */
  linesByPosition: Map<string, string[]>;
}

/** Shared steps by move prefix ("e4 c6 d4"), so lines with a common start are replayed once. */
export type StepCache = Map<string, Omit<LineStep, 'annotation'>>;

export function lineSteps(
  line: Line,
  side: Color,
  startFen: string,
  cache: StepCache = new Map(),
): LineStep[] {
  let g: ChessGame | null = null;
  let fen = startFen;
  let key = positionKey(startFen);
  let prefix = '';
  return line.moves.map((san, i) => {
    prefix = i === 0 ? san : `${prefix} ${san}`;
    let step = cache.get(prefix);
    if (!step) {
      g ??= new ChessGame(fen);
      const ours = g.turn === side;
      const played = g.play(san);
      if (!played) throw new Error(`Line ${line.id}: illegal move ${san} at ply ${i + 1}`);
      const move = played.ply === i + 1 ? played : { ...played, ply: i + 1 };
      step = { ply: i + 1, move, fenBefore: fen, keyBefore: key, ours };
      cache.set(prefix, step);
    } else {
      // The game (if any) is behind the cached prefix: restart from here on the next miss.
      g = null;
    }
    fen = step.move.fenAfter;
    key = step.move.keyAfter;
    const annotation = line.annotations?.[String(i + 1)];
    return annotation ? { ...step, annotation } : step;
  });
}

export function indexPack(pack: OpeningPack): PackIndex {
  const startFen = pack.meta.startFen ?? START_FEN;
  const side = pack.meta.side;
  const lines = new Map<string, IndexedLine>();
  const ourMoves = new Map<string, string>();
  const linesByPosition = new Map<string, string[]>();
  const cache: StepCache = new Map();
  for (const chapter of pack.course.chapters) {
    for (const line of chapter.lines) {
      const steps = lineSteps(line, side, startFen, cache);
      lines.set(line.id, { line, chapter, steps });
      for (const s of steps) {
        if (s.ours && !ourMoves.has(s.keyBefore)) ourMoves.set(s.keyBefore, s.move.san);
        const list = linesByPosition.get(s.keyBefore) ?? [];
        if (!list.includes(line.id)) list.push(line.id);
        linesByPosition.set(s.keyBefore, list);
      }
    }
  }
  return {
    pack,
    side,
    startFen,
    lines,
    ideas: new Map(pack.ideas.map((i) => [i.id, i])),
    ourMoves,
    linesByPosition,
  };
}

/** Training cards of a line: the positions where the user must find our move. */
export function lineCards(indexed: IndexedLine): LineStep[] {
  return indexed.steps.filter((s) => s.ours);
}
