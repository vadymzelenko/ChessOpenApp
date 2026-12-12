import {
  ChessGame,
  bestOf,
  courseLevels,
  decodeMoveScore,
  formatScore,
  positionKey,
  winningChances,
  type Score,
  ratingFromAttempt,
  type Idea,
  type LineStep,
  type Square,
  type Stars,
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
  ChevronLeft,
  ChevronRight,
  Lightbulb,
  Microscope,
  PressableScale,
  RotateCcw,
  SegmentedControl,
  Swords,
  ThemedText,
  useTheme,
} from '@chess-open/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IdeaSheet } from '@/components/IdeaSheet';
import { RichComment } from '@/components/RichComment';
import { StarResult } from '@/components/StarResult';
import { equivalentAlternative } from '@/services/alternative';
import { analysisHref } from '@/services/analysisLink';
import { useHotkeys } from '@/hooks/useHotkeys';
import { usePack } from '@/hooks/usePack';
import { useScreenSize } from '@/hooks/useScreenWidth';
import { PACK_IDS, getPack } from '@/packs/registry';
import {
  moveFeedback,
  playSound,
  successFeedback,
  wrongFeedback,
  correctFeedback,
} from '@/services/feedback';
import { lineKey, lineStars, useProgress } from '@/store/progress';
import { useSettings } from '@/store/settings';

type Mode = 'study' | 'train';
type HintLevel = 0 | 1 | 2 | 3;
/** Feedback on the last move the user tried. */
type Note = { kind: 'wrong' } | { kind: 'alt'; san: string } | { kind: 'notThis' } | null;

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
/** Header + mode switch + action bar on phones (px, without safe-area insets). */
const PHONE_CHROME = 196;
/** The explanation panel never gets smaller than this on phones. */
const MIN_PANEL = 150;

const moveLabel = (s: LineStep) => {
  const n = Math.ceil(s.ply / 2);
  return s.ply % 2 === 1 ? `${n}. ${s.move.san}` : `${n}… ${s.move.san}`;
};

/** Static web export: pre-render a page for every line of every shipped pack. */
export function generateStaticParams(): { packId: string; lineId: string }[] {
  return PACK_IDS.flatMap((packId) =>
    [...(getPack(packId)?.lines.keys() ?? [])].map((lineId) => ({ packId, lineId })),
  );
}

/**
 * Level screen (ТЗ §6–7, modules 19–20, 24).
 *
 * Study: the opponent's moves play by themselves; on our move the course move
 * is shown (arrow + explanation) and has to be played on the board — one
 * concrete move per position, nothing else is accepted.
 * Training: play the line from memory for stars. A wrong move bounces back and
 * is not revealed; hints are opt-in. Any position opens in the live analyzer.
 */
