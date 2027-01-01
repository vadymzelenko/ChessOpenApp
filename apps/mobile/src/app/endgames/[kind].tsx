import {
  ChessGame,
  ENDGAMES,
  endgameOutcome,
  endgameSpec,
  formatScore,
  generateEndgame,
  winningChances,
  type Color,
  type EndgameOutcome,
  type Score,
  type Square,
} from '@chess-open/core';
import {
  Board,
  type BoardArrow,
  type BoardMove,
  boardThemes,
  Button,
  EvalBar,
  Lightbulb,
  RotateCcw,
  ThemedText,
  Undo2,
  useTheme,
} from '@chess-open/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { GameLayout } from '@/components/GameLayout';
import { engine, engineAvailable as engineSupported } from '@/services/engine';
import { evaluate } from '@/services/engineCore';
import { loseFeedback, moveFeedback, playSound, successFeedback } from '@/services/feedback';
import { useProgress } from '@/store/progress';
import { useSettings } from '@/store/settings';

const REPLY_DEPTH = 14;
const CHECK_DEPTH = 12;
/** A generated position counts as won when the engine sees at least this (centipawns). */
const WIN_CP = 300;
const noopSubscribe = () => () => {};

export function generateStaticParams(): { kind: string }[] {
  return ENDGAMES.map((e) => ({ kind: e.kind }));
}

type Phase = 'setup' | 'user' | 'engine' | 'over';

/** Score of an engine line (side to move's view) turned to White's view. */
const whiteScore = (info: { cp?: number; mate?: number }, turn: Color): Score | undefined => {
  const sign = turn === 'w' ? 1 : -1;
  if (info.mate !== undefined) return { mate: sign * info.mate };
  if (info.cp !== undefined) return { cp: sign * info.cp };
  return undefined;
};

/**
 * Endgame drill: a fresh random position every time; the user plays the side
 * with extra material against Stockfish and has to mate.
 */
