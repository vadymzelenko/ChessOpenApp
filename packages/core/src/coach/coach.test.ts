import { coachMove, lineScore, pickReply, summarizeGame, toCandidate } from './coach';

describe('lineScore', () => {
  it('turns the side to move view into White view', () => {
    expect(lineScore({ cp: 50 }, 'w')).toEqual({ cp: 50 });
    expect(lineScore({ cp: 50 }, 'b')).toEqual({ cp: -50 });
    expect(lineScore({ mate: 3 }, 'b')).toEqual({ mate: -3 });
  });
});

describe('coachMove', () => {
  it('rates the best move 100', () => {
    expect(coachMove({ cp: 30 }, { cp: 30 }, 'w', true)).toEqual({ grade: 'best', accuracy: 100 });
  });
  it('grades a big drop as a blunder with low accuracy', () => {
    const r = coachMove({ cp: 0 }, { cp: -500 }, 'w', false);
    expect(r.grade).toBe('blunder');
    expect(r.accuracy).toBeLessThan(30);
  });
  it('judges from the mover side', () => {
    expect(coachMove({ cp: 0 }, { cp: 500 }, 'b', false).grade).toBe('blunder');
    expect(coachMove({ cp: 0 }, { cp: 10 }, 'b', false).grade).toBe('good');
  });
});

describe('summarizeGame', () => {
  it('combines accuracy (Lichess-style) and counts grades', () => {
    const s = summarizeGame([
      { grade: 'best', accuracy: 100 },
      { grade: 'mistake', accuracy: 50 },
    ]);
    // Lichess-style: (mean 75 + harmonic 66.7) / 2 — below the plain average.
    expect(s.accuracy).toBe(71);
    expect(s.counts.best).toBe(1);
    expect(s.counts.mistake).toBe(1);
    expect(summarizeGame([]).accuracy).toBe(0);
  });
});

describe('toCandidate', () => {
  it('maps engine lines', () => {
    expect(toCandidate({ cp: 20, pv: ['e2e4', 'e7e5'] })).toEqual({ uci: 'e2e4', cp: 20 });
    expect(toCandidate({ mate: 2, pv: ['d1h5'] })?.cp).toBe(9998);
    expect(toCandidate({ mate: -2, pv: ['a2a3'] })?.cp).toBe(-9998);
    expect(toCandidate({ cp: 0, pv: [] })).toBeNull();
  });
});

describe('pickReply', () => {
  const lines = [
    { uci: 'a', cp: 50 },
    { uci: 'b', cp: 20 },
    { uci: 'c', cp: -200 },
  ];
  it('never picks a move far worse than the best', () => {
    for (let i = 0; i < 20; i++) expect(pickReply(lines, () => i / 20)).not.toBe('c');
  });
  it('prefers the best move', () => {
    expect(pickReply(lines, () => 0)).toBe('a');
    expect(pickReply(lines, () => 0.99)).toBe('b');
  });
  it('handles no candidates', () => {
    expect(pickReply([], Math.random)).toBeNull();
  });
});
