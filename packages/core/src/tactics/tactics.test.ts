import {
  decodeTactics,
  judgeTacticMove,
  matchesFilter,
  parseUci,
  pickTactic,
  tacticRatingAfter,
  type Tactic,
} from './tactics';

const file = {
  source: 'test',
  themes: ['middlegame', 'fork', 'mate'],
  puzzles: [['a1', '8/8/8/8/8/8/8/8 w - - 0 1', 'e2e4 e7e5', 1200, [0, 1]]] as [
    string,
    string,
    string,
    number,
    number[],
  ][],
};

describe('decodeTactics', () => {
  it('expands the compact rows', () => {
    const [t] = decodeTactics(file);
    expect(t).toEqual({
      id: 'a1',
      fen: '8/8/8/8/8/8/8/8 w - - 0 1',
      moves: ['e2e4', 'e7e5'],
      rating: 1200,
      themes: ['middlegame', 'fork'],
    });
  });
});

const mk = (id: string, rating: number, themes: string[] = ['middlegame']): Tactic => ({
  id,
  fen: '',
  moves: [],
  rating,
  themes,
});

describe('pickTactic', () => {
  const list = [mk('a', 800), mk('b', 1000), mk('c', 1010), mk('d', 990), mk('e', 2000, ['fork'])];
  it('picks near the rating and skips seen ones', () => {
    const t = pickTactic(list, 1000, new Set(['b']), 'all', () => 0);
    expect(['a', 'c', 'd']).toContain(t?.id);
  });
  it('widens the window and respects the filter', () => {
    expect(pickTactic(list, 1000, new Set(), 'fork', () => 0)?.id).toBe('e');
    expect(pickTactic(list, 1000, new Set(['e']), 'fork', () => 0)).toBeUndefined();
  });
  it('filters by themes', () => {
    expect(matchesFilter(mk('x', 1, ['skewer']), 'pin')).toBe(true);
    expect(matchesFilter(mk('x', 1, ['fork']), 'pin')).toBe(false);
    expect(matchesFilter(mk('x', 1, []), 'all')).toBe(true);
  });
});

describe('judgeTacticMove', () => {
  // Back-rank mate: White Ra1, Kg1; Black Kg8 with pawns f7 g7 h7. Opponent moved first.
  const fen = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1';
  it('accepts the solution and any mate', () => {
    expect(judgeTacticMove({ moves: ['x', 'a1a8'] }, fen, 1, 'a1a8')).toBe('solved');
    expect(judgeTacticMove({ moves: ['x', 'a1a7', 'y', 'z'] }, fen, 1, 'a1a8')).toBe('solved');
    expect(judgeTacticMove({ moves: ['x', 'a1a7', 'y', 'z'] }, fen, 1, 'a1a7')).toBe('correct');
    expect(judgeTacticMove({ moves: ['x', 'a1a8'] }, fen, 1, 'a1a2')).toBe('wrong');
  });
  it('parses uci', () => {
    expect(parseUci('e7e8q')).toEqual({ from: 'e7', to: 'e8', promotion: 'q' });
    expect(parseUci('e2e4').promotion).toBeUndefined();
  });
});

describe('tacticRatingAfter', () => {
  it('moves up on a win and down on a loss, more for surprises', () => {
    expect(tacticRatingAfter(1000, 0, 1000, true)).toBe(1024);
    expect(tacticRatingAfter(1000, 0, 1000, false)).toBe(976);
    expect(tacticRatingAfter(1000, 100, 1400, true)).toBeGreaterThan(1015);
    expect(tacticRatingAfter(1000, 100, 600, false)).toBeLessThan(985);
    expect(tacticRatingAfter(400, 0, 2000, false)).toBe(400);
  });
});
