import {
  BookOpen,
  Crown,
  House,
  type AppIcon,
  Microscope,
  Settings,
  Target,
  useTheme,
} from '@chess-open/ui';
import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import type { ColorValue } from 'react-native';

import { TabBar } from '@/components/TabBar';

const tabIcon = (Icon: AppIcon) => {
  function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <Icon color={String(color)} size={22} weight={focused ? 'fill' : 'regular'} />;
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
        // Tabs mount on first visit and switch instantly: mounting every tab
        // (boards included) up front made phones stutter on start.
        lazy: true,
        animation: 'none',
        sceneStyle: { backgroundColor: t.colors.background },
      }}>
      <Tabs.Screen name="index" options={{ title: tr('tabs.home'), tabBarIcon: tabIcon(House) }} />
      <Tabs.Screen
        name="openings"
        options={{ title: tr('tabs.openings'), tabBarIcon: tabIcon(BookOpen) }}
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
