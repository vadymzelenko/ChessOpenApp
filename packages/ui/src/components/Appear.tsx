import { useEffect, useState, type ReactNode } from 'react';
import { Platform, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '../theme/ThemeProvider';
import { entranceAnimationsEnabled } from './entrance';

export interface AppearProps {
  children: ReactNode;
  /** Position in a list: each step delays the entrance a little (stagger). */
  index?: number;
  style?: StyleProp<ViewStyle>;
}

const RISE = 14;

/**
 * Entrance animation for tiles: fade + slight rise, staggered by `index`.
 * Disabled with the «выкл» animation setting or OS reduce motion.
 */
export function Appear({ children, index = 0, style }: AppearProps) {
  const t = useTheme();
  // Decided once at mount: elements present at page load never animate in.
  const [animate] = useState(entranceAnimationsEnabled);
  if (t.animationsDisabled || !animate)
    return <Animated.View style={style}>{children}</Animated.View>;
  const duration = Math.max(180, t.durations.screenTransition + 60);
  const delay = Math.min(index, 8) * 45;
  // Web: layout animations (`entering`) can take the element out of the flow in
  // Safari, so later content overlaps it. Animate opacity/transform only.
  if (Platform.OS === 'web')
    return (
      <WebAppear duration={duration} delay={delay} style={style}>
        {children}
      </WebAppear>
    );
  const entering = FadeInDown.duration(duration)
    .delay(delay)
    .withInitialValues({ transform: [{ translateY: RISE }] });
  return (
    <Animated.View entering={entering} style={style}>
      {children}
    </Animated.View>
  );
}

function WebAppear({
  children,
  duration,
  delay,
  style,
}: {
  children: ReactNode;
  duration: number;
  delay: number;
  style?: StyleProp<ViewStyle>;
}) {
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.set(withDelay(delay, withTiming(1, { duration })));
  }, [progress, delay, duration]);
  const animated = useAnimatedStyle(() => ({
    opacity: progress.get(),
    transform: [{ translateY: (1 - progress.get()) * RISE }],
  }));
  return <Animated.View style={[style, animated]}>{children}</Animated.View>;
}
