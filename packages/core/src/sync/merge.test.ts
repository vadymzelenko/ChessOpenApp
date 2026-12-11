import { newCard } from '../srs';
import { mergeProgress, normalizeProgress, type SyncProgress } from './merge';

const empty = (): SyncProgress => normalizeProgress({}, 1000);

describe('normalizeProgress', () => {
  it('fills defaults and drops junk', () => {
    const p = normalizeProgress({ xp: 'x', tactics: { seen: ['a', 3] }, lines: [] }, 1000);
    expect(p.xp).toBe(0);
    expect(p.tactics.rating).toBe(1000);
    expect(p.tactics.seen).toEqual(['a']);
    expect(p.lines).toEqual({});
    expect(normalizeProgress(null, 900).tactics.rating).toBe(900);
  });
});

describe('mergeProgress', () => {
  it('keeps the best of both devices', () => {
    const a = empty();
    const b = empty();
    a.lines.x = { stars: 2, runs: 3, studied: 10 };
    b.lines.x = { stars: 3, runs: 1, cleanRun: 20 };
    b.lines.y = { stars: 1 };
    a.lessons.l = 3;
    b.lessons.l = 1;
    a.medals.m = { score: 80, at: 1 };
    b.medals.m = { score: 90, at: 0 };
    a.endgames.kq = { played: 3, wins: 2, best: 12 };
    b.endgames.kq = { played: 5, wins: 1, best: 9 };
    a.xp = 50;
    b.xp = 70;
    a.activeDays = ['2026-01-02', '2026-01-01'];
    b.activeDays = ['2026-01-03', '2026-01-01'];
    const m = mergeProgress(a, b);
    expect(m.lines.x).toEqual({ stars: 3, runs: 3, studied: 10, cleanRun: 20 });
    expect(m.lines.y).toEqual({ stars: 1 });
    expect(m.lessons.l).toBe(3);
    expect(m.medals.m?.score).toBe(90);
    expect(m.endgames.kq).toEqual({ played: 5, wins: 2, best: 9 });
    expect(m.xp).toBe(70);
    expect(m.activeDays).toEqual(['2026-01-01', '2026-01-02', '2026-01-03']);
  });

  it('takes the most recently reviewed card and the latest puzzle result', () => {
    const a = empty();
    const b = empty();
    a.cards.k = { ...newCard(0), lastReview: 5, reps: 2 };
    b.cards.k = { ...newCard(0), lastReview: 9, reps: 1 };
    a.puzzles.p = { ok: true, at: 1 };
    b.puzzles.p = { ok: false, at: 2 };
    const m = mergeProgress(a, b);
    expect(m.cards.k!.lastReview).toBe(9);
    expect(m.puzzles.p).toEqual({ ok: false, at: 2 });
  });

  it('unites custom lines and seen tasks; the busier device sets the rating', () => {
    const a = empty();
    const b = empty();
    a.custom.london = [{ id: '1', moves: ['d4'], createdAt: 1 }];
    b.custom.london = [
      { id: '1', moves: ['d4'], createdAt: 1 },
      { id: '2', moves: ['e4'], createdAt: 2 },
    ];
    a.tactics = { rating: 1100, games: 4, solved: 3, streak: 1, bestStreak: 3, seen: ['a', 'b'] };
    b.tactics = { rating: 1300, games: 9, solved: 2, streak: 0, bestStreak: 2, seen: ['b', 'c'] };
    const m = mergeProgress(a, b);
    expect(m.custom.london!.map((l) => l.id)).toEqual(['1', '2']);
    expect(m.tactics).toEqual({
      rating: 1300,
      games: 9,
      streak: 0,
      solved: 3,
      bestStreak: 3,
      seen: ['a', 'b', 'c'],
    });
  });

  it('is idempotent', () => {
    const a = empty();
    a.lines.x = { stars: 2 };
    expect(mergeProgress(a, a)).toEqual(a);
  });
});
