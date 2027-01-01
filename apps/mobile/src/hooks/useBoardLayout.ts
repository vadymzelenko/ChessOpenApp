import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useScreenSize } from '@/hooks/useScreenWidth';

/** From this window width on, board screens put the board left and the panel right. */
export const WIDE_LAYOUT = 860;

interface BoardLayoutOptions {
  /** Phone: height taken by everything but the board and the panel (header, tabs, buttons). */
  phoneChrome?: number;
  /** Wide: vertical space kept free around the board (padding, a bottom tab bar…). */
  wideReserve?: number;
}

/**
 * One board size for every board screen, so the board looks the same in a lesson,
 * a drill, the analyzer or a coach game.
 * Phone: the full width when the height allows it, never smaller than 85 % of the width
 * (the panel below scrolls). Wide: a big board on the left, ≤ 720 px.
 */
export function useBoardLayout({ phoneChrome = 180, wideReserve = 64 }: BoardLayoutOptions = {}) {
  const { width, height } = useScreenSize();
  const insets = useSafeAreaInsets();
  const wide = width >= WIDE_LAYOUT;
  const size = wide
    ? Math.floor(Math.max(320, Math.min(720, width * 0.55, height - wideReserve)))
    : Math.floor(
        Math.max(
          220,
          Math.min(
            width - 8,
            640,
            Math.max(height - insets.top - insets.bottom - phoneChrome - 110, width * 0.85),
          ),
        ),
      );
  return { wide, size, width, height };
}
