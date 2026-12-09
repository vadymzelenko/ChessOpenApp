import { ChessGame } from '../chess/game';
import {
  ENDGAME_CHAPTERS,
  ENDGAME_LESSONS,
  endgameLesson,
  judgeLesson,
  lessonStars,
  type LessonState,
} from './lessons';

describe('endgame lessons', () => {
  it('have unique ids and legal start positions that are not over', () => {
    const ids = new Set(ENDGAME_LESSONS.map((l) => l.id));
    expect(ids.size).toBe(ENDGAME_LESSONS.length);
    for (const l of ENDGAME_LESSONS) {
      const g = new ChessGame(l.fen);
      expect(g.status).toBe('playing');
      expect(l.tips).toBeGreaterThan(0);
      if (l.goal === 'draw') expect(l.holdMoves).toBeGreaterThan(0);
    }
    expect(ENDGAME_CHAPTERS.length).toBeGreaterThanOrEqual(3);
    expect(endgameLesson('rook-lucena')?.goal).toBe('promote');
    expect(endgameLesson('nope')).toBeUndefined();
  });
});

const base: LessonState = {
  goal: 'mate',
  status: 'playing',
  turn: 'b',
  userSide: 'w',
  userMoves: 3,
  promoted: false,
};

describe('judgeLesson', () => {
  it('checkmate wins for the mating side', () => {
    expect(judgeLesson({ ...base, status: 'checkmate', turn: 'b' })).toBe('success');
    expect(judgeLesson({ ...base, status: 'checkmate', turn: 'w' })).toBe('fail');
  });
  it('a drawn game passes only draw lessons', () => {
    expect(judgeLesson({ ...base, status: 'stalemate' })).toBe('fail');
    expect(judgeLesson({ ...base, goal: 'draw', status: 'insufficient-material' })).toBe('success');
  });
  it('win lessons fail when the advantage is gone', () => {
    expect(judgeLesson({ ...base, evalUser: { cp: 40 } })).toBe('fail');
    expect(judgeLesson({ ...base, evalUser: { cp: 400 } })).toBeNull();
    expect(judgeLesson({ ...base, evalUser: { mate: 5 } })).toBeNull();
    expect(judgeLesson({ ...base, evalUser: { mate: -2 } })).toBe('fail');
  });
  it('promotion lessons pass once a pawn has promoted and the win is clear', () => {
    const p = { ...base, goal: 'promote' as const };
    expect(judgeLesson({ ...p, promoted: false, evalUser: { cp: 900 } })).toBeNull();
    expect(judgeLesson({ ...p, promoted: true, evalUser: { cp: 900 } })).toBe('success');
    expect(judgeLesson({ ...p, promoted: true, evalUser: { cp: 300 } })).toBeNull();
  });
  it('draw lessons pass after holding long enough and fail when lost', () => {
    const d = { ...base, goal: 'draw' as const, holdMoves: 10 };
    expect(judgeLesson({ ...d, userMoves: 5, evalUser: { cp: -20 } })).toBeNull();
    expect(judgeLesson({ ...d, userMoves: 10, evalUser: { cp: -20 } })).toBe('success');
    expect(judgeLesson({ ...d, userMoves: 4, evalUser: { cp: -800 } })).toBe('fail');
    expect(judgeLesson({ ...d, userMoves: 12 })).toBe('success');
    expect(judgeLesson({ ...d, userMoves: 3 })).toBeNull();
  });
});

describe('lessonStars', () => {
  it('rewards clean play', () => {
    expect(lessonStars(0, 0)).toBe(3);
    expect(lessonStars(1, 0)).toBe(2);
    expect(lessonStars(1, 1)).toBe(1);
    expect(lessonStars(2, 1)).toBe(1);
  });
});