export default function LineScreen() {
  const { packId, lineId } = useLocalSearchParams<{ packId: string; lineId: string }>();
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useScreenSize();
  const wide = width >= 860;
  const settings = useSettings();
  // Select actions only: they are stable, so effects depending on them do not loop.
  const gradeCard = useProgress((s) => s.gradeCard);
  const markStudied = useProgress((s) => s.markStudied);
  const finishRun = useProgress((s) => s.finishRun);
  const addXp = useProgress((s) => s.addXp);

  const index = usePack(packId);
  const indexed = index && lineId ? index.lines.get(lineId) : undefined;
  const steps = useMemo(() => indexed?.steps ?? [], [indexed]);

  const best = useProgress((s) => lineStars(s.lines[lineKey(packId ?? '', lineId ?? '')]));
  const studiedBefore = useProgress((s) => !!s.lines[lineKey(packId ?? '', lineId ?? '')]?.studied);
  // A level already studied opens straight in training (for the stars).
  const [mode, setMode] = useState<Mode>(() => (studiedBefore ? 'train' : 'study'));
  const [ply, setPly] = useState(0);
  const [idea, setIdea] = useState<Idea | null>(null);
  const [note, setNote] = useState<Note>(null);
  const [hints, setHints] = useState(0);
  const [runStars, setRunStars] = useState<Stars | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const [stepMistakes, setStepMistakes] = useState(0);
  const [hint, setHint] = useState<HintLevel>(0);
  // Study: «back» stops the automatic replies until the user moves forward again.
  const [paused, setPaused] = useState(false);
  const stepStart = useRef(0);

  const startFen = index?.startFen ?? START;
  const fen = ply === 0 ? startFen : (steps[ply - 1]?.move.fenAfter ?? startFen);
  const game = useMemo(() => new ChessGame(fen), [fen]);
  const pieces = useMemo(() => game.pieces(), [game]);
  const last = ply > 0 ? steps[ply - 1]! : null;
  const current = steps[ply]; // the move to be made next
  const atEnd = steps.length > 0 && ply >= steps.length;
  const finished = mode === 'train' && atEnd;
  const userTurn = !atEnd && !!current?.ours;

  const restart = useCallback((m: Mode) => {
    setMode(m);
    setPly(0);
    setMistakes(0);
    setStepMistakes(0);
    setHint(0);
    setHints(0);
    setRunStars(null);
    setNote(null);
    setPaused(false);
    stepStart.current = Date.now();
  }, []);

  /** A move makes `nextPly`; finishing a training run awards stars. */
  const advance = useCallback(
    (nextPly: number) => {
      setPly(nextPly);
      setHint(0);
      setStepMistakes(0);
      stepStart.current = Date.now();
      if (mode === 'train' && index && indexed && nextPly >= steps.length) {
        const stars = finishRun(index.pack.meta.id, indexed.line.id, mistakes, hints);
        setRunStars(stars);
        addXp(5 * stars);
        successFeedback();
      }
    },
    [mode, index, indexed, steps.length, mistakes, hints, finishRun, addXp],
  );

  // The opponent's replies are played automatically (both modes).
  useEffect(() => {
    if (atEnd || !current || current.ours || paused) return;
    const id = setTimeout(
      () => {
        moveFeedback(current.move);
        advance(ply + 1);
      },
      Math.max(450, theme.durations.move + 350),
    );
    return () => clearTimeout(id);
  }, [atEnd, current, ply, paused, advance, theme.durations.move]);

  // Study: reaching the end marks the line as studied.
  useEffect(() => {
    if (mode === 'study' && index && indexed && atEnd) {
      markStudied(index.pack.meta.id, indexed.line.id);
    }
  }, [mode, atEnd, index, indexed, markStudied]);

  const legalMoves = useCallback(
    (from: Square) => (userTurn ? game.destinations(from) : []),
    [userTurn, game],
  );
  const isPromotion = useCallback((from: Square, to: Square) => game.isPromotion(from, to), [game]);

  const onMove = (m: BoardMove) => {
    if (!current || !index || !userTurn) return false;
    const exp = current.move;
    const ok =
      m.from === exp.from && m.to === exp.to && (m.promotion ?? 'q') === (exp.promotion ?? 'q');
    setPaused(false);
    if (!ok) {
      if (mode === 'study') {
        // Only the shown move is taught here.
        playSound('move');
        setNote({ kind: 'notThis' });
        return false;
      }
      const alt = equivalentAlternative(index, current, m);
      if (alt) {
        // As strong as the course move: no penalty, but the course move is the one to learn.
        playSound('move');
        setNote({ kind: 'alt', san: alt.mine });
        return false;
      }
      wrongFeedback();
      setMistakes((n) => n + 1);
      setStepMistakes((n) => n + 1);
      setNote({ kind: 'wrong' });
      return false;
    }
    if (mode === 'train') {
      const rating = ratingFromAttempt({
        mistakes: stepMistakes,
        hintLevel: hint,
        fast: Date.now() - stepStart.current < 4000,
      });
      gradeCard(index.pack.meta.id, current.keyBefore, rating);
    }
    moveFeedback(exp);
    correctFeedback();
    setNote(null);
    advance(ply + 1);
    return true;
  };

  /** Study: step back to our previous move (the replies stay paused). */
  const back = () => {
    let p = ply - 1;
    while (p > 0 && !steps[p]?.ours) p--;
    if (p < 0) return;
    playSound('move');
    setNote(null);
    setPaused(true);
    setPly(Math.max(0, p));
  };
  /** Study: play the shown move for the user. */
  const playShown = () => {
    if (!current) return;
    setPaused(false);
    setNote(null);
    moveFeedback(current.move);
    advance(ply + 1);
  };
  useHotkeys({
    ArrowLeft: () => mode === 'study' && back(),
    ArrowRight: () => mode === 'study' && (userTurn ? playShown() : setPaused(false)),
  });

  if (!index || !indexed) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.colors.background,
        }}>
        <ThemedText>{t('course.notFound')}</ThemedText>
      </View>
    );
  }

  const c = theme.colors;
  const levels = courseLevels(index);
  const levelNo = levels.findIndex((l) => l.lineId === indexed.line.id);
  const nextLevel = levelNo >= 0 ? levels[levelNo + 1] : undefined;
  const ourTotal = steps.filter((s) => s.ours).length;
  const doneOurs = steps.slice(0, ply).filter((s) => s.ours).length;
  const openAnalysis = () =>
    router.push(
      analysisHref({
        startFen,
        moves: steps.slice(0, ply).map((s) => s.move.uci),
        orientation: index.side,
      }),
    );

  // --- evaluation of the shown position (pre-computed engine scores) -----------------
  const scoreAt = (): Score | undefined => {
    const moveEvals = index.pack.moveEvals;
    const key = positionKey(fen);
    const turn = fen.split(' ')[1] === 'b' ? 'b' : 'w';
    if (turn === index.side) {
      const s = bestOf(moveEvals[key], turn);
      if (s) return s;
    } else if (last?.ours) {
      const v = moveEvals[last.keyBefore]?.[last.move.uci];
      if (v !== undefined) return decodeMoveScore(v);
    }
    return index.pack.evals[key];
  };
  const score = scoreAt();

  // --- board drawings ----------------------------------------------------------------
  const arrows: BoardArrow[] = [];
  const highlights: BoardHighlight[] = [];
  const badges: BoardBadge[] = [];
  if (mode === 'study' && userTurn && current) {
    // The move to learn: its own arrow plus the course drawings for it.
    for (const a of current.annotation?.arrows ?? []) {
      if (a.from !== current.move.from || a.to !== current.move.to) arrows.push(a);
    }
    highlights.push(...(current.annotation?.highlights ?? []));
    arrows.push({ from: current.move.from, to: current.move.to, color: 'green' });
  }
  if (mode === 'train' && userTurn && current) {
    if (hint >= 1) highlights.push({ square: current.move.from, color: 'green' });
    if (hint >= 3) arrows.push({ from: current.move.from, to: current.move.to, color: 'green' });
  }
  if (last?.ours) badges.push({ square: last.move.to, kind: 'best' });
  else if (last?.annotation?.trap && mode === 'study') {
    badges.push({ square: last.move.to, kind: 'blunder' });
  }

  const ideaChips = (ids: readonly string[] | undefined) => {
    const list = (ids ?? []).map((id) => index.ideas.get(id)).filter((x): x is Idea => !!x);
    if (!list.length) return null;
    return (
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs }}>
        {list.map((i) => (
          <PressableScale
            key={i.id}
            accessibilityRole="button"
            accessibilityLabel={i.title.ru}
            onPress={() => setIdea(i)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: theme.spacing.md,
              paddingVertical: 6,
              borderRadius: theme.radii.pill,
              backgroundColor: `${c.verified}22`,
            }}>
            <Lightbulb color={c.verified} size={16} />
            <ThemedText variant="label" style={{ color: c.verified }}>
              {i.title.ru}
            </ThemedText>
          </PressableScale>
        ))}
      </View>
    );
  };

  const noteLine =
    note && userTurn ? (
      <ThemedText
        variant="label"
        style={{ color: note.kind === 'wrong' ? c.danger : c.warning }}
        accessibilityLiveRegion="polite">
        {note.kind === 'wrong'
          ? t('line.wrongTry')
          : note.kind === 'alt'
            ? t('line.altTry', { san: note.san })
            : t('line.onlyThis', { san: current?.move.san ?? '' })}
      </ThemedText>
    ) : null;

  /** Small line «Соперник: e5 — comment» shown above our move in study. */
  const opponentLine =
    last && !last.ours ? (
      <View style={{ gap: 2 }}>
        <ThemedText variant="caption" tone="textMuted">
          {t('line.opponentPlayed', { move: moveLabel(last) })}
          {last.annotation?.trap ? ` · ${t('line.trap')}` : ''}
        </ThemedText>
        {last.annotation?.comment ? <RichComment text={last.annotation.comment.ru} muted /> : null}
      </View>
    ) : null;

  // --- the panel under the board --------------------------------------------------------
  let panel: ReactNode;
  if (finished) {
    panel = (
      <StarResult
        stars={runStars ?? 1}
        best={best}
        mistakes={mistakes}
        hints={hints}
        onAgain={() => restart('train')}
        onNext={
          nextLevel
            ? () => router.replace(`/line/${index.pack.meta.id}/${nextLevel.lineId}`)
            : undefined
        }
        onMap={() => (router.canGoBack() ? router.back() : router.replace('/openings'))}
      />
    );
  } else if (mode === 'study') {
    panel = atEnd ? (
      <>
        <ThemedText variant="heading">{t('line.studyDone')}</ThemedText>
        {last?.annotation?.comment ? <RichComment text={last.annotation.comment.ru} /> : null}
        <ThemedText tone="textMuted">{t('line.studyDoneHint')}</ThemedText>
      </>
    ) : userTurn && current ? (
      <>
        {opponentLine}
        <ThemedText variant="heading">
          {t('line.playThis', { move: moveLabel(current) })}
        </ThemedText>
        <RichComment text={current.annotation?.comment?.ru ?? t('line.noComment')} />
        {ideaChips(current.annotation?.ideas)}
        {noteLine}
      </>
    ) : (
      <>
        {ply === 0 ? (
          <RichComment text={indexed.chapter.description?.ru ?? indexed.line.title.ru} />
        ) : null}
        {opponentLine}
        <ThemedText tone="textMuted">{t('line.opponentMove')}</ThemedText>
      </>
    );
  } else {
    panel = (
      <>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <View
            style={{
              width: 10,
              height: 10,
              borderRadius: 5,
              backgroundColor: userTurn ? c.accent : c.textMuted,
            }}
          />
          <ThemedText variant="heading" style={{ flex: 1 }}>
            {userTurn ? t('line.yourMove') : t('line.opponentMove')}
          </ThemedText>
          {mistakes ? (
            <ThemedText variant="label" tone="danger">
              {t('line.mistakes', { count: mistakes })}
            </ThemedText>
          ) : null}
        </View>
        {noteLine}
        {userTurn && current && hint >= 2 ? (
          <RichComment text={current.annotation?.comment?.ru ?? t('line.noComment')} />
        ) : null}
        {userTurn && current && hint >= 2 ? ideaChips(current.annotation?.ideas) : null}
        {userTurn && current && hint >= 3 ? (
          <ThemedText variant="label" tone="accent">
            {t('line.correctWas', { san: current.move.san })}
          </ThemedText>
        ) : null}
        {userTurn && !note && hint === 0 ? (
          <ThemedText tone="textMuted">{t('line.trainHint')}</ThemedText>
        ) : null}
      </>
    );
  }

  // --- action bar: always at the bottom, never moves ------------------------------------
  const actions =
    mode === 'study' ? (
      atEnd ? (
        <>
          <Button
            icon={RotateCcw}
            accessibilityLabel={t('line.again')}
            onPress={() => restart('study')}
          />
          <Button
            grow
            variant="primary"
            icon={Swords}
            label={t('levels.playForStars')}
            onPress={() => restart('train')}
          />
        </>
      ) : (
        <>
          <Button
            icon={ChevronLeft}
            accessibilityLabel={t('line.prev')}
            onPress={back}
            disabled={ply === 0}
          />
          <Button
            grow
            variant={userTurn ? 'secondary' : 'primary'}
            icon={ChevronRight}
            label={userTurn ? t('line.playForMe') : t('line.next')}
            onPress={() => (userTurn ? playShown() : setPaused(false))}
            disabled={!userTurn && !paused}
          />
        </>
      )
    ) : finished ? null : (
      <>
        <Button
          grow
          icon={Lightbulb}
          label={
            hint === 0
              ? t('line.hint')
              : hint === 1
                ? t('line.hint2')
                : hint === 2
                  ? t('line.hint3')
                  : t('line.hint')
          }
          onPress={() => {
            if (hint === 0) setHints((n) => n + 1);
            setHint((h) => Math.min(3, h + 1) as HintLevel);
          }}
          disabled={!userTurn || hint >= 3}
        />
        <Button
          icon={RotateCcw}
          accessibilityLabel={t('line.again')}
          onPress={() => restart('train')}
        />
      </>
    );

  // --- layout ----------------------------------------------------------------------------
  const progressBar = (
    <View
      style={{ height: 4, borderRadius: 2, backgroundColor: c.surfaceRaised, overflow: 'hidden' }}>
      <View
        style={{
          width: `${ourTotal ? Math.round((doneOurs / ourTotal) * 100) : 0}%`,
          height: 4,
          backgroundColor: c.accent,
        }}
      />
    </View>
  );

  const header = (
    <View style={{ gap: theme.spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={t('course.back')}
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/openings'))}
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
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}>
            <ThemedText
              variant="caption"
              tone="textMuted"
              numberOfLines={1}
              style={{ flexShrink: 1 }}>
              {levelNo >= 0 ? t('levels.level', { n: levelNo + 1 }) : indexed.chapter.title.ru}
              {` · ${t('line.progress', { done: doneOurs, total: ourTotal })}`}
            </ThemedText>
          </View>
          <ThemedText variant="heading" numberOfLines={1} style={{ fontSize: 17 }}>
            {indexed.line.title.ru}
          </ThemedText>
        </View>
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={t('line.analyse')}
          onPress={openAnalysis}
          style={{
            height: 40,
            paddingHorizontal: theme.spacing.md,
            borderRadius: 20,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: c.surface,
          }}>
          <Microscope color={c.accent} size={18} />
          {width >= 380 ? (
            <ThemedText variant="label" style={{ fontSize: 13 }}>
              {t('line.analyse')}
            </ThemedText>
          ) : null}
        </PressableScale>
      </View>
      <SegmentedControl
        accessibilityLabel="mode"
        options={[
          { value: 'study', label: t('line.study') },
          { value: 'train', label: t('line.train') },
        ]}
        value={mode}
        onChange={(m) => restart(m)}
      />
      {progressBar}
    </View>
  );

  const barW = wide ? 26 : 22;
  const boardOnly = (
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
  );
  const board = (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      <EvalBar
        chances={score ? winningChances(score) : null}
        label={score ? formatScore(score) : undefined}
        orientation={index.side}
        width={barW}
      />
      <View style={{ flex: 1 }}>{boardOnly}</View>
    </View>
  );

  const panelBox = (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ padding: theme.spacing.lg, gap: theme.spacing.sm }}
      showsVerticalScrollIndicator={false}>
      {panel}
    </ScrollView>
  );
  const actionBar = actions ? (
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
      {actions}
    </View>
  ) : null;

  if (wide) {
    const boardSize = Math.max(320, Math.min(760, width * 0.55, height - 48));
    return (
      <View
        style={{
          flex: 1,
          flexDirection: 'row',
          gap: theme.spacing.xl,
          padding: theme.spacing.xl,
          paddingTop: insets.top + theme.spacing.xl,
          backgroundColor: c.background,
          maxWidth: 1320,
          width: '100%',
          alignSelf: 'center',
        }}>
        <View style={{ width: boardSize + barW + 4 }}>{board}</View>
        <View style={{ flex: 1, gap: theme.spacing.md, maxHeight: boardSize + 8 }}>
          {header}
          <View
            style={{
              flex: 1,
              borderRadius: theme.radii.xl,
              backgroundColor: c.surface,
              borderWidth: 1,
              borderColor: c.border,
              overflow: 'hidden',
            }}>
            {panelBox}
            {actions ? (
              <View
                style={{
                  flexDirection: 'row',
                  gap: theme.spacing.sm,
                  padding: theme.spacing.md,
                  borderTopWidth: 1,
                  borderTopColor: c.border,
                }}>
                {actions}
              </View>
            ) : null}
          </View>
        </View>
        <IdeaSheet idea={idea} onClose={() => setIdea(null)} />
      </View>
    );
  }

  // Phone: everything fits one screen — no page scrolling; only long text scrolls.
  const boardSize = Math.floor(
    Math.max(
      220,
      Math.min(width - 8, 640, height - insets.top - insets.bottom - PHONE_CHROME - MIN_PANEL),
    ),
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <View
        style={{
          paddingTop: insets.top + theme.spacing.sm,
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: theme.spacing.sm,
        }}>
        {header}
      </View>
      <View style={{ width: boardSize, alignSelf: 'center' }}>{board}</View>
      {panelBox}
      {actionBar}
      <IdeaSheet idea={idea} onClose={() => setIdea(null)} />
    </View>
  );
}
