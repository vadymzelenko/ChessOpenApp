import {
  ChessGame,
  ENDGAME_LESSONS,
  endgameLesson,
  formatScore,
  judgeLesson,
  lessonStars,
  winningChances,
  type Color,
  type LessonVerdict,
  type Score,
  type Square,
  type Stars,
  type UserScore,
} from '@chess-open/core';
import {
  Board,
  type BoardArrow,
  type BoardMove,
  boardThemes,
  Button,
  ChevronLeft,
  ChevronRight,
  EvalBar,
  Lightbulb,
  PressableScale,
  RotateCcw,
  ThemedText,
  Undo2,
  useTheme,
} from '@chess-open/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { StarResult } from '@/components/StarResult';
import { useScreenSize } from '@/hooks/useScreenWidth';
import { engine, engineAvailable as engineSupported } from '@/services/engine';
import { evaluate } from '@/services/engineCore';
import { loseFeedback, moveFeedback, successFeedback } from '@/services/feedback';
import { useProgress } from '@/store/progress';
import { useSettings } from '@/store/settings';

const REPLY_DEPTH = 15;
const PHONE_CHROME = 170;
const MIN_PANEL = 150;
const noopSubscribe = () => () => {};

export function generateStaticParams(): { id: string }[] {
  return ENDGAME_LESSONS.map((l) => ({ id: l.id }));
}

type Phase = 'intro' | 'user' | 'engine' | 'over';

/** Engine line (side to move's view) → White's view. */
const toWhite = (info: { cp?: number; mate?: number }, turn: Color): Score | undefined => {
  const sign = turn === 'w' ? 1 : -1;
  if (info.mate !== undefined) return { mate: sign * info.mate };
  if (info.cp !== undefined) return { cp: sign * info.cp };
  return undefined;
};

/** White's view → the user's view. */
const toUser = (s: Score | undefined, user: Color): UserScore | undefined => {
  if (!s) return undefined;
  const sign = user === 'w' ? 1 : -1;
  return s.mate !== undefined ? { mate: sign * s.mate } : { cp: sign * (s.cp ?? 0) };
};

/**
 * An endgame lesson: read the idea, then play the position against Stockfish
 * until the goal (mate, a queened pawn, or a held draw) is reached.
 */
