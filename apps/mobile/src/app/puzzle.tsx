import {
  ChessGame,
  judgeTacticMove,
  parseUci,
  pickTactic,
  TACTIC_FILTERS,
  type Color,
  type Square,
  type Tactic,
  type TacticFilterId,
} from '@chess-open/core';
import {
  type BoardArrow,
  type BoardHighlight,
  type BoardMove,
  Button,
  ChevronLeft,
  ChevronRight,
  Eye,
  Lightbulb,
  Microscope,
  PressableScale,
  ThemedText,
  useTheme,
} from '@chess-open/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TrainingBoard } from '@/components/TrainingBoard';
import { useScreenSize } from '@/hooks/useScreenWidth';
import { analysisHref } from '@/services/analysisLink';
import {
  correctFeedback,
  loseFeedback,
  moveFeedback,
  successFeedback,
  wrongFeedback,
} from '@/services/feedback';
import { useProgress } from '@/store/progress';
import { allTactics } from '@/tactics/data';

const PHONE_CHROME = 160;
const MIN_PANEL = 150;
/** Pause before the opponent's move so the user sees what happened. */
const OPPONENT_DELAY = 550;

type Phase = 'intro' | 'user' | 'reply' | 'solved' | 'failed';

/** Themes worth explaining after the task (most specific first). */
const EXPLAINED = [
  'mateIn1',
  'mateIn2',
  'mateIn3',
  'backRankMate',
  'fork',
  'pin',
  'skewer',
  'discoveredAttack',
  'discoveredCheck',
  'doubleCheck',
  'sacrifice',
  'deflection',
  'attraction',
  'hangingPiece',
  'trappedPiece',
  'capturingDefender',
  'intermezzo',
  'clearance',
  'quietMove',
  'defensiveMove',
  'zugzwang',
  'promotion',
  'advancedPawn',
  'kingsideAttack',
  'exposedKing',
];

/**
 * «Find the best move»: real positions from games (Lichess puzzle database),
 * picked near the user's rating. The opponent's last move is played first,
 * then the user finds the whole combination.
 */
