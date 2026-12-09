import { ENDGAMES, type EndgameSpec } from '@chess-open/core';
import {
  boardThemes,
  ChevronRight,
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
      <View style={{ gap: theme.spacing.sm }}>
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
