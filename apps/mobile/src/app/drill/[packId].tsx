import {
  ChessGame,
  bestOf,
  courseLevels,
  decodeMoveScore,
  formatScore,
  judgeMove,
  pickDrill,
  seededRandom,
  positionKey,
  ratingFromAttempt,
  winningChances,
  type DrillTask,
  type MoveVerdict,
  type Score,
  type Square,
} from '@chess-open/core';
import {
  Board,
  type BoardArrow,
  type BoardBadge,
  type BoardHighlight,
  type BoardMove,
  boardThemes,
  Button,
  EvalBar,
  Flame,
  Lightbulb,
  Play,
  SkipForward,
  Target,
  ThemedText,
  Trophy,
  useTheme,
} from '@chess-open/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BackButton } from '@/components/BackButton';
import { AltNotice } from '@/components/AltNotice';
import { VerdictCard } from '@/components/VerdictCard';
import { equivalentAlternative, type AltMove } from '@/services/alternative';
import { usePack } from '@/hooks/usePack';
import { useScreenSize } from '@/hooks/useScreenWidth';
import { PACK_IDS } from '@/packs/registry';
import { moveFeedback, successFeedback, wrongFeedback, correctFeedback } from '@/services/feedback';
import { useProgress } from '@/store/progress';
import { useSettings } from '@/store/settings';

export function generateStaticParams(): { packId: string }[] {
  return PACK_IDS.map((packId) => ({ packId }));
}

interface Wrong {
  san: string;
  verdict: MoveVerdict;
}

/**
 * «Позиции» (ТЗ: режим учёбы): a random position from the course appears on
 * the board and the user has to find the next moves of the repertoire. Each
 * found move trains the position's card; a wrong move is explained.
 */
