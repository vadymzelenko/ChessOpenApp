import {
  courseLevels,
  dueCount,
  starTotals,
  unlockedCount,
  type CourseLevel,
  type Stars,
} from '@chess-open/core';
import {
  Button,
  PressableScale,
  ThemedText,
  shade,
  useTheme,
  type IconComponent,
} from '@chess-open/ui';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import {
  Check,
  ChessKnight,
  ChessPawn,
  ChessRook,
  Crown,
  Lock,
  Play,
  Repeat,
  Skull,
  Star,
  Target,
} from 'lucide-react-native';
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

import { usePack } from '@/hooks/usePack';
import { getPack } from '@/packs/registry';
import { lineKey, lineStars, packCards, useProgress, type LineProgress } from '@/store/progress';
import { useSettings } from '@/store/settings';

const GAP = 10;
const MAX_WIDTH = 820;

/** Opening blocks shown on the home screen. */
const BLOCKS: { id: string; icon: IconComponent }[] = [
  { id: 'london', icon: ChessRook },
  { id: 'caro-kann', icon: ChessPawn },
  { id: 'slav', icon: ChessKnight },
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
  const BlockIcon = BLOCKS.find((b) => b.id === packId)?.icon ?? ChessRook;

  const onCard = (c: Card) => {
    if (c.state === 'locked') {
      setMessage(
        c.kind === 'boss' ? t('levels.bossLocked') : t('levels.locked', { n: Math.max(1, open) }),
      );
      return;
    }
    if (c.kind === 'level') router.push(`/line/${packId}/${c.level.lineId}`);
    else if (c.kind === 'boss') router.push(`/exam/${packId}/${c.chapterId}`);
    else router.push(`/traps/${packId}`);
  };

  const starRow = (stars: number, size = 14) => (
    <View style={{ flexDirection: 'row', gap: 2 }}>
      {[1, 2, 3].map((s) => (
        <Star
          key={s}
          size={size}
          color={s <= stars ? theme.colors.verified : theme.colors.border}
          fill={s <= stars ? theme.colors.verified : 'transparent'}
        />
      ))}
    </View>
  );

  // --- a level card ---------------------------------------------------------------------
  const card = (c: Card) => {
    const locked = c.state === 'locked';
    const done = c.state === 'done';
    const isCurrent = c.state === 'current';
    const color = c.kind === 'boss' ? '#9B6BF2' : c.kind === 'bonus' ? '#F08A3C' : accent;
    const title =
      c.kind === 'level'
        ? c.level.title.ru
        : c.kind === 'boss'
          ? t('levels.boss')
          : t('levels.bonus');
    let badge: ReactNode;
    const badgeBg = locked
      ? theme.colors.surfaceRaised
      : done || c.kind !== 'level'
        ? color
        : `${color}26`;
    const badgeFg = locked
      ? theme.colors.textMuted
      : done || c.kind !== 'level'
        ? '#FFFFFF'
        : color;
    if (c.kind === 'boss') badge = <Crown color={badgeFg} size={18} />;
    else if (c.kind === 'bonus') badge = <Skull color={badgeFg} size={18} />;
    else
      badge = (
        <ThemedText
          variant="label"
          style={{ color: badgeFg, fontFamily: theme.typography.family.extrabold, fontSize: 15 }}>
          {c.level.n}
        </ThemedText>
      );
    const body = (
      <PressableScale
        accessibilityRole="button"
        accessibilityState={{ disabled: locked }}
        accessibilityLabel={
          c.kind === 'level' ? `${t('levels.level', { n: c.level.n })}: ${title}` : title
        }
        onPress={() => onCard(c)}
        style={{
          width: cardW,
          minHeight: Math.max(118, Math.round(cardW * 0.95)),
          padding: 12,
          gap: 8,
          borderRadius: theme.radii.lg,
          backgroundColor: isCurrent ? `${color}1A` : theme.colors.surface,
          borderWidth: isCurrent ? 2 : 1,
          borderColor: isCurrent ? color : done ? `${color}80` : theme.colors.border,
          opacity: locked ? 0.55 : 1,
        }}>
        <View
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View
            style={{
              minWidth: 32,
              height: 32,
              paddingHorizontal: 6,
              borderRadius: 10,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: badgeBg,
            }}>
            {badge}
          </View>
          {locked ? (
            <Lock color={theme.colors.textMuted} size={15} />
          ) : done ? (
            <Check color={color} size={18} strokeWidth={3} />
          ) : isCurrent ? (
            <View
              style={{
                width: 26,
                height: 26,
                borderRadius: 13,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: color,
              }}>
              <Play color="#FFFFFF" size={13} fill="#FFFFFF" />
            </View>
          ) : null}
        </View>
        <ThemedText
          variant="caption"
          numberOfLines={3}
          style={{
            flex: 1,
            color: locked ? theme.colors.textMuted : theme.colors.text,
            fontFamily: theme.typography.family.semibold,
            fontSize: 13,
            lineHeight: 17,
          }}>
          {title}
        </ThemedText>
        {c.kind === 'level' && !locked ? starRow(c.stars) : null}
        {c.kind === 'boss' && c.medal ? (
          <ThemedText variant="caption" tone="verified">
            {t('levels.medal')}
          </ThemedText>
        ) : null}
      </PressableScale>
    );
    return isCurrent ? <Breathe key={c.key}>{body}</Breathe> : <View key={c.key}>{body}</View>;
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
          const c = p.pack.meta.accentColor;
          const bt = active ? totals : blockTotals(b.id, lines);
          const Icon = b.icon;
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
                width: 196,
                padding: theme.spacing.md,
                gap: 8,
                borderRadius: theme.radii.lg,
                backgroundColor: active ? `${c}22` : theme.colors.surface,
                borderWidth: active ? 2 : 1,
                borderColor: active ? c : theme.colors.border,
              }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 10,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: c,
                  }}>
                  <Icon color="#FFFFFF" size={20} />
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
                <View
                  style={{
                    flex: 1,
                    height: 5,
                    borderRadius: 3,
                    backgroundColor: theme.colors.surfaceRaised,
                    overflow: 'hidden',
                  }}>
                  <View
                    style={{
                      width: `${bt.max ? Math.round((bt.stars / bt.max) * 100) : 0}%`,
                      height: 5,
                      backgroundColor: c,
                    }}
                  />
                </View>
                <Star size={12} color={theme.colors.verified} fill={theme.colors.verified} />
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

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <ScrollView
        ref={scroll}
        contentContainerStyle={{ paddingBottom: theme.spacing.xxl }}
        showsVerticalScrollIndicator={false}>
        <LinearGradient
          colors={[shade(accent, 0.05), shade(accent, -0.55)]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{
            paddingTop: insets.top + theme.spacing.lg,
            paddingHorizontal: theme.spacing.lg,
            paddingBottom: theme.spacing.xl,
            overflow: 'hidden',
          }}>
          <View
            pointerEvents="none"
            style={{ position: 'absolute', right: -30, bottom: -40, opacity: 0.12 }}>
            <BlockIcon color="#FFFFFF" size={230} strokeWidth={1.2} />
          </View>
          <View
            style={{
              maxWidth: MAX_WIDTH,
              width: '100%',
              alignSelf: 'center',
              gap: theme.spacing.md,
            }}>
            <ThemedText variant="caption" style={{ color: 'rgba(255,255,255,0.8)' }}>
              {t(index.side === 'w' ? 'levels.blockWhite' : 'levels.blockBlack')}
            </ThemedText>
            <ThemedText variant="title" style={{ color: '#FFFFFF' }}>
              {meta.title.ru}
            </ThemedText>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 10,
                  paddingVertical: 4,
                  borderRadius: theme.radii.pill,
                  backgroundColor: 'rgba(0,0,0,0.22)',
                }}>
                <Star size={18} color={theme.colors.verified} fill={theme.colors.verified} />
                <ThemedText variant="label" style={{ color: '#FFFFFF', fontSize: 16 }}>
                  {totals.stars}/{totals.max}
                </ThemedText>
              </View>
              <ThemedText style={{ color: 'rgba(255,255,255,0.88)' }}>
                {t('levels.progress', { done: doneLevels, count: levels.length })}
              </ThemedText>
            </View>
            <View
              style={{
                height: 8,
                borderRadius: 4,
                backgroundColor: 'rgba(0,0,0,0.25)',
                overflow: 'hidden',
              }}>
              <View
                style={{
                  width: `${Math.round(pct * 100)}%`,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: theme.colors.verified,
                }}
              />
            </View>
            <View style={{ flexDirection: 'row', gap: theme.spacing.sm, flexWrap: 'wrap' }}>
              {current ? (
                <Button
                  variant="inverse"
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
              <Button
                variant="inverse"
                icon={Repeat}
                label={due > 0 ? t('levels.review', { count: due }) : t('review.title')}
                onPress={() => router.push(`/review/${packId}`)}
                style={{ backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 0 }}
              />
              <Button
                variant="inverse"
                icon={Target}
                label={t('drill.title')}
                onPress={() => router.push(`/drill/${packId}`)}
                style={{ backgroundColor: 'rgba(255,255,255,0.16)', borderWidth: 0 }}
              />
            </View>
          </View>
        </LinearGradient>

        <View
          onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width) - 2 * theme.spacing.lg)}
          style={{
            width: '100%',
            maxWidth: MAX_WIDTH,
            alignSelf: 'center',
            paddingHorizontal: theme.spacing.lg,
            paddingTop: theme.spacing.lg,
            gap: theme.spacing.xl,
          }}>
          <View style={{ gap: theme.spacing.sm }}>
            <ThemedText variant="label" tone="textMuted">
              {t('levels.blocks')}
            </ThemedText>
            {blocks}
          </View>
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
                    backgroundColor: s.n ? `${accent}26` : '#F08A3C26',
                  }}>
                  {s.n ? (
                    <ThemedText
                      variant="label"
                      style={{ color: accent, fontFamily: theme.typography.family.extrabold }}>
                      {s.n}
                    </ThemedText>
                  ) : (
                    <Skull color="#F08A3C" size={16} />
                  )}
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <ThemedText variant="heading" style={{ fontSize: 18 }}>
                    {s.title}
                  </ThemedText>
                  {s.max ? (
                    <View
                      style={{
                        height: 4,
                        borderRadius: 2,
                        backgroundColor: theme.colors.surfaceRaised,
                        overflow: 'hidden',
                      }}>
                      <View
                        style={{
                          width: `${Math.round((s.stars / s.max) * 100)}%`,
                          height: 4,
                          backgroundColor: accent,
                        }}
                      />
                    </View>
                  ) : null}
                </View>
                {s.max ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Star size={14} color={theme.colors.verified} fill={theme.colors.verified} />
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
              backgroundColor: theme.colors.surfaceRaised,
              borderWidth: 1,
              borderColor: theme.colors.border,
            }}>
            <ThemedText>{message}</ThemedText>
          </View>
        </View>
      ) : null}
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