export default function EndgameScreen() {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  const spec = endgameSpec(kind ?? '');
  const { t } = useTranslation();
  const theme = useTheme();
  const c = theme.colors;
  const settings = useSettings();
  const recordEndgame = useProgress((s) => s.recordEndgame);
  const stats = useProgress((s) => (spec ? s.endgames[spec.kind] : undefined));
  const engineAvailable = useSyncExternalStore(
    noopSubscribe,
    () => engineSupported,
    () => false,
  );

  const [phase, setPhase] = useState<Phase>('setup');
  const [strong, setStrong] = useState<Color>('w');
  const [fens, setFens] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [score, setScore] = useState<Score | undefined>(undefined);
  const [hintArrow, setHintArrow] = useState<BoardArrow | null>(null);
  const [outcome, setOutcome] = useState<EndgameOutcome | null>(null);
  const [round, setRound] = useState(0);
  const token = useRef(0);
  const thinkingFor = useRef<string | null>(null);

  const fen = fens[fens.length - 1];
  const game = useMemo(() => (fen ? new ChessGame(fen) : null), [fen]);
  const pieces = useMemo(() => game?.pieces() ?? [], [game]);
  // The user always moves first, so plies 1, 3, 5… are theirs.
  const userMoves = Math.ceil((fens.length - 1) / 2);

  // --- a new position (client only: the pre-rendered page shows the loader) ------------
  useEffect(() => {
    if (!spec) return;
    const my = ++token.current;
    void (async () => {
      const side: Color = Math.random() < 0.5 ? 'w' : 'b';
      let start = generateEndgame(spec.kind, Math.random, side);
      let eval0: Score | undefined;
      if (engineAvailable) {
        for (let i = 0; i < 15; i++) {
          const info = await evaluate(engine, start, CHECK_DEPTH);
          if (my !== token.current) return;
          const own = info?.mate !== undefined ? (info.mate > 0 ? 1e6 : -1e6) : (info?.cp ?? 0);
          eval0 = info ? whiteScore(info, side) : undefined;
          if (own >= WIN_CP) break;
          start = generateEndgame(spec.kind, Math.random, side);
        }
      }
      if (my !== token.current) return;
      setStrong(side);
      setFens([start]);
      setLastMove(null);
      setScore(eval0);
      setHintArrow(null);
      setOutcome(null);
      setPhase('user');
    })();
  }, [spec, engineAvailable, round]);

  const finish = useCallback(
    (g: ChessGame, count: number) => {
      if (!spec) return false;
      const o = endgameOutcome(g.status, g.turn, strong);
      if (!o) return false;
      setOutcome(o);
      setPhase('over');
      recordEndgame(spec.kind, o === 'win', count);
      if (o === 'win') successFeedback();
      else if (o === 'draw') playSound('notify');
      else loseFeedback();
      return true;
    },
    [spec, strong, recordEndgame],
  );

  // --- the engine replies ---------------------------------------------------------------
  useEffect(() => {
    if (phase !== 'engine' || !fen || thinkingFor.current === fen) return;
    // One reply per position, even if the effect runs again while the engine thinks.
    thinkingFor.current = fen;
    const my = token.current;
    const started = Date.now();
    void (async () => {
      const g = new ChessGame(fen);
      let uci: string | undefined;
      if (engineAvailable) {
        const info = await evaluate(engine, fen, REPLY_DEPTH);
        if (my !== token.current) return;
        uci = info?.pv[0];
        if (info) setScore(whiteScore(info, g.turn));
      }
      if (!uci) {
        // No engine: any legal move (captures first).
        const all = g.legalMoves();
        const pick = all.find((m) => m.capture) ?? all[Math.floor(Math.random() * all.length)];
        uci = pick ? `${pick.from}${pick.to}` : undefined;
      }
      await new Promise((r) => setTimeout(r, Math.max(0, 350 - (Date.now() - started))));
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
      if (!finish(new ChessGame(rec.fenAfter), userMoves)) setPhase('user');
    })();
  }, [phase, fen, engineAvailable, finish, userMoves]);

  const onMove = (m: BoardMove) => {
    if (phase !== 'user' || !fen) return false;
    const g = new ChessGame(fen);
    const rec = g.play({ from: m.from, to: m.to, promotion: m.promotion });
    if (!rec) return false;
    moveFeedback(rec);
    setHintArrow(null);
    setFens((f) => [...f, rec.fenAfter]);
    setLastMove({ from: rec.from, to: rec.to });
    if (!finish(new ChessGame(rec.fenAfter), userMoves + 1)) setPhase('engine');
    return true;
  };

  const hint = async () => {
    if (!fen || phase !== 'user' || !engineAvailable) return;
    const my = token.current;
    const info = await evaluate(engine, fen, REPLY_DEPTH);
    if (my !== token.current || phase !== 'user') return;
    const uci = info?.pv[0];
    if (info) setScore(whiteScore(info, strong));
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
    // Back to the user's last turn: drop the user's move (and the reply after it).
    const drop = (fens.length - 1) % 2 === 1 ? 1 : 2;
    setFens((f) => f.slice(0, -drop));
    setLastMove(null);
    setHintArrow(null);
    setOutcome(null);
    setPhase('user');
  };

  const next = () => {
    token.current++;
    thinkingFor.current = null;
    setPhase('setup');
    setRound((r) => r + 1);
  };

  if (!spec) {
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

  const status =
    phase === 'setup'
      ? t('endgame.preparing')
      : outcome === 'win'
        ? t('endgame.won', { count: userMoves })
        : outcome === 'draw'
          ? t('endgame.draw')
          : outcome === 'loss'
            ? t('endgame.lost')
            : phase === 'engine'
              ? t('endgame.thinking')
              : t('endgame.yourMove');

  const barW = 22;

  return (
    <GameLayout
      caption={`${t(strong === 'w' ? 'endgame.youWhite' : 'endgame.youBlack')}${stats?.wins ? ` · ${t('endgame.wins', { count: stats.wins })}` : ''}`}
      title={t(`endgame.kinds.${spec.kind}.title`)}

      onBack={() => (router.canGoBack() ? router.back() : router.replace('/endgame'))}
      board={
        <>
          <EvalBar
            chances={score ? winningChances(score) : null}
            label={score ? formatScore(score) : undefined}
            orientation={strong}
            width={barW}
          />
          <View style={{ flex: 1 }}>
            <Board
              pieces={pieces}
              orientation={strong}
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
        </>
      }
      panel={
        <>
          <ThemedText
            variant="heading"
            tone={outcome === 'win' ? 'success' : outcome ? 'danger' : undefined}>
            {status}
          </ThemedText>
          <ThemedText tone="textMuted">
            {outcome ? t('endgame.again') : t(`endgame.kinds.${spec.kind}.tip`)}
          </ThemedText>
        </>
      }
      footer={
        <>
          {phase === 'over' ? (
            <>
              <Button
                icon={Undo2}
                accessibilityLabel={t('endgame.undo')}
                onPress={undo}
                disabled={fens.length < 2}
              />
              <Button
                grow
                variant="primary"
                icon={RotateCcw}
                label={t('endgame.newPosition')}
                onPress={next}
              />
            </>
          ) : (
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
              <Button
                icon={RotateCcw}
                accessibilityLabel={t('endgame.newPosition')}
                onPress={next}
              />
            </>
          )}
        </>
      }
    />
  );
}
