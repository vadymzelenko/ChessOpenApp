import { ChessGame } from '../chess/game';
import { START_FEN } from '../chess/position';
import { parsePgn } from './parse';

export interface ImportedText {
  startFen: string;
  /** Main line in SAN, legal from `startFen`. */
  moves: string[];
}

const FEN_RE = /^\s*([pnbrqkPNBRQK1-8]+\/){7}[pnbrqkPNBRQK1-8]+(\s+[wb](\s+\S+){0,4})?\s*$/;

/**
 * Read what the user pasted into the analysis board: a FEN, a PGN (headers,
 * comments and variations allowed — the main line is used) or a bare move
 * list such as «1.e4 e5 2.Nf3». Returns null when nothing legal is found.
 */
export function importGameText(text: string): ImportedText | null {
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (FEN_RE.test(trimmed)) {
    const parts = trimmed.split(/\s+/);
    const fen = [
      parts[0],
      parts[1] ?? 'w',
      parts[2] ?? '-',
      parts[3] ?? '-',
      parts[4] ?? '0',
      parts[5] ?? '1',
    ].join(' ');
    try {
      new ChessGame(fen);
      return { startFen: fen, moves: [] };
    } catch {
      return null;
    }
  }
  const game = parsePgn(trimmed)[0];
  if (!game) return null;
  const startFen = game.headers.FEN ?? START_FEN;
  let g: ChessGame;
  try {
    g = new ChessGame(startFen);
  } catch {
    return null;
  }
  const moves: string[] = [];
  let node = game.children[0];
  while (node) {
    const rec = g.play(node.san);
    if (!rec) break;
    moves.push(rec.san);
    node = node.children[0];
  }
  if (!moves.length && startFen === START_FEN) return null;
  return { startFen, moves };
}
