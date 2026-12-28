import {
  courseLevels,
  dueCount,
  ENDGAME_LESSONS,
  starTotals,
  streak,
  unlockedCount,
  weakCount,
} from '@chess-open/core';
import {
  ArrowRight,
  type AppIcon,
  BookOpen,
  Crown,
  Flame,
  Lightning,
  PressableScale,
  Repeat,
  Screen,
  Star,
  Swords,
  Target,
  ThemedText,
  type TintName,
  useTheme,
  withAlpha,
} from '@chess-open/ui';
import { router, type Href } from 'expo-router';
import { useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { getPack, packMeta } from '@/packs/registry';
import { lineKey, lineStars, packCards, useProgress } from '@/store/progress';
import { useSettings } from '@/store/settings';

interface Suggestion {
  key: string;
  tint: TintName;
  icon: AppIcon;
  kicker: string;
  title: string;
  text: string;
  href: Href;
}

/**
 * Home: a dashboard with coloured suggestion cards — what to study next
 * (the current opening level, review, weak spots, a coach game, an endgame lesson…).
 */
export default function HomeScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const [measured, setMeasured] = useState(0);
  const activeSetting = useSettings((s) => s.activePack);
  const packId = getPack(activeSetting) ? activeSetting : 'london';
  const lines = useProgress((s) => s.lines);
  const cards = useProgress((s) => s.cards);
  const lessons = useProgress((s) => s.lessons);
  const coach = useProgress((s) => s.coach);
  const xp = useProgress((s) => s.xp);
  const activeDays = useProgress((s) => s.activeDays);
  const [now] = useState(() => Date.now());

  const index = getPack(packId);
  const meta = packMeta(packId);
  const levels = useMemo(() => (index ? courseLevels(index) : []), [index]);
  const starsOf = (lineId: string) => lineStars(lines[lineKey(packId, lineId)]);
  const open = unlockedCount(levels, starsOf);
  const totals = starTotals(levels, starsOf);
  const next = levels.find((l) => l.n <= open && starsOf(l.lineId) === 0);
  const own = packCards(cards, packId);
  const due = dueCount(own, now);
  const weak = weakCount(own);
  const nextLesson = ENDGAME_LESSONS.find((l) => !lessons[l.id]);
  const lessonsDone = ENDGAME_LESSONS.filter((l) => lessons[l.id]).length;
  const days = streak(activeDays, now);
  const packTitle = meta?.title.ru ?? '';

  const suggestions: Suggestion[] = [
    next
      ? {
          key: 'continue',
          tint: 'blue',
          icon: BookOpen,
          kicker: t('dash.continue'),
          title: next.title.ru,
          text: t('dash.continueText', { pack: packTitle, n: next.n }),
          href: `/line/${packId}/${next.lineId}`,
        }
      : {
          key: 'continue',
          tint: 'blue',
          icon: BookOpen,
          kicker: t('dash.openings'),
          title: packTitle,
          text: t('dash.blockDone'),
          href: '/openings',
        },
    due > 0
      ? {
          key: 'review',
          tint: 'amber',
          icon: Repeat,
          kicker: t('dash.review'),
          title: t('dash.reviewTitle', { n: due }),
          text: t('dash.reviewText'),
          href: `/review/${packId}`,
        }
      : {
          key: 'review',
          tint: 'amber',
          icon: Lightning,
          kicker: t('dash.drill'),
          title: t('dash.drillTitle'),
          text: t('dash.drillText'),
          href: `/drill/${packId}`,
        },
    weak > 0
      ? {
          key: 'weak',
          tint: 'purple',
          icon: Target,
          kicker: t('dash.weak'),
          title: t('dash.weakTitle', { n: weak }),
          text: t('dash.weakText'),
          href: `/review/${packId}?mode=weak`,
        }
      : {
          key: 'weak',
          tint: 'purple',
          icon: Target,
          kicker: t('dash.weak'),
          title: t('dash.weakNoneTitle'),
          text: t('dash.weakNoneText'),
          href: `/drill/${packId}`,
        },
    {
      key: 'coach',
      tint: 'teal',
      icon: Swords,
      kicker: t('dash.coach'),
      title: t('dash.coachTitle'),
      text:
        coach.last >= 0
          ? t('dash.coachLast', { acc: coach.last, best: coach.best })
          : t('dash.coachText'),
      href: '/play',
    },
    nextLesson
      ? {
          key: 'endgame',
          tint: 'green',
          icon: Crown,
          kicker: t('dash.endgame'),
          title: t(`endgame.lessons.${nextLesson.id}.title`),
          text: t('dash.endgameText', { done: lessonsDone, total: ENDGAME_LESSONS.length }),
          href: `/lessons/${nextLesson.id}`,
        }
      : {
          key: 'endgame',
          tint: 'green',
          icon: Crown,
          kicker: t('dash.endgame'),
          title: t('dash.endgameDoneTitle'),
          text: t('dash.endgameDoneText'),
          href: '/endgame',
        },
    {
      key: 'openings',
      tint: 'rose',
      icon: Star,
      kicker: t('dash.openings'),
      title: packTitle,
      text: t('dash.openingsText', { stars: totals.stars, max: totals.max }),
      href: '/openings',
    },
  ];

  // Phones: a wide first card + pairs; tablets/desktop: three columns. Sizes are
  // flex-based: pixel widths in the static web HTML are not fixed up on hydration.
  const columns = measured >= 760 ? 3 : 2;
  const gap = theme.spacing.md;
  // Static web HTML is rendered at build time: greet by the clock only on the client.
  const isClient = useIsClient();
  const hour = isClient ? new Date(now).getHours() : 12;
  const greeting =
    hour < 5
      ? t('dash.hiNight')
      : hour < 12
        ? t('dash.hiMorning')
        : hour < 18
          ? t('dash.hiDay')
          : t('dash.hiEvening');

  return (
    <Screen title={greeting} subtitle={t('dash.subtitle')}>
      <View style={{ flexDirection: 'row', gap }}>
        <Stat icon={<Flame color={theme.colors.warning} size={18} weight="fill" />}>
          {t('dash.streak', { n: days })}
        </Stat>
        <Stat icon={<Lightning color={theme.tints.blue} size={18} weight="fill" />}>
          {t('dash.xp', { xp })}
        </Stat>
        <Stat icon={<Target color={theme.tints.purple} size={18} weight="fill" />}>
          {coach.last >= 0 ? `${coach.last}%` : '—'}
        </Stat>
      </View>

      <ThemedText variant="label" tone="textMuted" style={{ marginTop: theme.spacing.sm }}>
        {t('dash.today')}
      </ThemedText>
      <View
        onLayout={(e) => setMeasured(Math.floor(e.nativeEvent.layout.width))}
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
        {suggestions.map((s, i) => (
          <SuggestionCard
            key={s.key}
            s={s}
            basis={columns === 2 && i === 0 ? '100%' : columns === 3 ? '30%' : '40%'}
            wide={columns === 2 && i === 0}
          />
        ))}
      </View>
    </Screen>
  );
}

