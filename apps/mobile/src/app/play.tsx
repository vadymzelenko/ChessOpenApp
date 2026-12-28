import {
  ChessGame,
  coachMove,
  formatScore,
  lineScore,
  pickReply,
  summarizeGame,
  toCandidate,
  winningChances,
  type CoachedMove,
  type Color,
  type MoveGrade,
  type Score,
  type Square,
  type UciInfo,
} from '@chess-open/core';
import {
  Board,
  type BoardArrow,
  type BoardMove,
  boardThemes,
  Button,
  ChevronLeft,
  EvalBar,
  Lightbulb,
  Microscope,
  PressableScale,
  RotateCcw,
  ThemedText,
  Undo2,
  useTheme,
  withAlpha,
  XCircle,
} from '@chess-open/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useScreenSize } from '@/hooks/useScreenWidth';
import { getPack } from '@/packs/registry';
import { analysisHref } from '@/services/analysisLink';
import { engine, engineAvailable as engineSupported } from '@/services/engine';
import { evaluateLines } from '@/services/engineCore';
import {
  correctFeedback,
  loseFeedback,
  moveFeedback,
  playSound,
  successFeedback,
  wrongFeedback,
} from '@/services/feedback';
import { lineKey, lineStars, useProgress, useProgressHydrated } from '@/store/progress';
import { useSettings } from '@/store/settings';

/** Search depth of every analysis (fast enough on phones, ~1600+ strength replies). */
const DEPTH = 12;
const REPLY_LINES = 3;
const PHONE_CHROME = 170;
const MIN_PANEL = 150;
const noopSubscribe = () => () => {};

/** `judging`: the user's move is being graded before the engine replies. */
type Phase = 'setup' | 'user' | 'judging' | 'engine' | 'feedback' | 'over';
type Result = 'win' | 'loss' | 'draw' | 'stopped';

interface Analysis {
  score: Score;
  bestUci?: string;
  /** Replies for the side to move (used when it is the engine's turn). */
  lines: UciInfo[];
}

const BAD: readonly MoveGrade[] = ['inaccuracy', 'mistake', 'blunder'];

const toMove = (uci: string) => ({
  from: uci.slice(0, 2) as Square,
  to: uci.slice(2, 4) as Square,
  promotion: (uci[4] as 'q' | 'r' | 'b' | 'n' | undefined) ?? undefined,
});

/**
 * «Игра с тренером»: the game continues from the end of an opening line the
 * user has learned; they play the middlegame and the endgame to the finish
 * against Stockfish. Every move is graded (best … blunder); after a mistake the
 * coach shows the better move and offers to take the move back. At the end:
 * accuracy and the grade counts.
 */
