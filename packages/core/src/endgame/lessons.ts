import type { GameStatus } from '../chess/game';
import type { Color } from '../chess/position';

/** What the user has to achieve from the lesson position. */
export type EndgameGoal = 'mate' | 'promote' | 'draw';

export interface EndgameLesson {
  id: string;
  /** Start position; the side to move is the user's side. */
  fen: string;
  goal: EndgameGoal;
  /** Draw lessons: the user's moves to hold before the draw counts (if no rule ends the game). */
  holdMoves?: number;
  /** Number of tips (`endgame.lessons.<id>.tip1…`). */
  tips: number;
}

export interface EndgameChapter {
  id: string;
  lessons: EndgameLesson[];
}

/**
 * The endgame course. Texts live in the app's i18n (`endgame.lessons.<id>`,
 * `endgame.chapters.<id>`); every position was checked with Stockfish (depth 24):
 * win lessons are won with correct play, draw lessons are drawn.
 */
export const ENDGAME_CHAPTERS: readonly EndgameChapter[] = [
  {
    id: 'mates',
    lessons: [
      { id: 'mate-two-rooks', fen: '8/8/8/3k4/8/8/6K1/R6R w - - 0 1', goal: 'mate', tips: 2 },
      { id: 'mate-queen', fen: '8/8/8/3k4/8/8/8/3QK3 w - - 0 1', goal: 'mate', tips: 2 },
      { id: 'mate-stalemate-trap', fen: 'k7/8/1K6/8/8/8/8/2Q5 w - - 0 1', goal: 'mate', tips: 1 },
      { id: 'mate-rook', fen: '8/8/8/3k4/8/8/8/R3K3 w - - 0 1', goal: 'mate', tips: 2 },
      { id: 'mate-two-bishops', fen: '8/8/8/3k4/8/8/8/2B1KB2 w - - 0 1', goal: 'mate', tips: 2 },
      { id: 'mate-bishop-knight', fen: '8/8/8/3k4/8/8/8/1N2KB2 w - - 0 1', goal: 'mate', tips: 2 },
    ],
  },
  {
    id: 'pawns',
    lessons: [
      { id: 'pawn-square', fen: '8/8/8/8/P7/8/6k1/K7 w - - 0 1', goal: 'promote', tips: 1 },
      {
        id: 'pawn-square-defend',
        fen: '8/8/8/4k3/P7/8/8/7K b - - 0 1',
        goal: 'draw',
        holdMoves: 10,
        tips: 1,
      },
      { id: 'pawn-opposition', fen: '8/8/3k4/8/8/3K4/3P4/8 w - - 0 1', goal: 'promote', tips: 2 },
      { id: 'pawn-key-squares', fen: '8/3k4/8/8/2K5/8/3P4/8 w - - 0 1', goal: 'promote', tips: 1 },
      { id: 'pawn-sixth-rank', fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', goal: 'promote', tips: 1 },
      {
        id: 'pawn-opposition-defend',
        fen: '8/8/4k3/8/8/4K3/4P3/8 b - - 0 1',
        goal: 'draw',
        holdMoves: 15,
        tips: 2,
      },
      {
        id: 'pawn-rook-pawn',
        fen: 'k7/8/1K6/P7/8/8/8/8 b - - 0 1',
        goal: 'draw',
        holdMoves: 10,
        tips: 1,
      },
    ],
  },
  {
    id: 'heavy',
    lessons: [
      { id: 'rook-lucena', fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1', goal: 'promote', tips: 2 },
      {
        id: 'rook-philidor',
        fen: '4k3/8/8/4PK2/8/8/7R/r7 b - - 0 1',
        goal: 'draw',
        holdMoves: 15,
        tips: 2,
      },
      { id: 'queen-vs-pawn', fen: '7K/8/8/8/8/8/2kp4/6Q1 w - - 0 1', goal: 'mate', tips: 2 },
    ],
  },
];

export const ENDGAME_LESSONS: readonly EndgameLesson[] = ENDGAME_CHAPTERS.flatMap((c) => c.lessons);

export function endgameLesson(id: string): EndgameLesson | undefined {
  return ENDGAME_LESSONS.find((l) => l.id === id);
}

/** Engine score (centipawns or mate in N) from the user's point of view. */
export interface UserScore {
  cp?: number;
  mate?: number;
}

/** Below this a winning attempt has slipped into a draw. */
export const WIN_LOST_CP = 80;
/** A promoted pawn counts as a win from this score on. */
export const PROMOTION_WIN_CP = 500;
/** A draw lesson is lost from this score on. */
export const DRAW_LOST_CP = -500;
const DEFAULT_HOLD = 15;

export interface LessonState {
  goal: EndgameGoal;
  status: GameStatus;
  turn: Color;
  userSide: Color;
  userMoves: number;
  holdMoves?: number;
  /** The user has promoted a pawn. */
  promoted: boolean;
  /** Engine evaluation of the current position, user's point of view (when known). */
  evalUser?: UserScore;
}

export type LessonVerdict = 'success' | 'fail';

const scoreValue = (s: UserScore) =>
  s.mate !== undefined ? (s.mate > 0 ? 100000 - s.mate : -100000 - s.mate) : (s.cp ?? 0);

/** Has the lesson been passed or failed? null while the game goes on. */
export function judgeLesson(s: LessonState): LessonVerdict | null {
  if (s.status === 'checkmate') return s.turn === s.userSide ? 'fail' : 'success';
  if (s.status !== 'playing') return s.goal === 'draw' ? 'success' : 'fail';
  const v = s.evalUser ? scoreValue(s.evalUser) : undefined;
  if (s.goal === 'draw') {
    if (v !== undefined && v <= DRAW_LOST_CP) return 'fail';
    if (s.userMoves >= (s.holdMoves ?? DEFAULT_HOLD)) return 'success';
    return null;
  }
  if (v === undefined) return null;
  if (v < WIN_LOST_CP) return 'fail';
  if (s.goal === 'promote' && s.promoted && v >= PROMOTION_WIN_CP) return 'success';
  return null;
}

/** Stars for a passed lesson: 3 clean, 2 with one hint or take-back, else 1. */
export function lessonStars(hints: number, undos: number): 1 | 2 | 3 {
  const n = hints + undos;
  return n === 0 ? 3 : n === 1 ? 2 : 1;
}