const noopSubscribe = () => () => undefined;
function useIsClient(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

function Stat({ icon, children }: { icon: ReactNode; children: string }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flex: 1,
        minWidth: 0,
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.sm,
        paddingVertical: theme.spacing.sm + 2,
        paddingHorizontal: theme.spacing.md,
        borderRadius: theme.radii.lg,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface,
      }}>
      {icon}
      <ThemedText variant="label" numberOfLines={1} style={{ flexShrink: 1 }}>
        {children}
      </ThemedText>
    </View>
  );
}

function SuggestionCard({ s, basis, wide }: { s: Suggestion; basis: `${number}%`; wide: boolean }) {
  const theme = useTheme();
  const tint = theme.tints[s.tint];
  const Icon = s.icon;
  return (
    <View style={{ flexGrow: 1, flexBasis: basis }}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${s.kicker}: ${s.title}`}
        onPress={() => router.push(s.href)}
        style={{
          flexGrow: 1,
          minHeight: wide ? 0 : 150,
          padding: theme.spacing.lg,
          gap: theme.spacing.sm,
          borderRadius: theme.radii.xl,
          borderWidth: 1,
          borderColor: withAlpha(tint, theme.dark ? 0.28 : 0.22),
          backgroundColor: withAlpha(tint, theme.dark ? 0.1 : 0.07),
        }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
          <View
            style={{
              width: 34,
              height: 34,
              borderRadius: theme.radii.md,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: withAlpha(tint, theme.dark ? 0.18 : 0.12),
            }}>
            <Icon color={tint} size={20} weight="fill" />
          </View>
          <ThemedText
            variant="caption"
            numberOfLines={1}
            style={{ color: tint, flex: 1, fontFamily: theme.typography.family.semibold }}>
            {s.kicker.toUpperCase()}
          </ThemedText>
          {wide ? <ArrowRight color={tint} size={18} /> : null}
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <ThemedText variant="heading" numberOfLines={2}>
            {s.title}
          </ThemedText>
          <ThemedText variant="caption" tone="textMuted" numberOfLines={3}>
            {s.text}
          </ThemedText>
        </View>
      </PressableScale>
    </View>
  );
}
