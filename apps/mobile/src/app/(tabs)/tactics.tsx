import { TACTIC_FILTERS, type TacticFilterId } from '@chess-open/core';
import { Button, Play, PressableScale, Screen, ThemedText, useTheme } from '@chess-open/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { useProgress } from '@/store/progress';

/**
 * Tasks: «find the best move» in real positions from games — opening,
 * middlegame and endgame — with a rating that follows the user's strength.
 */
export default function TacticsTab() {
  const { t } = useTranslation();
  const theme = useTheme();
  const c = theme.colors;
  const stats = useProgress((s) => s.tactics);
  const [filter, setFilter] = useState<TacticFilterId>('all');
  const played = stats.seen.length;
  const rate = played > 0 ? Math.round((stats.solved / played) * 100) : 0;

  const stat = (value: string, label: string) => (
    <View style={{ flex: 1, gap: 2 }}>
      <ThemedText variant="heading" style={{ fontSize: 20, fontVariant: ['tabular-nums'] }}>
        {value}
      </ThemedText>
      <ThemedText variant="caption" tone="textMuted">
        {label}
      </ThemedText>
    </View>
  );

  return (
    <Screen title={t('tactics.title')} subtitle={t('tactics.subtitle')}>
      <View
        style={{
          padding: theme.spacing.lg,
          borderRadius: theme.radii.lg,
          borderWidth: 1,
          borderColor: c.border,
          backgroundColor: c.surface,
          gap: theme.spacing.lg,
        }}>
        <View style={{ gap: 2 }}>
          <ThemedText variant="caption" tone="textMuted">
            {t('tactics.rating')}
          </ThemedText>
          <ThemedText
            style={{
              fontSize: 44,
              lineHeight: 48,
              fontFamily: theme.typography.family.semibold,
              fontVariant: ['tabular-nums'],
              letterSpacing: -1,
            }}>
            {stats.rating}
          </ThemedText>
        </View>
        <View style={{ flexDirection: 'row', gap: theme.spacing.md }}>
          {stat(String(played), t('tactics.played'))}
          {stat(`${rate}%`, t('tactics.accuracy'))}
          {stat(String(stats.bestStreak), t('tactics.bestStreak'))}
        </View>
      </View>

      <ThemedText variant="label" tone="textMuted" style={{ marginTop: theme.spacing.sm }}>
        {t('tactics.chooseTheme')}
      </ThemedText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.xs }}>
        {TACTIC_FILTERS.map((f) => {
          const on = f.id === filter;
          return (
            <PressableScale
              key={f.id}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              onPress={() => setFilter(f.id)}
              style={{
                paddingHorizontal: theme.spacing.md,
                paddingVertical: theme.spacing.xs + 2,
                borderRadius: theme.radii.pill,
                borderWidth: 1,
                borderColor: on ? c.text : c.border,
                backgroundColor: on ? c.text : 'transparent',
              }}>
              <ThemedText
                variant="label"
                style={{ fontSize: 13, color: on ? c.background : c.textMuted }}>
                {t(`tactics.filters.${f.id}`)}
              </ThemedText>
            </PressableScale>
          );
        })}
      </View>
      <ThemedText variant="caption" tone="textMuted">
        {t(`tactics.filterHint.${filter}`, { defaultValue: '' })}
      </ThemedText>
      <Button
        variant="primary"
        icon={Play}
        label={t('tactics.start')}
        onPress={() => router.push(`/puzzle?f=${filter}`)}
      />
      <ThemedText variant="caption" tone="textMuted" style={{ marginTop: theme.spacing.md }}>
        {t('tactics.source')}
      </ThemedText>
    </Screen>
  );
}