export default function PuzzleScreen() {
  const { f } = useLocalSearchParams<{ f?: string }>();
  const filter: TacticFilterId = TACTIC_FILTERS.some((x) => x.id === f)
    ? (f as TacticFilterId)
    : 'all';
  const { t } = useTranslation();
  const theme = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const { width, height } = useScreenSize();
  const stats = useProgress((s) => s.tactics);
  const recordTactic = useProgress((s) => s.recordTactic);

  const [task, setTask] = useState<Tactic | null>(null);
  const [fen, setFen] = useState<string>('');
  const [ply, setPly] = useState(0);
  const [phase, setPhase] = useState<Phase>('intro');
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [hint, setHint] = useState<0 | 1 | 2>(0);
  const [delta, setDelta] = useState<number | null>(null);
  const [wrongFlash, setWrongFlash] = useState(false);
  const [empty, setEmpty] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const game = useMemo(() => (fen ? new ChessGame(fen) : null), [fen]);
  const pieces = useMemo(() => game?.pieces() ?? [], [game]);
  const user: Color = task ? (task.fen.split(' ')[1] === 'w' ? 'b' : 'w') : 'w';

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  /** Plays `moves[i]` on `from` and returns the new FEN. */
  const applyMove = (from: string, uci: string) => {
    const rec = new ChessGame(from).play(parseUci(uci));
    if (!rec) return null;
    moveFeedback(rec);
    setLastMove({ from: rec.from, to: rec.to });
    return rec.fenAfter;
  };

  const next = useCallback(() => {
    clear();
    const st = useProgress.getState().tactics;
    const picked = pickTactic(allTactics(), st.rating, new Set(st.seen), filter, Math.random);
    if (!picked) {
      setEmpty(true);
      return;
    }
    setTask(picked);
    setFen(picked.fen);
    setPly(0);
    setLastMove(null);
    setHint(0);
    setDelta(null);
    setWrongFlash(false);
    setPhase('intro');
    // The opponent's move that created the task.
    timer.current = setTimeout(() => {
      const after = applyMove(picked.fen, picked.moves[0]!);
      if (after) setFen(after);
      setPly(1);
      setPhase('user');
    }, OPPONENT_DELAY);
  }, [filter]);

  useEffect(() => {
    // Picking the first task needs the persisted progress, which only exists on the client.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    next();
    return clear;
  }, [next]);

  const finish = (solved: boolean) => {
    if (!task) return;
    // A task solved with the hint's arrow is not rated.
    const d = recordTactic(task.id, solved, task.rating, hint < 2);
    setDelta(d);
    setPhase(solved ? 'solved' : 'failed');
    if (solved) successFeedback();
    else loseFeedback();
  };

  const onMove = (m: BoardMove) => {
    if (phase !== 'user' || !task || !fen) return false;
    const rec = new ChessGame(fen).play({ from: m.from, to: m.to, promotion: m.promotion });
    if (!rec) return false;
    const verdict = judgeTacticMove(task, fen, ply, rec.uci);
    if (verdict === 'wrong') {
      wrongFeedback();
      setWrongFlash(true);
      finish(false);
      return false;
    }
    moveFeedback(rec);
    setFen(rec.fenAfter);
    setLastMove({ from: rec.from, to: rec.to });
    setHint(0);
    if (verdict === 'solved') {
      finish(true);
      return true;
    }
    correctFeedback();
    setPhase('reply');
    const replyPly = ply + 1;
    timer.current = setTimeout(() => {
      const after = applyMove(rec.fenAfter, task.moves[replyPly]!);
      if (after) setFen(after);
      setPly(replyPly + 1);
      setPhase('user');
    }, OPPONENT_DELAY);
    return true;
  };

  /** After a miss: play the rest of the solution move by move. */
  const showSolution = () => {
    if (!task || phase !== 'failed') return;
    clear();
    let cur = fen;
    let i = ply;
    const step = () => {
      if (i >= task.moves.length) return;
      const after = applyMove(cur, task.moves[i]!);
      if (!after) return;
      cur = after;
      setFen(after);
      i += 1;
      setPly(i);
      timer.current = setTimeout(step, 700);
    };
    step();
  };

  const expected = task && phase === 'user' ? task.moves[ply] : undefined;
  const highlights: BoardHighlight[] =
    expected && hint >= 1 ? [{ square: parseUci(expected).from, color: 'green' }] : [];
  const arrows: BoardArrow[] =
    expected && hint >= 2
      ? [{ from: parseUci(expected).from, to: parseUci(expected).to, color: 'green' }]
      : [];

  const boardSize = Math.floor(
    Math.max(
      220,
      Math.min(width - 16, 640, height - insets.top - insets.bottom - PHONE_CHROME - MIN_PANEL),
    ),
  );

  const explained = task ? EXPLAINED.filter((th) => task.themes.includes(th)).slice(0, 2) : [];
  const userMovesTotal = task ? Math.floor(task.moves.length / 2) : 0;
  const userMovesDone = Math.floor(ply / 2);

  const title =
    phase === 'solved'
      ? t('tactics.solved')
      : phase === 'failed'
        ? t('tactics.failed')
        : phase === 'intro'
          ? t('tactics.watch')
          : t(user === 'w' ? 'tactics.findWhite' : 'tactics.findBlack');

  const exit = () => (router.canGoBack() ? router.back() : router.replace('/tactics'));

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
            width: 36,
            height: 36,
            borderRadius: theme.radii.md,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 1,
            borderColor: c.border,
          }}>
          <ChevronLeft color={c.text} size={20} />
        </PressableScale>
        <View style={{ flex: 1 }}>
          <ThemedText variant="caption" tone="textMuted" numberOfLines={1}>
            {t(`tactics.filters.${filter}`)}
            {task ? ` · ${t('tactics.taskRating', { rating: task.rating })}` : ''}
          </ThemedText>
          <ThemedText variant="heading" numberOfLines={1} style={{ fontSize: 17 }}>
            {t('tactics.yourRating', { rating: stats.rating })}
          </ThemedText>
        </View>
        {stats.streak > 1 ? (
          <ThemedText variant="label" tone="textMuted">
            {t('tactics.streak', { count: stats.streak })}
          </ThemedText>
        ) : null}
      </View>

      {empty ? (
        <View style={{ padding: theme.spacing.xl, gap: theme.spacing.md }}>
          <ThemedText variant="heading">{t('tactics.allDone')}</ThemedText>
          <Button label={t('course.back')} onPress={exit} />
        </View>
      ) : (
        <>
          <View style={{ width: boardSize, alignSelf: 'center' }}>
            <TrainingBoard
              pieces={pieces}
              orientation={user}
              lastMove={lastMove}
              check={game?.checkedKingSquare ?? null}
              interactive={phase === 'user'}
              legalMoves={(from) => game?.destinations(from) ?? []}
              isPromotion={(from, to) => game?.isPromotion(from, to) ?? false}
              onMove={onMove}
              arrows={arrows}
              highlights={highlights}
            />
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
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: theme.spacing.sm }}>
              <ThemedText
                variant="heading"
                tone={phase === 'solved' ? 'success' : phase === 'failed' ? 'danger' : undefined}
                style={{ fontSize: 18, flex: 1 }}>
                {title}
              </ThemedText>
              {delta !== null && delta !== 0 ? (
                <ThemedText
                  variant="label"
                  tone={delta > 0 ? 'success' : 'danger'}
                  style={{ fontVariant: ['tabular-nums'] }}>
                  {delta > 0 ? `+${delta}` : String(delta)}
                </ThemedText>
              ) : null}
            </View>
            {phase === 'user' || phase === 'reply' ? (
              <ThemedText tone="textMuted">
                {userMovesTotal > 1
                  ? t('tactics.moveOf', { n: userMovesDone + 1, total: userMovesTotal })
                  : t('tactics.oneMove')}
              </ThemedText>
            ) : null}
            {phase === 'failed' && wrongFlash ? (
              <ThemedText tone="textMuted">{t('tactics.failedHint')}</ThemedText>
            ) : null}
            {(phase === 'solved' || phase === 'failed') && explained.length > 0 ? (
              <View style={{ gap: theme.spacing.xs, marginTop: theme.spacing.xs }}>
                {explained.map((th) => (
                  <View
                    key={th}
                    style={{
                      padding: theme.spacing.md,
                      borderRadius: theme.radii.md,
                      borderWidth: 1,
                      borderColor: c.border,
                      gap: 2,
                    }}>
                    <ThemedText variant="label">{t(`tactics.themes.${th}.title`)}</ThemedText>
                    <ThemedText variant="caption" tone="textMuted">
                      {t(`tactics.themes.${th}.text`)}
                    </ThemedText>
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
              backgroundColor: c.background,
            }}>
            {phase === 'solved' || phase === 'failed' ? (
              <>
                {phase === 'failed' ? (
                  <Button
                    icon={Eye}
                    accessibilityLabel={t('tactics.solution')}
                    onPress={showSolution}
                  />
                ) : null}
                <Button
                  icon={Microscope}
                  accessibilityLabel={t('line.analyse')}
                  onPress={() =>
                    task &&
                    router.push(analysisHref({ startFen: fen, moves: [], orientation: user }))
                  }
                />
                <Button
                  grow
                  variant="primary"
                  icon={ChevronRight}
                  label={t('tactics.next')}
                  onPress={next}
                />
              </>
            ) : (
              <Button
                grow
                icon={Lightbulb}
                label={hint === 0 ? t('tactics.hintPiece') : t('tactics.hintMove')}
                onPress={() => setHint((h) => (h < 2 ? ((h + 1) as 1 | 2) : h))}
                disabled={phase !== 'user' || hint >= 2}
              />
            )}
          </View>
        </>
      )}
    </View>
  );
}
