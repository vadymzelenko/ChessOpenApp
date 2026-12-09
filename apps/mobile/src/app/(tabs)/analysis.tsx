import {
  ChessGame,
  START_FEN,
  classifyMove,
  formatScore,
  importGameText,
  moveAccuracy,
  positionKey,
  pvToSan,
  toWhitePov,
  winningChances,
  type MoveGrade,
  type MoveRecord,
  type Score,
  type Square,
  type UciInfo,
} from '@chess-open/core';
import {
  badgeStyles,
  Board,
  type BoardArrow,
  type BoardBadge,
  type BoardMove,
  boardThemes,
  BookOpen,
  Button,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ClipboardCopy,
  ClipboardPaste,
  Cpu,
  EvalBar,
  FlipVertical2,
  Microscope,
  PressableScale,
  RotateCcw,
  ThemedText,
  useTheme,
} from '@chess-open/ui';
import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useHotkeys } from '@/hooks/useHotkeys';
import { useScreenSize } from '@/hooks/useScreenWidth';
import { PACK_IDS, getPack } from '@/packs/registry';
import { engine, engineAvailable as engineSupported } from '@/services/engine';
import { evaluate } from '@/services/engineCore';
import { moveFeedback } from '@/services/feedback';
import { useSettings } from '@/store/settings';

const LIVE_DEPTH = 18;
const noopSubscribe = () => () => {};
const GAME_DEPTH = 12;

interface Live {
  fen: string;
  depth: number;
  score: Score;
  line: string[];
  best?: string;
}

/** Engine result for a position of the game (White's view). */
interface PosEval {
  score: Score;
  best?: string;
}

/** Which course knows this position (our move there), if any. */
function courseOf(fen: string): { pack: string; san: string } | null {
  const key = positionKey(fen);
  for (const id of PACK_IDS) {
    const p = getPack(id);
    const step = p?.linesByPosition.get(key);
    const ours = p?.ourMoves.get(key);
    if (step && ours) return { pack: p!.pack.meta.title.ru, san: ours };
  }
  return null;
}

/**
 * Game analyzer with a real engine (Stockfish 19 WASM — a Web Worker on the
 * site, a hidden WebView in the app): play or paste a game, see the live
 * evaluation and best line, and analyse every move of the game.
 */
