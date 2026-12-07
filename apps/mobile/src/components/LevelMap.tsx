import {
  courseLevels,
  dueCount,
  starTotals,
  unlockedCount,
  type CourseLevel,
  type Stars,
} from '@chess-open/core';
import {
  boardThemes,
  Button,
  Check,
  Crown,
  Lock,
  PieceIcon,
  Play,
  PressableScale,
  Repeat,
  Skull,
  Star,
  Target,
  ThemedText,
  useTheme,
  type PieceColor,
  type PieceKind,
} from '@chess-open/ui';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View, type ScrollViewInstance } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { usePack } from '@/hooks/usePack';
import { getPack } from '@/packs/registry';
import { lineKey, lineStars, packCards, useProgress, type LineProgress } from '@/store/progress';
import { useSettings } from '@/store/settings';

const GAP = 10;
const MAX_WIDTH = 820;

/** Opening blocks shown on the home screen. */
const BLOCKS: { id: string; piece: { color: PieceColor; kind: PieceKind } }[] = [
  { id: 'london', piece: { color: 'w', kind: 'b' } },
  { id: 'caro-kann', piece: { color: 'b', kind: 'p' } },
  { id: 'slav', piece: { color: 'b', kind: 'n' } },
];

type CardState = 'done' | 'current' | 'open' | 'locked';

type Card =
  | { kind: 'level'; key: string; level: CourseLevel; state: CardState; stars: Stars }
  | { kind: 'boss'; key: string; chapterId: string; state: CardState; medal: boolean }
  | { kind: 'bonus'; key: string; state: CardState };

interface Section {
  id: string;
  n: number;
  title: string;
  stars: number;
  max: number;
  cards: Card[];
}

/** Stars of a whole block (for the block cards). */
function blockTotals(packId: string, lines: Record<string, LineProgress>) {
  const index = getPack(packId);
  if (!index) return { stars: 0, max: 0 };
  return starTotals(courseLevels(index), (id) => lineStars(lines[lineKey(packId, id)]));
}

/**
 * Home: the opening blocks and the active block as a game level select
 * (ТЗ §6). Chapters are grids of level cards — one per line, in learning
 * order, up to three stars each; a level opens once the previous one has a
 * star; a chapter ends with a boss (the exam), the block with a bonus (traps).
 */
