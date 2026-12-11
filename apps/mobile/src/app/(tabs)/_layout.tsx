import {
  BookOpen,
  Crown,
  type AppIcon,
  Microscope,
  Settings,
  Target,
  useTheme,
} from '@chess-open/ui';
import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Animated, Dimensions, Easing, type ColorValue } from 'react-native';

import { TabBar } from '@/components/TabBar';

/**
 * Tab transition: a full-width slider. Neighbouring tabs slide in from the side
 * they are on; nothing fades to transparent, so there is no flash between screens.
 */
function slideInterpolator({ current }: { current: { progress: Animated.Value } }) {
  const width = Dimensions.get('window').width;
  return {
    sceneStyle: {
      transform: [
        {
          translateX: current.progress.interpolate({
            inputRange: [-1, 0, 1],
            outputRange: [-width, 0, width],
          }),
        },
      ],
    },
  };
}

const tabIcon = (Icon: AppIcon) => {
  function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <Icon color={String(color)} size={24} weight={focused ? 'fill' : 'regular'} />;
  }
  return TabIcon;
};

export default function TabsLayout() {
  const t = useTheme();
  const { t: tr } = useTranslation();
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{
        // Screens draw their own large titles (see <Screen title>).
        headerShown: false,
        // Mount all tabs up front so the slider never reveals an empty screen.
        lazy: false,
        sceneStyle: { backgroundColor: t.colors.background },
        ...(t.animationsDisabled
          ? { animation: 'none' as const }
          : {
              sceneStyleInterpolator: slideInterpolator,
              transitionSpec: {
                animation: 'timing' as const,
                config: {
                  duration: t.durations.screenTransition,
                  easing: Easing.out(Easing.cubic),
                },
              },
            }),
      }}>
      <Tabs.Screen
        name="index"
        options={{ title: tr('tabs.course'), tabBarIcon: tabIcon(BookOpen) }}
      />
      <Tabs.Screen
        name="tactics"
        options={{ title: tr('tabs.tactics'), tabBarIcon: tabIcon(Target) }}
      />
      <Tabs.Screen
        name="endgame"
        options={{ title: tr('tabs.endgame'), tabBarIcon: tabIcon(Crown) }}
      />
      <Tabs.Screen
        name="analysis"
        options={{ title: tr('tabs.analysis'), tabBarIcon: tabIcon(Microscope) }}
      />
      <Tabs.Screen
        name="settings"
        options={{ title: tr('tabs.settings'), tabBarIcon: tabIcon(Settings) }}
      />
    </Tabs>
  );
}
