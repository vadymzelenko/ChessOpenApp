import { START_FEN } from '../chess/position';
import { importGameText } from './importGame';

describe('importGameText', () => {
  it('reads a PGN main line, ignoring variations and comments', () => {
    const r = importGameText('[Event "x"]\n\n1. e4 {good} e5 (1... c5) 2. Nf3 Nc6 *');
    expect(r).toEqual({ startFen: START_FEN, moves: ['e4', 'e5', 'Nf3', 'Nc6'] });
  });

  it('reads a bare move list and stops at an illegal move', () => {
    expect(importGameText('1.d4 d5 2.Bf4 Bf4')?.moves).toEqual(['d4', 'd5', 'Bf4']);
  });

  it('reads a FEN', () => {
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2';
    expect(importGameText(fen)).toEqual({ startFen: fen, moves: [] });
    expect(importGameText('8/8/8/8/8/8/8/K6k w')?.startFen).toBe('8/8/8/8/8/8/8/K6k w - - 0 1');
  });

  it('rejects text without moves', () => {
    expect(importGameText('hello')).toBeNull();
    expect(importGameText('')).toBeNull();
  });
});