export default function PlayScreen() {
  const params = useLocalSearchParams<{ pack?: string; line?: string }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const { width, height } = useScreenSize();
  const settings = useSettings();
  const recordCoachGame = useProgress((s) => s.recordCoachGame);
  const hydrated = useProgressHydrated();
  const engineAvailable = useSyncExternalStore(
    noopSubscribe,
    () => engineSupported,
    () => false,
  );

  const packId = params.pack && getPack(params.pack) ? params.pack : settings.activePack;
  const index = getPack(packId) ?? getPack('london');
  const side: Color = index?.side ?? 'w';

  const [round, setRound] = useState(0);
  const [phase, setPhase] = useState<Phase>('setup');
  const [lineTitle, setLineTitle] = useState('');
  const [startFen, setStartFen] = useState('');
  const [fens, setFens] = useState<string[]>([]);
  const [ucis, setUcis] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [score, setScore] = useState<Score | undefined>(undefined);
  // Grades of the user's moves by ply; a retried move keeps its first grade.
  const [graded, setGraded] = useState<Record<number, CoachedMove>>({});
  const [feedback, setFeedback] = useState<CoachedMove | null>(null);
  const [arrow, setArrow] = useState<BoardArrow | null>(null);
  const [hints, setHints] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const token = useRef(0);
  const before = useRef<Promise<Analysis | null> | null>(null);

  const fen = fens[fens.length - 1] ?? '';
  const game = fen ? new ChessGame(fen) : null;
  const pieces = game?.pieces() ?? [];

  const analyse = useCallback(
    async (f: string, multipv: number): Promise<Analysis | null> => {
      if (!engineAvailable) return null;
      const lines = await evaluateLines(engine, f, DEPTH, multipv);
      const top = lines[0];
      if (!top) return null;
      return { score: lineScore(top, new ChessGame(f).turn), bestUci: top.pv[0], lines };
    },
    [engineAvailable],
  );

  /** It is the user's turn at `f`: analyse it in the background (best move + score). */
  const userTurn = useCallback(
    (f: string) => {
      const my = token.current;
      before.current = analyse(f, 1).then((a) => {
        if (my === token.current && a) setScore(a.score);
        return a;
      });
      setPhase('user');
    },
    [analyse],
  );

  // --- a new game: the end of a learned line of the active block ----------------------
  useEffect(() => {
    if (!index || !hydrated) return;
    const my = ++token.current;
    const lines = [...index.lines.values()].filter((l) => l.steps.length > 0);
    const progress = useProgress.getState().lines;
    const learned = lines.filter((l) => {
      const p = progress[lineKey(index.pack.meta.id, l.line.id)];
      return !!p?.studied || lineStars(p) > 0;
    });
    const chosen =
      (params.line ? lines.find((l) => l.line.id === params.line) : undefined) ??
      (learned.length ? learned : lines)[
        Math.floor(Math.random() * (learned.length ? learned.length : lines.length))
      ];
    if (!chosen) return;
    const start = chosen.steps[chosen.steps.length - 1]!.move.fenAfter;
    // Deferred: no state updates synchronously inside the effect.
    const id = setTimeout(() => {
      setLineTitle(`${index.pack.meta.title.ru} · ${chosen.line.title.ru}`);
      setStartFen(start);
      setFens([start]);
      setUcis([]);
      setLastMove(null);
      setScore(undefined);
      setGraded({});
      setFeedback(null);
      setArrow(null);
      setHints(0);
      setResult(null);
      if (my !== token.current) return;
      if (new ChessGame(start).turn === side) userTurn(start);
      else setPhase('engine');
    }, 0);
    return () => clearTimeout(id);
    // A new game on mount (once progress is loaded) and on «новая партия» only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [round, packId, hydrated]);

  const finish = useCallback(
    (f: string, list: Record<number, CoachedMove>) => {
      const g = new ChessGame(f);
      if (g.status === 'playing') return false;
      const r: Result = g.status === 'checkmate' ? (g.turn === side ? 'loss' : 'win') : 'draw';
      setResult(r);
      setPhase('over');
      recordCoachGame(summarizeGame(Object.values(list)).accuracy);
      if (r === 'win') successFeedback();
      else if (r === 'draw') playSound('notify');
      else loseFeedback();
      return true;
    },
    [side, recordCoachGame],
  );

  /** Play a move on the board state (engine or user). */
  const push = (from: string, uci: string): string | null => {
    const rec = new ChessGame(from).play(toMove(uci));
    if (!rec) return null;
    moveFeedback(rec);
    setFens((f) => [...f, rec.fenAfter]);
    setUcis((u) => [...u, rec.uci]);
    setLastMove({ from: rec.from, to: rec.to });
    return rec.fenAfter;
  };

  // --- the engine replies -------------------------------------------------------------
  const replyFrom = useRef<string | null>(null);
  const pendingLines = useRef<UciInfo[] | null>(null);
  useEffect(() => {
    if (phase !== 'engine' || !fen || replyFrom.current === fen) return;
    replyFrom.current = fen;
    const my = token.current;
    const started = Date.now();
    void (async () => {
      let lines = pendingLines.current;
      pendingLines.current = null;
      if (!lines) lines = (await analyse(fen, REPLY_LINES))?.lines ?? [];
      if (my !== token.current) return;
      const candidates = lines.map(toCandidate).filter((x) => x !== null);
      let uci = pickReply(candidates, Math.random);
      if (!uci) {
        const all = new ChessGame(fen).legalMoves();
        const m = all[Math.floor(Math.random() * all.length)];
        uci = m ? `${m.from}${m.to}${m.promotion ?? ''}` : null;
      }
      await new Promise((r) => setTimeout(r, Math.max(0, 400 - (Date.now() - started))));
      if (my !== token.current || !uci) return;
      const next = push(fen, uci);
      if (!next) return;
      if (!finish(next, graded)) userTurn(next);
    })();
    // push/finish read the latest state through closures of this render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, fen]);

  // --- the user moves -----------------------------------------------------------------
  const onMove = (m: BoardMove) => {
    if (phase !== 'user' || !fen) return false;
    const g = new ChessGame(fen);
    const rec = g.play({ from: m.from, to: m.to, promotion: m.promotion });
    if (!rec) return false;
    const ply = fens.length - 1;
    const my = token.current;
    const pre = before.current;
    moveFeedback(rec);
    setArrow(null);
    setFens((f) => [...f, rec.fenAfter]);
    setUcis((u) => [...u, rec.uci]);
    setLastMove({ from: rec.from, to: rec.to });
    setPhase('judging');
    void (async () => {
      const [a0, a1] = await Promise.all([
        pre ?? analyse(fen, 1),
        analyse(rec.fenAfter, REPLY_LINES),
      ]);
      if (my !== token.current) return;
      let list = graded;
      let note: CoachedMove | null = null;
      if (a0 && a1) {
        setScore(a1.score);
        const isBest = rec.uci === a0.bestUci;
        const verdict = coachMove(a0.score, a1.score, side, isBest);
        const bestSan =
          !isBest && a0.bestUci ? (new ChessGame(fen).play(toMove(a0.bestUci))?.san ?? '') : '';
        note = { san: rec.san, ...verdict, bestSan: bestSan || undefined };
        // A retried move keeps the grade of the first try.
        if (!graded[ply]) {
          list = { ...graded, [ply]: note };
          setGraded(list);
        }
      }
      if (finish(rec.fenAfter, list)) return;
      if (note && BAD.includes(note.grade) && a0?.bestUci) {
        wrongFeedback();
        setFeedback(note);
        setArrow({ ...toMove(a0.bestUci), color: 'green' });
        pendingLines.current = a1?.lines ?? null;
        setPhase('feedback');
        return;
      }
      if (note && (note.grade === 'best' || note.grade === 'good')) correctFeedback();
      setFeedback(note);
      pendingLines.current = a1?.lines ?? null;
      setPhase('engine');
    })();
    return true;
  };

  /** Take the last user move back (after a mistake, or any time on the user's turn). */
  const takeBack = () => {
    if (fens.length < 2) return;
    token.current++;
    replyFrom.current = null;
    pendingLines.current = null;
    // Back to the user's turn: drop the reply too when it was already played.
    const userToMove = new ChessGame(fen).turn === side;
    const drop = userToMove ? 2 : 1;
    if (fens.length - drop < 1) return;
    const nextFens = fens.slice(0, -drop);
    const f = nextFens[nextFens.length - 1]!;
    setFens(nextFens);
    setUcis((u) => u.slice(0, -drop));
    setLastMove(null);
    setFeedback(null);
    setArrow(null);
    setResult(null);
    userTurn(f);
  };

  const continueGame = () => {
    setArrow(null);
    setPhase('engine');
  };

  const hint = async () => {
    if (phase !== 'user') return;
    const my = token.current;
    const a = await before.current;
    if (my !== token.current || !a?.bestUci) return;
    setHints((h) => h + 1);
    setArrow({ ...toMove(a.bestUci), color: 'green' });
  };

  const stop = () => {
    token.current++;
    setResult('stopped');
    setPhase('over');
    const list = Object.values(graded);
    if (list.length >= 5) recordCoachGame(summarizeGame(list).accuracy);
  };

  const newGame = () => {
    token.current++;
    replyFrom.current = null;
    pendingLines.current = null;
    setPhase('setup');
    setRound((r) => r + 1);
  };

  const summary = summarizeGame(Object.values(graded));
  const moveCount = Object.keys(graded).length;
  const userToMove = phase === 'user';
  const thinking = phase === 'engine' || phase === 'judging';

  const boardSize = Math.floor(
    Math.max(
      220,
      Math.min(width - 8, 640, height - insets.top - insets.bottom - PHONE_CHROME - MIN_PANEL),
    ),
  );

  const gradeColor = (g: MoveGrade) =>
    g === 'best'
      ? theme.tints.green
      : g === 'good'
        ? theme.tints.teal
        : g === 'inaccuracy'
          ? theme.tints.amber
          : g === 'mistake'
            ? c.warning
            : c.danger;

  const status = !engineAvailable
    ? t('coach.noEngine')
    : phase === 'setup'
      ? t('coach.preparing')
      : phase === 'over'
        ? t(`coach.result_${result ?? 'stopped'}`)
        : phase === 'feedback'
          ? t('coach.feedbackTitle')
          : userToMove
            ? t('coach.yourMove')
            : t('coach.thinking');

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <View
        style={{
          paddingTop: insets.top + theme.spacing.sm,
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: theme.spacing.sm,
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing.sm,
          width: '100%',
          maxWidth: 720,
          alignSelf: 'center',
        }}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={t('course.back')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: c.surface,
          }}>
          <ChevronLeft color={c.text} size={22} />
        </PressableScale>
        <View style={{ flex: 1 }}>
          <ThemedText variant="caption" tone="textMuted" numberOfLines={1}>
            {lineTitle}
          </ThemedText>
          <ThemedText variant="heading" numberOfLines={1} style={{ fontSize: 17 }}>
            {t('coach.title')}
          </ThemedText>
        </View>
        {moveCount > 0 ? (
          <ThemedText variant="label" tone="textMuted">
            {t('coach.accuracyShort', { acc: summary.accuracy })}
          </ThemedText>
        ) : null}
      </View>

      <View style={{ width: boardSize, alignSelf: 'center', flexDirection: 'row', gap: 4 }}>
        <EvalBar
          chances={score ? winningChances(score) : null}
          label={score ? formatScore(score) : undefined}
          orientation={side}
          width={22}
        />
        <View style={{ flex: 1 }}>
          <Board
            pieces={pieces}
            orientation={side}
            lastMove={lastMove}
            check={game?.checkedKingSquare ?? null}
            legalMoves={userToMove && game ? (from) => game.destinations(from) : undefined}
            isPromotion={(from, to) => game?.isPromotion(from, to) ?? false}
            onMove={userToMove ? onMove : undefined}
            arrows={arrow ? [arrow] : []}
            showCoordinates={settings.showCoordinates}
            showLegalMoves={settings.showLegalMoves}
            moveInput={settings.moveInput}
            autoQueen={settings.autoQueen}
            boardTheme={boardThemes[settings.boardTheme]}
            pieceSet={settings.pieceSet}
            disabled={!userToMove}
          />
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          padding: theme.spacing.lg,
          gap: theme.spacing.sm,
          width: '100%',
          maxWidth: 720,
          alignSelf: 'center',
        }}>
        {phase === 'over' ? (
          <View
            style={{
              padding: theme.spacing.lg,
              gap: theme.spacing.sm,
              borderRadius: theme.radii.xl,
              borderWidth: 1,
              borderColor: c.border,
              backgroundColor: c.surface,
            }}>
            <ThemedText
              variant="heading"
              tone={result === 'win' ? 'success' : result === 'loss' ? 'danger' : undefined}>
              {status}
            </ThemedText>
            <ThemedText variant="title">
              {t('coach.accuracy', { acc: moveCount ? summary.accuracy : 0 })}
            </ThemedText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
              {(['best', 'good', 'inaccuracy', 'mistake', 'blunder'] as const).map((g) => (
                <View
                  key={g}
                  style={{
                    paddingHorizontal: theme.spacing.sm,
                    paddingVertical: 4,
                    borderRadius: theme.radii.md,
                    backgroundColor: withAlpha(gradeColor(g), 0.14),
                  }}>
                  <ThemedText variant="caption" style={{ color: gradeColor(g) }}>
                    {t(`coach.grade_${g}`)}: {summary.counts[g]}
                  </ThemedText>
                </View>
              ))}
            </View>
            {hints ? (
              <ThemedText variant="caption" tone="textMuted">
                {t('coach.hintsUsed', { n: hints })}
              </ThemedText>
            ) : null}
          </View>
        ) : (
          <>
            <ThemedText variant="heading">{status}</ThemedText>
            {feedback ? (
              <View
                style={{
                  padding: theme.spacing.md,
                  gap: 4,
                  borderRadius: theme.radii.lg,
                  borderWidth: 1,
                  borderColor: withAlpha(gradeColor(feedback.grade), 0.5),
                  backgroundColor: withAlpha(gradeColor(feedback.grade), 0.1),
                }}>
                <ThemedText variant="label" style={{ color: gradeColor(feedback.grade) }}>
                  {t('coach.moveWas', {
                    san: feedback.san,
                    grade: t(`coach.grade_${feedback.grade}`).toLowerCase(),
                  })}
                </ThemedText>
                {feedback.bestSan && BAD.includes(feedback.grade) ? (
                  <ThemedText>{t('coach.better', { san: feedback.bestSan })}</ThemedText>
                ) : null}
                {phase === 'feedback' ? (
                  <ThemedText variant="caption" tone="textMuted">
                    {t('coach.retryHint')}
                  </ThemedText>
                ) : null}
              </View>
            ) : (
              <ThemedText tone="textMuted">{t('coach.intro')}</ThemedText>
            )}
          </>
        )}
        {moveCount > 0 ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {Object.entries(graded)
              .sort((a, b) => Number(a[0]) - Number(b[0]))
              .map(([ply, m]) => (
                <View
                  key={ply}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 4,
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: theme.radii.sm,
                    backgroundColor: c.surface,
                    borderWidth: 1,
                    borderColor: c.border,
                  }}>
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: gradeColor(m.grade),
                    }}
                  />
                  <ThemedText variant="caption">{m.san}</ThemedText>
                </View>
              ))}
          </View>
        ) : null}
      </ScrollView>

      <View
        style={{
          flexDirection: 'row',
          gap: theme.spacing.sm,
          paddingHorizontal: theme.spacing.lg,
          paddingTop: theme.spacing.sm,
          paddingBottom: Math.max(insets.bottom, theme.spacing.md),
          borderTopWidth: 1,
          borderTopColor: c.border,
          backgroundColor: c.surface,
        }}>
        {phase === 'over' ? (
          <>
            <Button
              icon={Microscope}
              accessibilityLabel={t('coach.analyse')}
              onPress={() =>
                router.push(analysisHref({ startFen, moves: ucis, orientation: side }))
              }
              disabled={!startFen}
            />
            <Button
              grow
              variant="primary"
              icon={RotateCcw}
              label={t('coach.again')}
              onPress={newGame}
            />
          </>
        ) : phase === 'feedback' ? (
          <>
            <Button
              grow
              variant="primary"
              icon={Undo2}
              label={t('coach.retry')}
              onPress={takeBack}
            />
            <Button grow label={t('coach.continue')} onPress={continueGame} />
          </>
        ) : (
          <>
            <Button
              icon={Undo2}
              accessibilityLabel={t('coach.takeBack')}
              onPress={takeBack}
              disabled={!userToMove || fens.length < 3}
            />
            <Button
              grow
              icon={Lightbulb}
              label={t('coach.hint')}
              onPress={() => void hint()}
              disabled={!userToMove || !engineAvailable}
            />
            <Button
              icon={XCircle}
              accessibilityLabel={t('coach.stop')}
              onPress={stop}
              disabled={phase === 'setup' || thinking}
            />
          </>
        )}
      </View>
    </View>
  );
}
