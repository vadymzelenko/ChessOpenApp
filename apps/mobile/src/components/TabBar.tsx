import { PressableScale, ThemedText, useTheme } from '@chess-open/ui';
import type { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Platform, View } from 'react-native';

/** Props expo-router passes to a custom tab bar. */
export type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

/**
 * Minimal tab bar: hairline top border, the active tab in full text colour,
 * the rest muted. No animation, so switching is instant on slow phones.
 */
export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: TabBarProps) {
  const t = useTheme();
  const bottom = Platform.OS === 'web' ? 6 : Math.max(insets.bottom, 6);

  return (
    <View
      style={{
        backgroundColor: t.colors.background,
        borderTopWidth: 1,
        borderTopColor: t.colors.border,
        paddingTop: 6,
        paddingBottom: bottom,
        paddingHorizontal: 4,
      }}>
      <View
        style={{ flexDirection: 'row', width: '100%', maxWidth: 640, alignSelf: 'center' }}
        accessibilityRole="tablist">
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key]!;
          const focused = index === state.index;
          const color = focused ? t.colors.accent : t.colors.textMuted;
          const label = typeof options.title === 'string' ? options.title : route.name;
          return (
            <PressableScale
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={label}
              pressedScale={0.94}
              onPress={() => {
                const event = emitter.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) navigateToTab(route.key);
              }}
              style={{
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                paddingVertical: 4,
                gap: 2,
              }}>
              {options.tabBarIcon?.({ focused, color, size: 22 })}
              <ThemedText
                variant="caption"
                numberOfLines={1}
                style={{
                  color,
                  fontFamily: focused ? t.typography.family.semibold : t.typography.family.medium,
                  fontSize: 11,
                }}>
                {label}
              </ThemedText>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}