export default function AnalysisScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useScreenSize();
  const wide = width >= 860;
  const settings = useSettings();
  // Hydration-safe: «no engine» in the pre-rendered page, the real answer after.
  const engineAvailable = useSyncExternalStore(
    noopSubscribe,
    () => engineSupported,
    () => false,
  );

  const [startFen, setStartFen] = useState(START_FEN);
  const [moves, setMoves] = useState<MoveRecord[]>([]);
  const [cursor, setCursor] = useState(0);
  const [orientation, setOrientation] = useState<'w' | 'b'>('w');
  const [engineOn, setEngineOn] = useState(true);
  const [live, setLive] = useState<Live | null>(null);
  const [evals, setEvals] = useState<Record<number, PosEval>>({});
  const [progress, setProgress] = useState<number | null>(null);
  const [pasting, setPasting] = useState(false);
  const [text, setText] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const runId = useRef(0);
  // Opened from a level («Анализ»): /analyze?fen=…&moves=e2e4 e7e5&side=b
  const params = useLocalSearchParams<{ fen?: string; moves?: string; side?: string }>();
  const standalone = !!params.side;

  const fen = cursor === 0 ? startFen : moves[cursor - 1]!.fenAfter;
  const game = useMemo(() => new ChessGame(fen), [fen]);
  const pieces = useMemo(() => game.pieces(), [game]);
  const last = cursor > 0 ? moves[cursor - 1] : undefined;
  const analysing = progress !== null;

  // Live analysis of the shown position.
  useEffect(() => {
    if (!engineOn || !engineAvailable || analysing || game.status !== 'playing') return;
    const turn = game.turn;
    return engine.analyse(fen, {
      depth: LIVE_DEPTH,
      onInfo: (info: UciInfo) => {
        if (info.multipv !== 1) return;
        const s = toWhitePov({ cp: info.cp, mate: info.mate }, turn);
        setLive({
          fen,
          depth: info.depth,
          score: s.mate !== undefined ? { mate: s.mate } : { cp: s.cp ?? 0 },
          line: pvToSan(fen, info.pv, 10),
          best: info.pv[0],
        });
      },
    });
  }, [fen, engineOn, analysing, game, engineAvailable]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 1800);
    return () => clearTimeout(id);
  }, [toast]);

  const shownLive = live && live.fen === fen ? live : null;
  const posEval = evals[cursor];
  const score = shownLive?.score ?? posEval?.score;

  // --- game analysis: grades and accuracy ----------------------------------------------
  const grades = useMemo(() => {
    const out: Record<number, MoveGrade> = {};
    for (let i = 1; i <= moves.length; i++) {
      const before = evals[i - 1];
      const after = evals[i];
      if (!before || !after) continue;
      const mover = moves[i - 1]!.color;
      out[i] = classifyMove(before.score, after.score, mover, before.best === moves[i - 1]!.uci);
    }
    return out;
  }, [evals, moves]);
  const accuracy = useMemo(() => {
    const acc = { w: [] as number[], b: [] as number[] };
    for (let i = 1; i <= moves.length; i++) {
      const before = evals[i - 1];
      const after = evals[i];
      if (!before || !after) continue;
      const mover = moves[i - 1]!.color;
      acc[mover].push(moveAccuracy(before.score, after.score, mover));
    }
    const avg = (a: number[]) =>
      a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : null;
    return { w: avg(acc.w), b: avg(acc.b) };
  }, [evals, moves]);

  const analyseGame = async () => {
    if (!engineAvailable || !moves.length) return;
    const id = ++runId.current;
    setEvals({});
    setProgress(0);
    const fens = [startFen, ...moves.map((m) => m.fenAfter)];
    const out: Record<number, PosEval> = {};
    for (let i = 0; i < fens.length; i++) {
      if (runId.current !== id) return;
      const f = fens[i]!;
      const g = new ChessGame(f);
      if (g.status === 'checkmate') {
        // The side to move is mated.
        out[i] = { score: { mate: g.turn === 'w' ? -1 : 1 } };
      } else if (g.status !== 'playing') {
        out[i] = { score: { cp: 0 } };
      } else {
        const info = await evaluate(engine, f, GAME_DEPTH);
        if (info) {
          const s = toWhitePov({ cp: info.cp, mate: info.mate }, g.turn);
          out[i] = {
            score: s.mate !== undefined ? { mate: s.mate } : { cp: s.cp ?? 0 },
            best: info.pv[0],
          };
        }
      }
      if (runId.current !== id) return;
      setEvals({ ...out });
      setProgress((i + 1) / fens.length);
    }
    setProgress(null);
  };
  const stopAnalysis = () => {
    runId.current++;
    setProgress(null);
  };

  // --- moves ---------------------------------------------------------------------------
  const onMove = (m: BoardMove) => {
    const g = new ChessGame(fen);
    const rec = g.play({ from: m.from, to: m.to, promotion: m.promotion });
    if (!rec) return false;
    moveFeedback(rec);
    const same = moves[cursor];
    if (same && same.uci === rec.uci) {
      setCursor(cursor + 1);
      return true;
    }
    // A new move from the middle of the game replaces the rest of it.
    stopAnalysis();
    setMoves([...moves.slice(0, cursor), rec]);
    setEvals((e) => Object.fromEntries(Object.entries(e).filter(([k]) => Number(k) <= cursor)));
    setCursor(cursor + 1);
    return true;
  };
  const go = (n: number) => setCursor(Math.max(0, Math.min(moves.length, n)));
  useHotkeys({
    ArrowLeft: () => go(cursor - 1),
    ArrowRight: () => go(cursor + 1),
    Home: () => go(0),
    End: () => go(moves.length),
  });

  const loadText = (value: string) => {
    const r = importGameText(value);
    if (!r) {
      setToast(t('analysis2.badText'));
      return;
    }
    stopAnalysis();
    const g = new ChessGame(r.startFen);
    const recs: MoveRecord[] = [];
    for (const san of r.moves) {
      const rec = g.play(san);
      if (rec) recs.push(rec);
    }
    setStartFen(r.startFen);
    setMoves(recs);
    setEvals({});
    setCursor(recs.length);
    setOrientation(new ChessGame(r.startFen).turn === 'b' && !recs.length ? 'b' : 'w');
    setPasting(false);
    setText('');
  };
  useEffect(() => {
    if (!params.side) return;
    const from = params.fen || START_FEN;
    const g = new ChessGame(from);
    const recs: MoveRecord[] = [];
    for (const uci of (params.moves ?? '').split(' ').filter(Boolean)) {
      const rec = g.play({
        from: uci.slice(0, 2) as Square,
        to: uci.slice(2, 4) as Square,
        promotion: (uci[4] as 'q' | 'r' | 'b' | 'n' | undefined) ?? undefined,
      });
      if (!rec) break;
      recs.push(rec);
    }
    runId.current++;
    // Loading the linked position after hydration (the pre-rendered page has no params),
    // so it has to happen in an effect.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setProgress(null);
    setStartFen(from);
    setMoves(recs);
    setEvals({});
    setCursor(recs.length);
    setOrientation(params.side === 'b' ? 'b' : 'w');
  }, [params.fen, params.moves, params.side]);

  const reset = () => {
    stopAnalysis();
    setStartFen(START_FEN);
    setMoves([]);
    setEvals({});
    setCursor(0);
  };
  const pgn = () => {
    const head = startFen !== START_FEN ? `[SetUp "1"]\n[FEN "${startFen}"]\n\n` : '';
    const first = new ChessGame(startFen);
    let no = Number(startFen.split(' ')[5] ?? 1);
    let white = first.turn === 'w';
    const parts: string[] = [];
    moves.forEach((m, i) => {
      if (white) parts.push(`${no}. ${m.san}`);
      else parts.push(i === 0 ? `${no}... ${m.san}` : m.san);
      if (!white) no++;
      white = !white;
    });
    return `${head}${parts.join(' ')} *\n`;
  };
  const copy = async (value: string) => {
    await Clipboard.setStringAsync(value);
    setToast(t('judge.copied'));
  };

  // --- board drawings ------------------------------------------------------------------
  const arrows: BoardArrow[] = [];
  const bestUci = shownLive?.best ?? posEval?.best;
  if (engineOn && bestUci) {
    arrows.push({
      from: bestUci.slice(0, 2) as Square,
      to: bestUci.slice(2, 4) as Square,
      color: 'blue',
    });
  }
  const badges: BoardBadge[] = [];
  if (last && grades[cursor]) badges.push({ square: last.to, kind: grades[cursor]! });
  const book = courseOf(fen);

  const card = (children: ReactNode) => (
    <View
      style={{
        padding: theme.spacing.lg,
        gap: theme.spacing.sm,
        borderRadius: theme.radii.xl,
        backgroundColor: theme.colors.surface,
        borderWidth: 1,
        borderColor: theme.colors.border,
      }}>
      {children}
    </View>
  );

  const engineCard = card(
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
        <Cpu color={theme.colors.accent} size={18} />
        <ThemedText variant="label" tone="textMuted" style={{ flex: 1 }}>
          Stockfish 19
          {shownLive ? ` · ${t('judge.depth', { depth: shownLive.depth })}` : ''}
        </ThemedText>
        <ThemedText variant="heading" style={{ fontSize: 18 }}>
          {score ? formatScore(score) : '—'}
        </ThemedText>
        <PressableScale
          accessibilityRole="switch"
          accessibilityState={{ checked: engineOn }}
          accessibilityLabel={t('analysis2.engine')}
          onPress={() => setEngineOn((v) => !v)}
          style={{
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: theme.radii.pill,
            backgroundColor: engineOn ? theme.colors.accent : theme.colors.surfaceRaised,
          }}>
          <ThemedText
            variant="caption"
            style={{ color: engineOn ? theme.colors.onAccent : theme.colors.textMuted }}>
            {engineOn ? t('analysis2.on') : t('analysis2.off')}
          </ThemedText>
        </PressableScale>
      </View>
      {!engineAvailable ? (
        <ThemedText tone="textMuted">{t('analysis2.noEngine')}</ThemedText>
      ) : engineOn && shownLive ? (
        <ThemedText style={{ fontFamily: theme.typography.family.semibold, lineHeight: 22 }}>
          {formatLine(fen, shownLive.line)}
        </ThemedText>
      ) : engineOn && game.status === 'playing' ? (
        <ThemedText tone="textMuted">{t('analysis2.thinking')}</ThemedText>
      ) : null}
      {book ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <BookOpen color={theme.colors.verified} size={15} />
          <ThemedText variant="caption" tone="verified">
            {t('analysis2.book', { pack: book.pack, san: book.san })}
          </ThemedText>
        </View>
      ) : null}
    </>,
  );

  const counts = (side: 'w' | 'b') => {
    const c: Partial<Record<MoveGrade, number>> = {};
    moves.forEach((m, i) => {
      const g = grades[i + 1];
      if (g && m.color === side) c[g] = (c[g] ?? 0) + 1;
    });
    return c;
  };
  const summary =
    accuracy.w !== null || accuracy.b !== null
      ? card(
          <>
            <ThemedText variant="label" tone="textMuted">
              {t('analysis2.summary')}
            </ThemedText>
            {(['w', 'b'] as const).map((side) => {
              const c = counts(side);
              return (
                <View
                  key={side}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
                  <ThemedText variant="label" style={{ width: 70 }}>
                    {side === 'w' ? t('analysis2.white') : t('analysis2.black')}
                  </ThemedText>
                  <ThemedText variant="heading" style={{ fontSize: 18, width: 64 }}>
                    {accuracy[side] ?? '—'}%
                  </ThemedText>
                  {(['inaccuracy', 'mistake', 'blunder'] as const).map((g) => (
                    <View key={g} style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                      <ThemedText
                        variant="label"
                        style={{
                          color: badgeStyles[g].color,
                          fontFamily: theme.typography.family.extrabold,
                        }}>
                        {badgeStyles[g].glyph}
                      </ThemedText>
                      <ThemedText variant="caption" tone="textMuted">
                        {c[g] ?? 0}
                      </ThemedText>
                    </View>
                  ))}
                </View>
              );
            })}
            <ThemedText variant="caption" tone="textMuted">
              {t('analysis2.accuracyHint')}
            </ThemedText>
          </>,
        )
      : null;

  // Half-move index of the first move (for move numbers after a FEN start).
  const firstPly =
    (Number(startFen.split(' ')[5] ?? 1) - 1) * 2 + (startFen.split(' ')[1] === 'b' ? 1 : 0);
  const moveList = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
      {moves.length === 0 ? (
        <ThemedText tone="textMuted">{t('analysis2.empty')}</ThemedText>
      ) : (
        moves.map((m, i) => {
          const g = grades[i + 1];
          const on = cursor === i + 1;
          const no = Math.floor((firstPly + i) / 2) + 1;
          const label = m.color === 'w' ? `${no}. ${m.san}` : i === 0 ? `${no}… ${m.san}` : m.san;
          return (
            <PressableScale
              key={i}
              accessibilityRole="button"
              accessibilityLabel={label}
              onPress={() => go(i + 1)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 3,
                paddingHorizontal: 7,
                paddingVertical: 4,
                borderRadius: theme.radii.sm,
                backgroundColor: on ? theme.colors.accent : 'transparent',
              }}>
              <ThemedText
                variant="label"
                style={{ color: on ? theme.colors.onAccent : theme.colors.text }}>
                {label}
              </ThemedText>
              {g && g !== 'good' && g !== 'best' ? (
                <ThemedText
                  variant="caption"
                  style={{
                    color: on ? theme.colors.onAccent : badgeStyles[g].color,
                    fontFamily: theme.typography.family.extrabold,
                  }}>
                  {badgeStyles[g].glyph}
                </ThemedText>
              ) : null}
            </PressableScale>
          );
        })
      )}
    </View>
  );

  const nav = (
    <View style={{ flexDirection: 'row', gap: theme.spacing.xs }}>
      <Button
        icon={ChevronsLeft}
        accessibilityLabel={t('analysis2.start')}
        onPress={() => go(0)}
        grow
      />
      <Button
        icon={ChevronLeft}
        accessibilityLabel={t('line.prev')}
        onPress={() => go(cursor - 1)}
        grow
      />
      <Button
        icon={ChevronRight}
        accessibilityLabel={t('line.next')}
        onPress={() => go(cursor + 1)}
        grow
      />
      <Button
        icon={ChevronsRight}
        accessibilityLabel={t('analysis2.end')}
        onPress={() => go(moves.length)}
        grow
      />
      <Button
        icon={FlipVertical2}
        accessibilityLabel={t('analysis2.flip')}
        onPress={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
      />
    </View>
  );

  const tools = (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
      {analysing ? (
        <Button
          variant="primary"
          icon={Microscope}
          label={t('analysis2.analysing', { pct: Math.round((progress ?? 0) * 100) })}
          onPress={stopAnalysis}
        />
      ) : (
        <Button
          variant="primary"
          icon={Microscope}
          label={t('analysis2.analyseGame')}
          disabled={!moves.length || !engineAvailable}
          onPress={() => void analyseGame()}
        />
      )}
      <Button
        icon={ClipboardPaste}
        label={t('analysis2.paste')}
        onPress={() => setPasting((v) => !v)}
      />
      <Button
        compact
        variant="ghost"
        icon={ClipboardCopy}
        label="PGN"
        onPress={() => void copy(pgn())}
      />
      <Button
        compact
        variant="ghost"
        icon={ClipboardCopy}
        label="FEN"
        onPress={() => void copy(fen)}
      />
      <Button compact variant="ghost" icon={RotateCcw} label={t('analysis2.new')} onPress={reset} />
    </View>
  );

  const paste = pasting
    ? card(
        <>
          <ThemedText variant="label" tone="textMuted">
            {t('analysis2.pasteHint')}
          </ThemedText>
          <TextInput
            value={text}
            onChangeText={setText}
            multiline
            placeholder="1. e4 c6 2. d4 d5 … / FEN"
            placeholderTextColor={theme.colors.textMuted}
            accessibilityLabel={t('analysis2.paste')}
            style={{
              minHeight: 96,
              borderWidth: 1,
              borderColor: theme.colors.border,
              borderRadius: theme.radii.md,
              backgroundColor: theme.colors.surfaceRaised,
              color: theme.colors.text,
              padding: theme.spacing.md,
              fontFamily: theme.typography.family.medium,
              fontSize: theme.typography.size.sm,
              textAlignVertical: 'top',
            }}
          />
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <Button variant="primary" label={t('analysis2.load')} onPress={() => loadText(text)} />
            <Button
              icon={ClipboardPaste}
              label={t('analysis2.fromClipboard')}
              onPress={() => void Clipboard.getStringAsync().then(loadText)}
            />
          </View>
        </>,
      )
    : null;

  const board = (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      <EvalBar
        chances={engineOn && score ? winningChances(score) : null}
        orientation={orientation}
        width={wide ? 26 : 22}
        label={engineOn && score ? formatScore(score) : undefined}
      />
      <View style={{ flex: 1 }}>
        <Board
          pieces={pieces}
          orientation={orientation}
          lastMove={last ? { from: last.from, to: last.to } : null}
          check={game.checkedKingSquare ?? null}
          legalMoves={(from) => game.destinations(from)}
          isPromotion={(from, to) => game.isPromotion(from, to)}
          onMove={onMove}
          arrows={arrows}
          badges={badges}
          showCoordinates={settings.showCoordinates}
          showLegalMoves={settings.showLegalMoves}
          moveInput={settings.moveInput}
          autoQueen={settings.autoQueen}
          boardTheme={boardThemes[settings.boardTheme]}
          pieceSet={settings.pieceSet}
        />
      </View>
    </View>
  );

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
      {standalone ? (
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
            backgroundColor: theme.colors.surface,
          }}>
          <ChevronLeft color={theme.colors.text} size={22} />
        </PressableScale>
      ) : null}
      <View style={{ flex: 1 }}>
        <ThemedText variant="heading" style={{ fontSize: 20 }}>
          {t('analysis2.title')}
        </ThemedText>
        <ThemedText variant="caption" tone="textMuted" numberOfLines={1}>
          {t('analysis2.subtitle')}
        </ThemedText>
      </View>
    </View>
  );
  const panel = (
    <View style={{ gap: theme.spacing.md }}>
      {nav}
      {engineCard}
      {tools}
      {paste}
      {summary}
      {card(moveList)}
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
            <View style={{ width: Math.max(320, Math.min(720, width * 0.52, height - 150)) }}>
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
                paddingTop: insets.top + theme.spacing.md,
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
      {toast ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: theme.spacing.xl,
            alignItems: 'center',
          }}>
          <View
            style={{
              paddingHorizontal: theme.spacing.lg,
              paddingVertical: theme.spacing.sm,
              borderRadius: theme.radii.pill,
              backgroundColor: theme.colors.surfaceRaised,
              borderWidth: 1,
              borderColor: theme.colors.border,
            }}>
            <ThemedText variant="label">{toast}</ThemedText>
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** «12. Nf3 Nc6 13. Bb5» from a SAN line starting at `fen`. */
function formatLine(fen: string, line: readonly string[]): string {
  const parts = fen.split(' ');
  let no = Number(parts[5] ?? 1);
  let white = parts[1] !== 'b';
  return line
    .map((san, i) => {
      const text = white ? `${no}. ${san}` : i === 0 ? `${no}… ${san}` : san;
      if (!white) no++;
      white = !white;
      return text;
    })
    .join(' ');
}