export function LevelMap({ packId }: { packId: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const index = usePack(packId);
  const lines = useProgress((s) => s.lines);
  const medals = useProgress((s) => s.medals);
  const cards = useProgress((s) => s.cards);
  const setSetting = useSettings((s) => s.set);
  const pieceSet = useSettings((s) => s.pieceSet);
  const board = boardThemes[useSettings((s) => s.boardTheme)];
  const [now] = useState(() => Date.now());
  const [width, setWidth] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const scrolledFor = useRef<string | null>(null);

  const levels = useMemo(() => (index ? courseLevels(index) : []), [index]);
  const starsOf = (lineId: string) => lineStars(lines[lineKey(packId, lineId)]);
  const open = unlockedCount(levels, starsOf);
  const totals = starTotals(levels, starsOf);
  const due = dueCount(packCards(cards, packId), now);

  // --- sections: chapter → its level cards, then the boss --------------------------
  let currentSet = false;
  const stateOf = (isOpen: boolean, isDone: boolean): CardState => {
    if (!isOpen) return 'locked';
    if (isDone) return 'done';
    if (!currentSet) {
      currentSet = true;
      return 'current';
    }
    return 'open';
  };
  const sections: Section[] = [];
  for (const ch of index?.pack.course.chapters ?? []) {
    const chLevels = levels.filter((l) => l.chapterId === ch.id);
    if (!chLevels.length) continue;
    const list: Card[] = chLevels.map((level) => {
      const stars = starsOf(level.lineId);
      return {
        kind: 'level',
        key: level.lineId,
        level,
        stars,
        state: stateOf(level.n <= open, stars > 0),
      };
    });
    const medal = !!medals[lineKey(packId, ch.id)];
    list.push({
      kind: 'boss',
      key: `boss-${ch.id}`,
      chapterId: ch.id,
      medal,
      state: stateOf(
        chLevels.every((l) => starsOf(l.lineId) > 0),
        medal,
      ),
    });
    sections.push({
      id: ch.id,
      n: sections.length + 1,
      title: ch.title.ru,
      stars: chLevels.reduce((a, l) => a + starsOf(l.lineId), 0),
      max: chLevels.length * 3,
      cards: list,
    });
  }
  if (index?.pack.traps.length) {
    sections.push({
      id: 'bonus',
      n: 0,
      title: t('levels.bonusSection'),
      stars: 0,
      max: 0,
      cards: [{ kind: 'bonus', key: 'bonus', state: 'open' }],
    });
  }
  const current = sections.flatMap((s) => s.cards).find((c) => c.state === 'current');
  const currentSection = sections.find((s) => current && s.cards.includes(current))?.id;

  const columns = width >= 700 ? 5 : width >= 520 ? 4 : 3;
  const cardW = width ? Math.floor((width - GAP * (columns - 1)) / columns) : 0;

  // Open the map at the chapter of the current level (once per block).
  const onSectionLayout = (id: string, y: number) => {
    if (scrolledFor.current === packId || id !== currentSection) return;
    scrolledFor.current = packId;
    if (id === sections[0]?.id) return;
    scroll.current?.scrollTo({ y: y + 160, animated: false });
  };
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(() => setMessage(null), 2200);
    return () => clearTimeout(id);
  }, [message]);

  if (!index) return null;
  const meta = index.pack.meta;
  const accent = meta.accentColor;
  const c = theme.colors;
  const piece = BLOCKS.find((b) => b.id === packId)?.piece ?? BLOCKS[0]!.piece;

  const onCard = (card: Card) => {
    if (card.state === 'locked') {
      setMessage(
        card.kind === 'boss'
          ? t('levels.bossLocked')
          : t('levels.locked', { n: Math.max(1, open) }),
      );
      return;
    }
    if (card.kind === 'level') router.push(`/line/${packId}/${card.level.lineId}`);
    else if (card.kind === 'boss') router.push(`/exam/${packId}/${card.chapterId}`);
    else router.push(`/traps/${packId}`);
  };

  const starRow = (stars: number, size = 14) => (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {[1, 2, 3].map((n) => (
        <Star key={n} size={size} color={n <= stars ? c.verified : c.surfaceRaised} />
      ))}
    </View>
  );

  const bar = (value: number, color: string, height = 6) => (
    <View
      style={{
        height,
        borderRadius: height / 2,
        backgroundColor: c.surfaceRaised,
        overflow: 'hidden',
      }}>
      <View
        style={{
          width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%`,
          height,
          borderRadius: height / 2,
          backgroundColor: color,
        }}
      />
    </View>
  );

  // --- a level card ---------------------------------------------------------------------
  const card = (cd: Card) => {
    const locked = cd.state === 'locked';
    const done = cd.state === 'done';
    const isCurrent = cd.state === 'current';
    const color = cd.kind === 'boss' ? c.boss : cd.kind === 'bonus' ? c.bonus : accent;
    const title =
      cd.kind === 'level'
        ? cd.level.title.ru
        : cd.kind === 'boss'
          ? t('levels.boss')
          : t('levels.bonus');
    const special = cd.kind !== 'level';
    let badge: ReactNode;
    const badgeFg = locked ? c.textMuted : done || special ? c.background : color;
    if (cd.kind === 'boss') badge = <Crown color={badgeFg} size={18} />;
    else if (cd.kind === 'bonus') badge = <Skull color={badgeFg} size={18} />;
    else
      badge = (
        <ThemedText
          variant="label"
          style={{ color: badgeFg, fontFamily: theme.typography.family.extrabold, fontSize: 15 }}>
          {cd.level.n}
        </ThemedText>
      );
    const body = (
      <PressableScale
        accessibilityRole="button"
        accessibilityState={{ disabled: locked }}
        accessibilityLabel={
          cd.kind === 'level' ? `${t('levels.level', { n: cd.level.n })}: ${title}` : title
        }
        onPress={() => onCard(cd)}
        style={{
          width: cardW,
          minHeight: Math.max(120, Math.round(cardW * 0.98)),
          padding: theme.spacing.md,
          gap: theme.spacing.sm,
          borderRadius: theme.radii.lg,
          backgroundColor: special && !locked ? `${color}14` : c.surface,
          borderWidth: isCurrent ? 2 : 1,
          borderColor: isCurrent ? c.accent : special && !locked ? `${color}55` : c.border,
          opacity: locked ? 0.5 : 1,
        }}>
        <View
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: 17,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: locked ? c.surfaceRaised : done || special ? color : `${color}22`,
            }}>
            {badge}
          </View>
          {locked ? (
            <Lock color={c.textMuted} size={16} />
          ) : done ? (
            <Check color={color} size={18} />
          ) : isCurrent ? (
            <View
              style={{
                width: 28,
                height: 28,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: c.accent,
              }}>
              <Play color={c.onAccent} size={13} />
            </View>
          ) : null}
        </View>
        <ThemedText
          variant="caption"
          numberOfLines={3}
          style={{
            flex: 1,
            color: locked ? c.textMuted : c.text,
            fontFamily: theme.typography.family.bold,
            fontSize: 13,
            lineHeight: 17,
          }}>
          {title}
        </ThemedText>
        {cd.kind === 'level' && !locked ? starRow(cd.stars) : null}
        {cd.kind === 'boss' && cd.medal ? (
          <ThemedText variant="caption" tone="verified">
            {t('levels.medal')}
          </ThemedText>
        ) : null}
      </PressableScale>
    );
    return isCurrent ? <Breathe key={cd.key}>{body}</Breathe> : <View key={cd.key}>{body}</View>;
  };

  const doneLevels = levels.filter((l) => starsOf(l.lineId) > 0).length;
  const currentLevel = current?.kind === 'level' ? current.level : null;
  const pct = totals.max ? totals.stars / totals.max : 0;

  // --- block cards --------------------------------------------------------------------
  const blocks = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
      <View style={{ flexDirection: 'row', gap: GAP }}>
        {BLOCKS.map((b) => {
          const p = getPack(b.id);
          if (!p) return null;
          const active = b.id === packId;
          const color = p.pack.meta.accentColor;
          const bt = active ? totals : blockTotals(b.id, lines);
          return (
            <PressableScale
              key={b.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={p.pack.meta.title.ru}
              onPress={() => {
                if (!active) setSetting('activePack', b.id);
              }}
              style={{
                width: 172,
                padding: theme.spacing.md,
                gap: theme.spacing.sm,
                borderRadius: theme.radii.lg,
                backgroundColor: active ? `${color}1F` : c.surface,
                borderWidth: active ? 2 : 1,
                borderColor: active ? color : c.border,
              }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: theme.radii.md,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: board.light,
                    borderBottomWidth: 3,
                    borderBottomColor: color,
                  }}>
                  <PieceIcon color={b.piece.color} kind={b.piece.kind} size={30} set={pieceSet} />
                </View>
                <View style={{ flex: 1 }}>
                  <ThemedText variant="caption" tone="textMuted">
                    {t(p.side === 'w' ? 'levels.forWhite' : 'levels.forBlack')}
                  </ThemedText>
                  <ThemedText variant="label" numberOfLines={1} style={{ fontSize: 14 }}>
                    {p.pack.meta.title.ru}
                  </ThemedText>
                </View>
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ flex: 1 }}>{bar(bt.max ? bt.stars / bt.max : 0, color, 5)}</View>
                <Star size={12} color={c.verified} />
                <ThemedText variant="caption" tone="textMuted">
                  {bt.stars}/{bt.max}
                </ThemedText>
              </View>
            </PressableScale>
          );
        })}
      </View>
    </ScrollView>
  );

  // --- hero: the active block -----------------------------------------------------------
  const hero = (
    <View
      style={{
        borderRadius: theme.radii.xl,
        backgroundColor: c.surface,
        borderWidth: 1,
        borderColor: c.border,
        padding: theme.spacing.lg,
        gap: theme.spacing.lg,
        overflow: 'hidden',
      }}>
      <LinearGradient
        pointerEvents="none"
        colors={[`${accent}40`, `${accent}00`]}
        start={{ x: 1, y: 0 }}
        end={{ x: 0.1, y: 1 }}
        style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.lg }}>
        <View style={{ flex: 1, gap: theme.spacing.xs }}>
          <ThemedText variant="caption" style={{ color: accent, letterSpacing: 0.6 }}>
            {t(index.side === 'w' ? 'levels.blockWhite' : 'levels.blockBlack').toUpperCase()}
          </ThemedText>
          <ThemedText variant="title">{meta.title.ru}</ThemedText>
          <ThemedText tone="textMuted">
            {t('levels.progress', { done: doneLevels, count: levels.length })}
          </ThemedText>
        </View>
        <Ring progress={pct} color={accent} track={c.surfaceRaised} size={96}>
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 32,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: board.light,
            }}>
            <PieceIcon color={piece.color} kind={piece.kind} size={50} set={pieceSet} />
          </View>
        </Ring>
      </View>
      <View style={{ gap: theme.spacing.xs }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Star size={16} color={c.verified} />
          <ThemedText variant="label">
            {totals.stars}/{totals.max}
          </ThemedText>
        </View>
        {bar(pct, c.verified, 8)}
      </View>
      {current ? (
        <Button
          variant="primary"
          icon={Play}
          label={
            currentLevel
              ? t('levels.play', { n: currentLevel.n })
              : current.kind === 'boss'
                ? t('levels.boss')
                : t('levels.bonus')
          }
          onPress={() => onCard(current)}
        />
      ) : null}
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
        <Button
          variant="secondary"
          icon={Repeat}
          label={due > 0 ? t('levels.review', { count: due }) : t('review.title')}
          onPress={() => router.push(`/review/${packId}`)}
          style={{ flex: 1 }}
        />
        <Button
          variant="secondary"
          icon={Target}
          label={t('drill.title')}
          onPress={() => router.push(`/drill/${packId}`)}
          style={{ flex: 1 }}
        />
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <ScrollView
        ref={scroll}
        contentContainerStyle={{
          paddingTop: insets.top + theme.spacing.lg,
          paddingBottom: theme.spacing.xxl,
        }}
        showsVerticalScrollIndicator={false}>
        <View
          onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width) - 2 * theme.spacing.lg)}
          style={{
            width: '100%',
            maxWidth: MAX_WIDTH,
            alignSelf: 'center',
            paddingHorizontal: theme.spacing.lg,
            gap: theme.spacing.xl,
          }}>
          <View style={{ gap: theme.spacing.sm }}>{blocks}</View>
          {hero}
          {sections.map((s) => (
            <View
              key={s.id}
              onLayout={(e) => onSectionLayout(s.id, e.nativeEvent.layout.y)}
              style={{ gap: theme.spacing.md }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
                <View
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: s.n ? `${accent}26` : `${c.bonus}26`,
                  }}>
                  {s.n ? (
                    <ThemedText
                      variant="label"
                      style={{ color: accent, fontFamily: theme.typography.family.extrabold }}>
                      {s.n}
                    </ThemedText>
                  ) : (
                    <Skull color={c.bonus} size={16} />
                  )}
                </View>
                <View style={{ flex: 1, gap: 6 }}>
                  <ThemedText variant="heading" style={{ fontSize: 18 }}>
                    {s.title}
                  </ThemedText>
                  {s.max ? bar(s.stars / s.max, accent, 4) : null}
                </View>
                {s.max ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Star size={14} color={c.verified} />
                    <ThemedText variant="label" tone="textMuted">
                      {s.stars}/{s.max}
                    </ThemedText>
                  </View>
                ) : null}
              </View>
              {cardW > 0 ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: GAP }}>
                  {s.cards.map(card)}
                </View>
              ) : null}
            </View>
          ))}
        </View>
      </ScrollView>
      {message ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: theme.spacing.lg,
            right: theme.spacing.lg,
            bottom: theme.spacing.lg,
            alignItems: 'center',
          }}>
          <View
            style={{
              paddingHorizontal: theme.spacing.lg,
              paddingVertical: theme.spacing.md,
              borderRadius: theme.radii.lg,
              backgroundColor: c.surfaceRaised,
              borderWidth: 1,
              borderColor: c.border,
            }}>
            <ThemedText>{message}</ThemedText>
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** Circular progress around the block emblem. */
function Ring({
  progress,
  color,
  track,
  size,
  children,
}: {
  progress: number;
  color: string;
  track: string;
  size: number;
  children: ReactNode;
}) {
  const stroke = 6;
  const r = (size - stroke) / 2;
  const len = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={`${len} ${len}`}
          strokeDashoffset={len * (1 - Math.min(1, Math.max(0, progress)))}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      {children}
    </View>
  );
}

/** The current level card gently «breathes» (transform only). */
function Breathe({ children }: { children: ReactNode }) {
  const theme = useTheme();
  const p = useSharedValue(1);
  useEffect(() => {
    if (theme.animationsDisabled) return;
    p.set(
      withRepeat(
        withSequence(
          withTiming(1.04, { duration: 900, easing: Easing.inOut(Easing.quad) }),
          withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }),
        ),
        -1,
      ),
    );
  }, [p, theme.animationsDisabled]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: p.get() }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}
