import { ChessGame } from '../chess/game';
import { seededRandom } from '../sessions/exam';
import { ENDGAMES, endgameOutcome, endgameSpec, generateEndgame } from './generate';

describe('generateEndgame', () => {
  it.each(ENDGAMES.map((e) => e.kind))('%s: legal, strong side to move, right material', (kind) => {
    const rand = seededRandom(7);
    for (let i = 0; i < 40; i++) {
      const side = i % 2 ? 'b' : 'w';
      const fen = generateEndgame(kind, rand, side);
      const g = new ChessGame(fen);
      expect(g.turn).toBe(side);
      expect(g.status).toBe('playing');
      expect(g.inCheck).toBe(false);
      const pieces = g.pieces();
      const spec = endgameSpec(kind)!;
      expect(
        pieces
          .filter((p) => p.color === side && p.type !== 'k')
          .map((p) => p.type)
          .sort(),
      ).toEqual([...spec.strong].sort());
      expect(
        pieces
          .filter((p) => p.color !== side && p.type !== 'k')
          .map((p) => p.type)
          .sort(),
      ).toEqual([...spec.weak].sort());
      const kings = pieces.filter((p) => p.type === 'k').map((p) => p.square);
      const d = Math.max(
        Math.abs(kings[0]!.charCodeAt(0) - kings[1]!.charCodeAt(0)),
        Math.abs(Number(kings[0]![1]) - Number(kings[1]![1])),
      );
      expect(d).toBeGreaterThanOrEqual(2);
      // The side not to move is not in check.
      const parts = fen.split(' ');
      parts[1] = side === 'w' ? 'b' : 'w';
      expect(new ChessGame(parts.join(' ')).inCheck).toBe(false);
    }
  });

  it('puts the two bishops on different colours', () => {
    const rand = seededRandom(3);
    for (let i = 0; i < 30; i++) {
      const bishops = new ChessGame(generateEndgame('kbb', rand, 'w'))
        .pieces()
        .filter((p) => p.type === 'b');
      const colour = (s: string) => (s.charCodeAt(0) - 97 + Number(s[1])) % 2;
      expect(colour(bishops[0]!.square)).not.toBe(colour(bishops[1]!.square));
    }
  });

  it('keeps pawns away from promotion squares', () => {
    const rand = seededRandom(11);
    for (let i = 0; i < 40; i++) {
      const side = i % 2 ? 'b' : 'w';
      const pawn = new ChessGame(generateEndgame('kp', rand, side))
        .pieces()
        .find((p) => p.type === 'p')!;
      const rank = Number(pawn.square[1]);
      const rel = side === 'w' ? rank : 9 - rank;
      expect(rel).toBeGreaterThanOrEqual(2);
      expect(rel).toBeLessThanOrEqual(6);
    }
  });

  it('is deterministic for a seed and rejects unknown kinds', () => {
    expect(generateEndgame('kr', seededRandom(5), 'w')).toBe(
      generateEndgame('kr', seededRandom(5), 'w'),
    );
    expect(() => generateEndgame('xx' as 'kr', seededRandom(1), 'w')).toThrow();
  });
});

describe('endgameOutcome', () => {
  it('maps game status to the drill result', () => {
    expect(endgameOutcome('playing', 'w', 'w')).toBeNull();
    expect(endgameOutcome('checkmate', 'b', 'w')).toBe('win');
    expect(endgameOutcome('checkmate', 'w', 'w')).toBe('loss');
    expect(endgameOutcome('stalemate', 'b', 'w')).toBe('draw');
    expect(endgameOutcome('insufficient-material', 'b', 'w')).toBe('draw');
    expect(endgameOutcome('fifty-moves', 'w', 'b')).toBe('draw');
  });
});