export default function LessonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const lesson = endgameLesson(id ?? '');
  const { t } = useTranslation();
  const theme = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const { width, height } = useScreenSize();
  const settings = useSettings();
  const finishLesson = useProgress((s) => s.finishLesson);
  const best = useProgress((s) => (lesson ? s.lessons[lesson.id] : undefined));
  const engineAvailable = useSyncExternalStore(
    noopSubscribe,
    () => engineSupported,
    () => false,
  );

  const user: Color = lesson?.fen.split(' ')[1] === 'b' ? 'b' : 'w';
  const [phase, setPhase] = useState<Phase>('intro');
  const [fens, setFens] = useState<string[]>(() => (lesson ? [lesson.fen] : []));
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [score, setScore] = useState<Score | undefined>(undefined);
  const [hintArrow, setHintArrow] = useState<BoardArrow | null>(null);
  const [verdict, setVerdict] = useState<LessonVerdict | null>(null);
  const [promoted, setPromoted] = useState(false);
  const [hints, setHints] = useState(0);
  const [undos, setUndos] = useState(0);
  const [stars, setStars] = useState<Stars>(0);
  const [tip, setTip] = useState(1);
  const token = useRef(0);
  const thinkingFor = useRef<string | null>(null);

  const fen = fens[fens.length - 1];
  const game = useMemo(() => (fen ? new ChessGame(fen) : null), [fen]);
  const pieces = useMemo(() => game?.pieces() ?? [], [game]);
  const userMoves = Math.ceil((fens.length - 1) / 2);

  const conclude = (v: LessonVerdict) => {
    if (!lesson) return;
    setVerdict(v);
    setPhase('over');
    if (v === 'success') {
      const s = lessonStars(hints, undos);
      setStars(s);
      finishLesson(lesson.id, s);
      successFeedback();
    } else {
      loseFeedback();
    }
  };

  /** Judges the position; returns true when the lesson is over. */
  const judge = (g: ChessGame, moves: number, prom: boolean, s: Score | undefined) => {
    if (!lesson) return false;
    const v = judgeLesson({
      goal: lesson.goal,
      status: g.status,
      turn: g.turn,
      userSide: user,
      userMoves: moves,
      holdMoves: lesson.holdMoves,
      promoted: prom,
      evalUser: toUser(s, user),
    });
    if (v) conclude(v);
    return v !== null;
  };

  // --- the engine replies (and judges the user's last move with its evaluation) --------
  useEffect(() => {
    if (phase !== 'engine' || !fen || thinkingFor.current === fen) return;
    thinkingFor.current = fen;
    const my = token.current;
    const started = Date.now();
    void (async () => {
      const g = new ChessGame(fen);
      let uci: string | undefined;
      let s: Score | undefined;
      if (engineAvailable) {
        const info = await evaluate(engine, fen, REPLY_DEPTH);
        if (my !== token.current) return;
        uci = info?.pv[0];
        s = info ? toWhite(info, g.turn) : undefined;
        if (s) setScore(s);
      }
      // The user's move is judged with the engine's view of the resulting position.
      if (judge(g, userMoves, promoted, s)) return;
      if (!uci) {
        const all = g.legalMoves();
        const pick = all.find((m) => m.capture) ?? all[Math.floor(Math.random() * all.length)];
        uci = pick ? `${pick.from}${pick.to}` : undefined;
      }
      await new Promise((r) => setTimeout(r, Math.max(0, 400 - (Date.now() - started))));
      if (my !== token.current || !uci) return;
      const rec = g.play({
        from: uci.slice(0, 2) as Square,
        to: uci.slice(2, 4) as Square,
        promotion: (uci[4] as 'q' | 'r' | 'b' | 'n' | undefined) ?? undefined,
      });
      if (!rec) return;
      moveFeedback(rec);
      setFens((f) => [...f, rec.fenAfter]);
      setLastMove({ from: rec.from, to: rec.to });
      if (!judge(new ChessGame(rec.fenAfter), userMoves, promoted, undefined)) setPhase('user');
    })();
    // judge/conclude read the latest render's state; the effect must re-run only on these.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, fen, engineAvailable]);

  const onMove = (m: BoardMove) => {
    if (phase !== 'user' || !fen) return false;
    const g = new ChessGame(fen);
    const rec = g.play({ from: m.from, to: m.to, promotion: m.promotion });
    if (!rec) return false;
    moveFeedback(rec);
    const prom = promoted || rec.promotion !== undefined;
    setPromoted(prom);
    setHintArrow(null);
    setFens((f) => [...f, rec.fenAfter]);
    setLastMove({ from: rec.from, to: rec.to });
    // Game-ending moves are judged at once; the rest after the engine's evaluation.
    const after = new ChessGame(rec.fenAfter);
    if (after.status !== 'playing') judge(after, userMoves + 1, prom, undefined);
    else setPhase('engine');
    return true;
  };

  const hint = async () => {
    if (!fen || phase !== 'user' || !engineAvailable) return;
    const my = token.current;
    setHints((h) => h + 1);
    setTip((n) => (lesson && n < lesson.tips ? n + 1 : n));
    const info = await evaluate(engine, fen, REPLY_DEPTH);
    if (my !== token.current) return;
    const uci = info?.pv[0];
    if (info) setScore(toWhite(info, user));
    if (uci)
      setHintArrow({
        from: uci.slice(0, 2) as Square,
        to: uci.slice(2, 4) as Square,
        color: 'green',
      });
  };

  const undo = () => {
    if (fens.length < 2) return;
    token.current++;
    thinkingFor.current = null;
    const drop = (fens.length - 1) % 2 === 1 ? 1 : 2;
    const kept = fens.slice(0, -drop);
    setFens(kept);
    setUndos((u) => u + 1);
    setLastMove(null);
    setHintArrow(null);
    setVerdict(null);
    // A take-back past the promotion takes the queen back too.
    setPromoted(promotedIn(kept, user));
    setPhase('user');
  };

  const restart = () => {
    if (!lesson) return;
    token.current++;
    thinkingFor.current = null;
    setFens([lesson.fen]);
    setLastMove(null);
    setHintArrow(null);
    setVerdict(null);
    setPromoted(false);
    setHints(0);
    setUndos(0);
    setStars(0);
    setScore(undefined);
    setPhase('user');
  };

  const nextLesson = useMemo(() => {
    if (!lesson) return undefined;
    const i = ENDGAME_LESSONS.findIndex((l) => l.id === lesson.id);
    return ENDGAME_LESSONS[i + 1];
  }, [lesson]);

  if (!lesson) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: c.background,
        }}>
        <ThemedText>{t('course.notFound')}</ThemedText>
      </View>
    );
  }

  const key = `endgame.lessons.${lesson.id}`;
  const holdLeft =
    lesson.goal === 'draw' ? Math.max(0, (lesson.holdMoves ?? 15) - userMoves) : undefined;
  const status =
    verdict === 'success'
      ? t(lesson.goal === 'draw' ? 'endgame.lessonDraw' : 'endgame.lessonWon')
      : verdict === 'fail'
        ? game?.status === 'checkmate'
          ? t('endgame.lessonFailMated')
          : game?.status === 'stalemate' && lesson.goal !== 'draw'
            ? t('endgame.lessonFailStalemate')
            : t(lesson.goal === 'draw' ? 'endgame.lessonFailDraw' : 'endgame.lessonFailWin')
        : phase === 'engine'
          ? t('endgame.thinking')
          : t(`endgame.goal_${lesson.goal}`);

  const boardSize = Math.floor(
    Math.max(
      220,
      Math.min(width - 8, 640, height - insets.top - insets.bottom - PHONE_CHROME - MIN_PANEL),
    ),
  );
  const exit = () => (router.canGoBack() ? router.back() : router.replace('/endgame'));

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
          onPress={exit}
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
            {t(user === 'w' ? 'endgame.youWhite' : 'endgame.youBlack')}
          </ThemedText>
          <ThemedText variant="heading" numberOfLines={1} style={{ fontSize: 17 }}>
            {t(`${key}.title`)}
          </ThemedText>
        </View>
      </View>
      <View style={{ width: boardSize, alignSelf: 'center', flexDirection: 'row', gap: 4 }}>
        <EvalBar
          chances={score ? winningChances(score) : null}
          label={score ? formatScore(score) : undefined}
          orientation={user}
          width={22}
        />
        <View style={{ flex: 1 }}>
          <Board
            pieces={pieces}
            orientation={user}
            lastMove={lastMove}
            check={game?.checkedKingSquare ?? null}
            legalMoves={phase === 'user' && game ? (from) => game.destinations(from) : undefined}
            isPromotion={(from, to) => game?.isPromotion(from, to) ?? false}
            onMove={phase === 'user' ? onMove : undefined}
            arrows={hintArrow ? [hintArrow] : []}
            showCoordinates={settings.showCoordinates}
            showLegalMoves={settings.showLegalMoves}
            moveInput={settings.moveInput}
            autoQueen={settings.autoQueen}
            boardTheme={boardThemes[settings.boardTheme]}
            pieceSet={settings.pieceSet}
            disabled={phase !== 'user'}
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
        {verdict === 'success' ? (
          <StarResult
            stars={stars}
            best={best ?? stars}
            mistakes={undos}
            hints={hints}
            onAgain={restart}
            onMap={exit}
            onNext={nextLesson ? () => router.replace(`/lessons/${nextLesson.id}`) : undefined}
          />
        ) : (
          <>
            <ThemedText
              variant="heading"
              tone={verdict === 'fail' ? 'danger' : undefined}
              style={{ fontSize: 17 }}>
              {status}
            </ThemedText>
            {phase === 'intro' ? (
              <View style={{ gap: theme.spacing.xs }}>
                <ThemedText variant="caption" tone="accent">
                  {t('endgame.idea')}
                </ThemedText>
                <ThemedText>{t(`${key}.intro`)}</ThemedText>
              </View>
            ) : verdict === null ? (
              <>
                <ThemedText tone="textMuted">
                  <ThemedText tone="accent">{t('endgame.tip')}: </ThemedText>
                  {t(`${key}.tip${tip}`)}
                </ThemedText>
                {holdLeft !== undefined && holdLeft > 0 ? (
                  <ThemedText variant="caption" tone="textMuted">
                    {t('endgame.holdLeft', { count: holdLeft })}
                  </ThemedText>
                ) : null}
              </>
            ) : null}
          </>
        )}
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
        {phase === 'intro' ? (
          <Button
            grow
            variant="primary"
            icon={ChevronRight}
            label={t('endgame.start')}
            onPress={() => setPhase('user')}
          />
        ) : verdict === 'fail' ? (
          <>
            <Button icon={RotateCcw} accessibilityLabel={t('endgame.retry')} onPress={restart} />
            <Button grow variant="primary" icon={Undo2} label={t('endgame.undo')} onPress={undo} />
          </>
        ) : verdict === 'success' ? null : (
          <>
            <Button
              icon={Undo2}
              accessibilityLabel={t('endgame.undo')}
              onPress={undo}
              disabled={phase !== 'user' || fens.length < 3}
            />
            <Button
              grow
              icon={Lightbulb}
              label={t('endgame.hint')}
              onPress={() => void hint()}
              disabled={phase !== 'user' || !engineAvailable}
            />
            <Button icon={RotateCcw} accessibilityLabel={t('endgame.retry')} onPress={restart} />
          </>
        )}
      </View>
    </View>
  );
}

/** Did the user promote somewhere along these positions? (More own queens/rooks… than at the start.) */
function promotedIn(fens: string[], user: Color): boolean {
  const count = (f: string) =>
    new ChessGame(f).pieces().filter((p) => p.color === user && p.type === 'p').length;
  const start = fens[0];
  const last = fens[fens.length - 1];
  if (!start || !last) return false;
  const nonPawns = (f: string) =>
    new ChessGame(f).pieces().filter((p) => p.color === user && p.type !== 'p' && p.type !== 'k')
      .length;
  return count(last) < count(start) && nonPawns(last) > nonPawns(start);
}