export default function DrillScreen() {
  const { packId } = useLocalSearchParams<{ packId: string }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useScreenSize();
  const wide = width >= 860;
  const settings = useSettings();
  const gradeCard = useProgress((s) => s.gradeCard);
  const addXp = useProgress((s) => s.addXp);
  const index = usePack(packId);

  const [task, setTask] = useState<DrillTask | null>(() =>
    // Seeded first pick: the pre-rendered web page and the app agree on it.
    index ? pickDrill(index, seededRandom(1)) : null,
  );
  const [ply, setPly] = useState(() => task?.startPly ?? 0);
  const [mistakes, setMistakes] = useState(0);
  const [stepMistakes, setStepMistakes] = useState(0);
  const [hint, setHint] = useState(0);
  const [wrong, setWrong] = useState<Wrong | null>(null);
  const [altNote, setAltNote] = useState<AltMove | null>(null);
  const [score, setScore] = useState({ solved: 0, total: 0, streak: 0, best: 0 });
  const stepStart = useRef(0);

  const next = useCallback(() => {
    if (!index) return;
    const tk = pickDrill(index, Math.random, 3, task ?? undefined);
    setTask(tk);
    setPly(tk?.startPly ?? 0);
    setMistakes(0);
    setStepMistakes(0);
    setHint(0);
    setWrong(null);
    setAltNote(null);
    stepStart.current = Date.now();
  }, [index, task]);

  const steps = useMemo(
    () => (index && task ? (index.lines.get(task.lineId)?.steps ?? []) : []),
    [index, task],
  );
  // The task ends after the user's `ourMoves`-th move from the start position.
  const endPly = useMemo(() => {
    if (!task) return 0;
    let left = task.ourMoves;
    for (let i = task.startPly; i < steps.length; i++) {
      if (steps[i]!.ours && --left === 0) return i + 1;
    }
    return steps.length;
  }, [task, steps]);
  const solved = !!task && ply >= endPly;
  const current = steps[ply];
  const userTurn = !solved && !!current?.ours;
  const startFen = index?.startFen ?? '';
  const fen = ply === 0 ? startFen : (steps[ply - 1]?.move.fenAfter ?? startFen);
  const game = useMemo(() => new ChessGame(fen || undefined), [fen]);
  const pieces = useMemo(() => game.pieces(), [game]);
  const last = ply > 0 ? steps[ply - 1] : undefined;

  // Opponent replies inside the task are played automatically.
  useEffect(() => {
    if (!task || solved || !current || current.ours) return;
    const id = setTimeout(
      () => {
        moveFeedback(current.move);
        setPly((p) => p + 1);
        stepStart.current = Date.now();
      },
      Math.max(400, theme.durations.move + 300),
    );
    return () => clearTimeout(id);
  }, [task, solved, current, theme.durations.move]);

  // Finishing a task updates the session score once.
  const counted = useRef<string>('');
  useEffect(() => {
    if (!task || !solved) return;
    const id = `${task.lineId}:${task.startPly}`;
    if (counted.current === id) return;
    counted.current = id;
    const clean = mistakes === 0 && hint === 0;
    setScore((s) => {
      const streak = clean ? s.streak + 1 : 0;
      return {
        solved: s.solved + (clean ? 1 : 0),
        total: s.total + 1,
        streak,
        best: Math.max(s.best, streak),
      };
    });
    if (clean) {
      successFeedback();
      addXp(3);
    }
  }, [task, solved, mistakes, hint, addXp]);

  const legalMoves = useCallback(
    (from: Square) => (userTurn ? game.destinations(from) : []),
    [userTurn, game],
  );
  const isPromotion = useCallback((from: Square, to: Square) => game.isPromotion(from, to), [game]);

  if (!index) return null;
  const meta = index.pack.meta;
  const moveEvals = index.pack.moveEvals;
  const levels = courseLevels(index);
  const level = task ? levels.find((l) => l.lineId === task.lineId) : undefined;
  const line = task ? index.lines.get(task.lineId) : undefined;

  const onMove = (m: BoardMove) => {
    if (!userTurn || !current) return false;
    const exp = current.move;
    const ok =
      m.from === exp.from && m.to === exp.to && (m.promotion ?? 'q') === (exp.promotion ?? 'q');
    // A move as strong as the course move is no mistake, but the course move is the answer.
    const alt = ok ? null : equivalentAlternative(index, current, m);
    setAltNote(alt);
    if (alt) return false;
    if (!ok) {
      wrongFeedback();
      setMistakes((n) => n + 1);
      setStepMistakes((n) => n + 1);
      const g = new ChessGame(current.fenBefore);
      const rec = g.play({ from: m.from, to: m.to, promotion: m.promotion });
      if (rec)
        setWrong({
          san: rec.san,
          verdict: judgeMove({
            fenBefore: current.fenBefore,
            uci: rec.uci,
            courseUci: exp.uci,
            scores: moveEvals[current.keyBefore],
          }),
        });
      if (stepMistakes >= 2) setHint(3);
      return false;
    }
    gradeCard(
      meta.id,
      current.keyBefore,
      ratingFromAttempt({
        mistakes: stepMistakes,
        hintLevel: hint as 0 | 1 | 2 | 3,
        fast: Date.now() - stepStart.current < 5000,
      }),
    );
    moveFeedback(exp);
    correctFeedback();
    setStepMistakes(0);
    setWrong(null);
    setPly(ply + 1);
    stepStart.current = Date.now();
    return true;
  };

  // --- evaluation (pre-computed engine scores) -----------------------------------------
  const scoreAt = (): Score | undefined => {
    const key = positionKey(fen);
    const turn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    if (turn === index.side) return bestOf(moveEvals[key], turn) ?? index.pack.evals[key];
    if (last?.ours) {
      const v = moveEvals[last.keyBefore]?.[last.move.uci];
      if (v !== undefined) return decodeMoveScore(v);
    }
    return index.pack.evals[key];
  };
  const evalScore = scoreAt();

  const arrows: BoardArrow[] = [];
  const highlights: BoardHighlight[] = [];
  const badges: BoardBadge[] = [];
  if (userTurn && current) {
    if (hint >= 1) highlights.push({ square: current.move.from, color: 'green' });
    if (hint >= 3) arrows.push({ from: current.move.from, to: current.move.to, color: 'green' });
  }
  if (last?.ours && task && ply > task.startPly)
    badges.push({ square: last.move.to, kind: 'book' });

  const card = (children: ReactNode, color?: string) => (
    <View
      style={{
        padding: theme.spacing.lg,
        gap: theme.spacing.sm,
        borderRadius: theme.radii.xl,
        backgroundColor: color ? `${color}1A` : theme.colors.surface,
        borderWidth: 1,
        borderColor: color ?? theme.colors.border,
      }}>
      {children}
    </View>
  );

  // Moves that led to the position (context), then what the user found.
  const history = steps.slice(0, ply).map((s, i) => {
    const n = Math.ceil(s.ply / 2);
    const label =
      s.ply % 2 === 1 ? `${n}. ${s.move.san}` : i === 0 ? `${n}… ${s.move.san}` : s.move.san;
    return { label, mine: task ? s.ply > task.startPly && s.ours : false };
  });

  const panel = (
    <View style={{ gap: theme.spacing.md }}>
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
        {solved ? (
          <Button
            grow
            variant="primary"
            icon={SkipForward}
            label={t('drill.next')}
            onPress={next}
          />
        ) : (
          <>
            <Button
              grow
              icon={Lightbulb}
              label={hint === 0 ? t('line.hint') : hint === 1 ? t('line.hint3') : t('line.hint')}
              disabled={!userTurn || hint >= 3}
              onPress={() => setHint((h) => (h === 0 ? 1 : 3))}
            />
            <Button icon={SkipForward} accessibilityLabel={t('drill.skip')} onPress={next} />
          </>
        )}
      </View>
      {altNote && !solved ? <AltNotice alt={altNote} /> : null}
      {solved ? (
        card(
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
              <Trophy color={theme.colors.verified} size={22} />
              <ThemedText variant="heading" style={{ flex: 1 }}>
                {mistakes === 0 && hint === 0 ? t('drill.solved') : t('drill.solvedWithHelp')}
              </ThemedText>
            </View>
            <ThemedText tone="textMuted">
              {t('drill.from', {
                level: level ? t('levels.level', { n: level.n }) : '',
                title: line?.line.title.ru ?? '',
              })}
            </ThemedText>
            {level ? (
              <Button
                compact
                icon={Play}
                label={t('drill.openLevel')}
                onPress={() => router.push(`/line/${meta.id}/${level.lineId}`)}
                style={{ alignSelf: 'flex-start' }}
              />
            ) : null}
          </>,
          theme.colors.success,
        )
      ) : wrong && settings.strictMoves ? (
        // Strict mode: no grading essay — just «not this move», then the answer.
        card(
          <>
            <ThemedText variant="heading" style={{ color: theme.colors.danger }}>
              {t('judge.strictWrong', { san: wrong.san })}
            </ThemedText>
            <ThemedText tone="textMuted">
              {hint >= 3 && current
                ? t('judge.strictAnswer', { san: current.move.san })
                : t('judge.strictTry')}
            </ThemedText>
          </>,
          theme.colors.danger,
        )
      ) : wrong ? (
        <VerdictCard
          verdict={wrong.verdict}
          san={wrong.san}
          courseSan={hint >= 3 ? current?.move.san : undefined}
          hideCourse={hint < 3}
        />
      ) : (
        card(
          <>
            <ThemedText variant="heading">
              {userTurn ? t('drill.find', { count: task?.ourMoves ?? 1 }) : t('line.opponentMove')}
            </ThemedText>
            <ThemedText tone="textMuted">
              {t('drill.side', {
                side: index.side === 'w' ? t('drill.white') : t('drill.black'),
              })}
            </ThemedText>
          </>,
        )
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {history.map((h, i) => (
          <ThemedText
            key={i}
            variant="label"
            style={{
              color: h.mine ? theme.colors.accent : theme.colors.textMuted,
              fontFamily: h.mine ? theme.typography.family.bold : theme.typography.family.medium,
            }}>
            {h.label}
          </ThemedText>
        ))}
      </View>
    </View>
  );

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
      <BackButton href="/openings" />
      <View style={{ flex: 1 }}>
        <ThemedText variant="caption" tone="textMuted">
          {meta.title.ru}
        </ThemedText>
        <ThemedText variant="heading">{t('drill.title')}</ThemedText>
      </View>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        <Chip icon={<Target color={theme.colors.success} size={14} />}>
          {score.solved}/{score.total}
        </Chip>
        <Chip icon={<Flame color={theme.colors.warning} size={14} />}>{score.streak}</Chip>
      </View>
    </View>
  );

  const board = (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      <EvalBar
        chances={evalScore ? winningChances(evalScore) : null}
        orientation={index.side}
        width={wide ? 26 : 22}
        label={evalScore ? formatScore(evalScore) : undefined}
      />
      <View style={{ flex: 1 }}>
        <Board
          pieces={pieces}
          orientation={index.side}
          lastMove={last ? { from: last.move.from, to: last.move.to } : null}
          check={game.checkedKingSquare ?? null}
          legalMoves={userTurn ? legalMoves : undefined}
          isPromotion={isPromotion}
          onMove={userTurn ? onMove : undefined}
          arrows={arrows}
          highlights={highlights}
          badges={badges}
          showCoordinates={settings.showCoordinates}
          showLegalMoves={settings.showLegalMoves}
          moveInput={settings.moveInput}
          autoQueen={settings.autoQueen}
          boardTheme={boardThemes[settings.boardTheme]}
          pieceSet={settings.pieceSet}
          disabled={!userTurn}
        />
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScrollView
        contentContainerStyle={
          wide
            ? {
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: theme.spacing.xl,
                padding: theme.spacing.xl,
                paddingTop: insets.top + theme.spacing.xl,
                maxWidth: 1280,
                width: '100%',
                alignSelf: 'center',
              }
            : { paddingBottom: theme.spacing.xxl }
        }>
        {wide ? (
          <>
            <View style={{ width: Math.max(320, Math.min(740, width * 0.55, height - 80)) }}>
              {board}
            </View>
            <View style={{ flex: 1, gap: theme.spacing.lg }}>
              {header}
              {panel}
            </View>
          </>
        ) : (
          <>
            <View
              style={{
                paddingTop: insets.top + theme.spacing.sm,
                paddingHorizontal: theme.spacing.lg,
                paddingBottom: theme.spacing.md,
              }}>
              {header}
            </View>
            <View style={{ width: '100%', maxWidth: 640, alignSelf: 'center' }}>{board}</View>
            <View
              style={{
                padding: theme.spacing.lg,
                width: '100%',
                maxWidth: 640,
                alignSelf: 'center',
              }}>
              {panel}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function Chip({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: theme.radii.pill,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.border,
      }}>
      {icon}
      <ThemedText variant="label">{children}</ThemedText>
    </View>
  );
}
