/** Board colour themes (ТЗ §10: 6–8 тем доски, now 12). */
export interface BoardTheme {
  id: string;
  light: string;
  dark: string;
  /** Last move highlight (translucent, drawn over the square). */
  lastMove: string;
  /** Selected piece square. */
  selected: string;
  /** Legal move dots / capture rings. */
  hint: string;
  /** Square under a dragged piece. */
  hover: string;
  /** Glow under a king in check. */
  check: string;
  /** Wrong move flash. */
  wrong: string;
}

export const boardThemes = {
  graphite: {
    id: 'graphite',
    light: '#E8E8E8',
    dark: '#9A9A9A',
    lastMove: 'rgba(245, 184, 61, 0.5)',
    selected: 'rgba(245, 184, 61, 0.65)',
    hint: 'rgba(0, 0, 0, 0.28)',
    hover: 'rgba(255, 255, 255, 0.4)',
    check: '#FF453A',
    wrong: 'rgba(255, 69, 58, 0.6)',
  },
  night: {
    id: 'night',
    light: '#DDE3EE',
    dark: '#7D8DAE',
    lastMove: 'rgba(245, 184, 61, 0.5)',
    selected: 'rgba(245, 184, 61, 0.65)',
    hint: 'rgba(14, 18, 32, 0.32)',
    hover: 'rgba(255, 255, 255, 0.35)',
    check: '#FF453A',
    wrong: 'rgba(255, 69, 58, 0.6)',
  },
  green: {
    id: 'green',
    light: '#EBECD0',
    dark: '#739552',
    lastMove: 'rgba(255, 214, 51, 0.45)',
    selected: 'rgba(255, 214, 51, 0.6)',
    hint: 'rgba(20, 30, 20, 0.28)',
    hover: 'rgba(255, 255, 255, 0.35)',
    check: '#FF3B30',
    wrong: 'rgba(240, 60, 50, 0.6)',
  },
  wood: {
    id: 'wood',
    light: '#F0D9B5',
    dark: '#B58863',
    lastMove: 'rgba(155, 199, 0, 0.42)',
    selected: 'rgba(20, 85, 30, 0.5)',
    hint: 'rgba(20, 85, 30, 0.45)',
    hover: 'rgba(255, 255, 255, 0.35)',
    check: '#FF3B30',
    wrong: 'rgba(240, 60, 50, 0.6)',
  },
  blue: {
    id: 'blue',
    light: '#DEE3E6',
    dark: '#8CA2AD',
    lastMove: 'rgba(91, 140, 255, 0.4)',
    selected: 'rgba(91, 140, 255, 0.55)',
    hint: 'rgba(15, 30, 60, 0.3)',
    hover: 'rgba(255, 255, 255, 0.4)',
    check: '#FF3B30',
    wrong: 'rgba(240, 60, 50, 0.6)',
  },
  slate: {
    id: 'slate',
    light: '#9AA3B5',
    dark: '#596275',
    lastMove: 'rgba(245, 196, 81, 0.45)',
    selected: 'rgba(245, 196, 81, 0.6)',
    hint: 'rgba(10, 12, 20, 0.35)',
    hover: 'rgba(255, 255, 255, 0.3)',
    check: '#FF453A',
    wrong: 'rgba(255, 69, 58, 0.6)',
  },
  sand: {
    id: 'sand',
    light: '#EEE3CC',
    dark: '#C2A878',
    lastMove: 'rgba(120, 170, 60, 0.42)',
    selected: 'rgba(120, 170, 60, 0.55)',
    hint: 'rgba(60, 40, 10, 0.3)',
    hover: 'rgba(255, 255, 255, 0.35)',
    check: '#FF453A',
    wrong: 'rgba(255, 69, 58, 0.6)',
  },
  walnut: {
    id: 'walnut',
    light: '#D6B48C',
    dark: '#8B5A3C',
    lastMove: 'rgba(155, 199, 0, 0.42)',
    selected: 'rgba(155, 199, 0, 0.55)',
    hint: 'rgba(30, 15, 5, 0.35)',
    hover: 'rgba(255, 255, 255, 0.35)',
    check: '#FF453A',
    wrong: 'rgba(255, 69, 58, 0.6)',
  },
  ocean: {
    id: 'ocean',
    light: '#DCECEC',
    dark: '#5E9A9C',
    lastMove: 'rgba(245, 184, 61, 0.5)',
    selected: 'rgba(245, 184, 61, 0.65)',
    hint: 'rgba(5, 30, 35, 0.3)',
    hover: 'rgba(255, 255, 255, 0.35)',
    check: '#FF453A',
    wrong: 'rgba(255, 69, 58, 0.6)',
  },
  lavender: {
    id: 'lavender',
    light: '#ECE6F4',
    dark: '#9A86BE',
    lastMove: 'rgba(245, 184, 61, 0.5)',
    selected: 'rgba(245, 184, 61, 0.65)',
    hint: 'rgba(30, 15, 50, 0.3)',
    hover: 'rgba(255, 255, 255, 0.35)',
    check: '#FF453A',
    wrong: 'rgba(255, 69, 58, 0.6)',
  },
  coral: {
    id: 'coral',
    light: '#F4E4DC',
    dark: '#D08B74',
    lastMove: 'rgba(90, 140, 255, 0.4)',
    selected: 'rgba(90, 140, 255, 0.55)',
    hint: 'rgba(50, 15, 5, 0.3)',
    hover: 'rgba(255, 255, 255, 0.35)',
    check: '#FF453A',
    wrong: 'rgba(255, 69, 58, 0.6)',
  },
  ice: {
    id: 'ice',
    light: '#F0F4F8',
    dark: '#A9BCD0',
    lastMove: 'rgba(245, 184, 61, 0.5)',
    selected: 'rgba(245, 184, 61, 0.65)',
    hint: 'rgba(15, 30, 55, 0.3)',
    hover: 'rgba(255, 255, 255, 0.35)',
    check: '#FF453A',
    wrong: 'rgba(255, 69, 58, 0.6)',
  },
} as const satisfies Record<string, BoardTheme>;

export type BoardThemeId = keyof typeof boardThemes;
export const BOARD_THEME_IDS = Object.keys(boardThemes) as BoardThemeId[];
