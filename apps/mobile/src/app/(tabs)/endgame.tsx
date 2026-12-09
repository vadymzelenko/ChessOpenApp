import {
  ENDGAME_CHAPTERS,
  ENDGAME_LESSONS,
  ENDGAMES,
  type EndgameGoal,
  type EndgameSpec,
} from '@chess-open/core';
import {
  boardThemes,
  ChevronRight,
  Crown,
  Lightning,
  Shield,
  Star,
  PieceIcon,
  PressableScale,
  Screen,
  ThemedText,
  Trophy,
  useTheme,
} from '@chess-open/ui';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useProgress } from '@/store/progress';
import { useSettings } from '@/store/settings';

/**
 * Endgames: endless random positions where the user has the extra material and
 * mates the engine's king. One card per endgame, easiest first.
 */
export default function EndgameTab() {
  const { t } = useTranslation();
  const theme = useTheme();
  const c = theme.colors;
  const stats = useProgress((s) => s.endgames);
  const pieceSet = useSettings((s) => s.pieceSet);
  const board = useSettings((s) => s.boardTheme);
  const lessonStars = useProgress((s) => s.lessons);
  const lessonsDone = ENDGAME_LESSONS.filter((l) => (lessonStars[l.id] ?? 0) > 0).length;
  const goalIcon: Record<EndgameGoal, typeof Crown> = {
    mate: Crown,
    promote: Lightning,
    draw: Shield,
  };

  const pieces = (spec: EndgameSpec) => (
    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
      {(['k', ...spec.strong] as const).map((p, i) => (
        <PieceIcon key={`w${i}`} color="w" kind={p} size={26} set={pieceSet} />
      ))}
      <ThemedText tone="textMuted" style={{ marginHorizontal: 4 }}>
        vs
      </ThemedText>
      {(['k', ...spec.weak] as const).map((p, i) => (
        <PieceIcon key={`b${i}`} color="b" kind={p} size={26} set={pieceSet} />
      ))}
    </View>
  );

  return (
    <Screen title={t('endgame.title')} subtitle={t('endgame.subtitle')}>
      <ThemedText variant="caption" tone="textMuted">
        {t('endgame.lessonsDone', { done: lessonsDone, total: ENDGAME_LESSONS.length })}
      </ThemedText>
      {ENDGAME_CHAPTERS.map((ch) => (
        <View key={ch.id} style={{ gap: theme.spacing.sm }}>
          <ThemedText variant="label" tone="textMuted" style={{ marginTop: theme.spacing.sm }}>
            {t(`endgame.chapters.${ch.id}`)}
          </ThemedText>
          {ch.lessons.map((l) => {
            const got = lessonStars[l.id] ?? 0;
            const Icon = goalIcon[l.goal];
            return (
              <PressableScale
                key={l.id}
                accessibilityRole="button"
                accessibilityLabel={t(`endgame.lessons.${l.id}.title`)}
                onPress={() => router.push(`/lessons/${l.id}`)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: theme.spacing.md,
                  padding: theme.spacing.md,
                  borderRadius: theme.radii.lg,
                  backgroundColor: c.surface,
                  borderWidth: 1,
                  borderColor: got > 0 ? c.verified : c.border,
                }}>
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 20,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: c.surfaceRaised,
                  }}>
                  <Icon color={got > 0 ? c.verified : c.accent} size={20} weight="fill" />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <ThemedText variant="label" style={{ fontSize: 15 }} numberOfLines={1}>
                    {t(`endgame.lessons.${l.id}.title`)}
                  </ThemedText>
                  <ThemedText variant="caption" tone="textMuted" numberOfLines={1}>
                    {t(`endgame.goal_${l.goal}`)}
                  </ThemedText>
                </View>
                <View style={{ flexDirection: 'row' }}>
                  {[1, 2, 3].map((n) => (
                    <Star
                      key={n}
                      size={14}
                      color={n <= got ? c.verified : c.surfaceRaised}
                      weight="fill"
                    />
                  ))}
                </View>
              </PressableScale>
            );
          })}
        </View>
      ))}
      <View style={{ gap: theme.spacing.sm, marginTop: theme.spacing.md }}>
        <ThemedText variant="label" tone="textMuted">
          {t('endgame.endless')}
        </ThemedText>
        <ThemedText variant="caption" tone="textMuted">
          {t('endgame.endlessHint')}
        </ThemedText>
        {ENDGAMES.map((spec) => {
          const s = stats[spec.kind];
          return (
            <PressableScale
              key={spec.kind}
              accessibilityRole="button"
              accessibilityLabel={t(`endgame.kinds.${spec.kind}.title`)}
              onPress={() => router.push(`/endgames/${spec.kind}`)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: theme.spacing.md,
                padding: theme.spacing.md,
                borderRadius: theme.radii.lg,
                backgroundColor: c.surface,
                borderWidth: 1,
                borderColor: c.border,
              }}>
              <View
                style={{
                  paddingHorizontal: 6,
                  paddingVertical: 4,
                  borderRadius: theme.radii.md,
                  backgroundColor: boardThemes[board].light,
                }}>
                {pieces(spec)}
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <ThemedText variant="label" style={{ fontSize: 15 }}>
                  {t(`endgame.kinds.${spec.kind}.title`)}
                </ThemedText>
                <ThemedText variant="caption" tone="textMuted" numberOfLines={2}>
                  {t(`endgame.level${spec.level}`)}
                  {s?.wins ? ` · ${t('endgame.wins', { count: s.wins })}` : ''}
                </ThemedText>
              </View>
              {s?.wins ? <Trophy color={c.verified} size={18} /> : null}
              <ChevronRight color={c.textMuted} size={18} />
            </PressableScale>
          );
        })}
      </View>
    </Screen>
  );
}
