import { ChevronLeft, PressableScale, ThemedText, useTheme } from '@chess-open/ui';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useBoardLayout } from '@/hooks/useBoardLayout';

interface GameLayoutProps {
  caption?: string;
  title: string;
  /** Small node at the right of the header (a score, a counter…). */
  headerRight?: ReactNode;
  onBack: () => void;
  /** The board row (eval bar + board); laid out at the shared board size. */
  board: ReactNode;
  panel: ReactNode;
  /** Buttons under the panel; null hides the bar. */
  footer: ReactNode;
}

/**
 * Layout of play-against-the-engine screens (endgame lessons, mate drills, coach games).
 * Phone: header, board, scrolling panel, button bar at the bottom.
 * Wide: board on the left; header, panel and buttons in a column on the right.
 */
export function GameLayout({
  caption,
  title,
  headerRight,
  onBack,
  board,
  panel,
  footer,
}: GameLayoutProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const c = theme.colors;
  const insets = useSafeAreaInsets();
  const { wide, size } = useBoardLayout({ phoneChrome: 170 });

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={t('course.back')}
        onPress={onBack}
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
        {caption ? (
          <ThemedText variant="caption" tone="textMuted" numberOfLines={1}>
            {caption}
          </ThemedText>
        ) : null}
        <ThemedText variant="heading" numberOfLines={1} style={{ fontSize: 17 }}>
          {title}
        </ThemedText>
      </View>
      {headerRight}
    </View>
  );
  const boardRow = <View style={{ width: size, flexDirection: 'row', gap: 4 }}>{board}</View>;

  if (wide) {
    return (
      <View style={{ flex: 1, backgroundColor: c.background, justifyContent: 'center' }}>
        <View
          style={{
            flexDirection: 'row',
            gap: theme.spacing.xl,
            padding: theme.spacing.xl,
            paddingTop: insets.top + theme.spacing.xl,
            width: '100%',
            maxWidth: 1280,
            alignSelf: 'center',
            alignItems: 'flex-start',
          }}>
          {boardRow}
          <View style={{ flex: 1, height: size, gap: theme.spacing.md, minWidth: 280 }}>
            {header}
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={{ gap: theme.spacing.sm, paddingVertical: theme.spacing.xs }}>
              {panel}
            </ScrollView>
            {footer ? (
              <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>{footer}</View>
            ) : null}
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <View
        style={{
          paddingTop: insets.top + theme.spacing.sm,
          paddingHorizontal: theme.spacing.lg,
          paddingBottom: theme.spacing.sm,
          width: '100%',
          maxWidth: 720,
          alignSelf: 'center',
        }}>
        {header}
      </View>
      <View style={{ alignSelf: 'center' }}>{boardRow}</View>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          padding: theme.spacing.lg,
          gap: theme.spacing.sm,
          width: '100%',
          maxWidth: 720,
          alignSelf: 'center',
        }}>
        {panel}
      </ScrollView>
      {footer ? (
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
          {footer}
        </View>
      ) : null}
    </View>
  );
}
