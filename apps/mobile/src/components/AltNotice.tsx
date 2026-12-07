import { ThemedText, useTheme } from '@chess-open/ui';
import { Sparkles } from 'lucide-react-native';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import type { AltMove } from '@/services/alternative';

/** «Also a strong move — the course plays X here»: no mistake is counted. */
export function AltNotice({ alt }: { alt: AltMove }) {
  const { t } = useTranslation();
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        gap: theme.spacing.sm,
        padding: theme.spacing.md,
        borderRadius: theme.radii.lg,
        backgroundColor: `${theme.colors.verified}1A`,
        borderWidth: 1,
        borderColor: `${theme.colors.verified}66`,
      }}>
      <Sparkles color={theme.colors.verified} size={20} />
      <ThemedText style={{ flex: 1, lineHeight: 22 }}>
        {t('judge.alt', { mine: alt.mine, course: alt.course })}
      </ThemedText>
    </View>
  );
}
