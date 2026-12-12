/**
 * Design tokens — the single source of truth for colours, spacing, radii,
 * typography and animation timings (ТЗ §10 «Дизайн-система на токенах»).
 *
 * This file is pure data + pure functions: no React / React Native imports,
 * so it is unit-testable and usable from anywhere.
 */

/** App colour themes. `dark` (soft graphite) is the default. */
export const THEME_NAMES = ['dark', 'oled', 'midnight', 'forest', 'light', 'sepia'] as const;
export type ThemeName = (typeof THEME_NAMES)[number];
/** User preference. `system` follows the OS setting. */
export type ThemePreference = ThemeName | 'system';
/** «Скорость анимаций: быстро / норма / выкл» (ТЗ §10). */
export type AnimationSpeed = 'fast' | 'normal' | 'off';

export interface ColorTokens {
  /** Screen background. */
  background: string;
  /** Cards, tiles, panels. */
  surface: string;
  /** Elevated elements on top of a surface (dialogs, pressed tiles). */
  surfaceRaised: string;
  border: string;
  text: string;
  /** Secondary text; must still pass WCAG AA on background and surface. */
  textMuted: string;
  accent: string;
  /** Text/icon colour placed on top of `accent`. */
  onAccent: string;
  success: string;
  warning: string;
  danger: string;
  /** ⭐ Content reviewed by a human (ТЗ §1 «Честность»). */
  verified: string;
  /** ⚙ Content generated from statistics. */
  generated: string;
  /** Chapter exam («boss») cards. */
  boss: string;
  /** Bonus (traps) cards. */
  bonus: string;
  /** Translucent layer behind modals. */
  overlay: string;
}

// Colour is kept for meaning: green/red feedback, amber stars, tinted cards.
const darkSemantic = {
  success: '#4CC38A',
  warning: '#F5A524',
  danger: '#FF6166',
  verified: '#F5B83D',
  generated: '#8F8F8F',
  boss: '#A594F9',
  bonus: '#FF8A4C',
  overlay: 'rgba(0, 0, 0, 0.6)',
} as const;
const lightSemantic = {
  success: '#17804C',
  warning: '#A35200',
  danger: '#D12B31',
  verified: '#A35F00',
  generated: '#6E6E6E',
  boss: '#6E56CF',
  bonus: '#C2410C',
  overlay: 'rgba(0, 0, 0, 0.4)',
} as const;

export const palettes: Record<ThemeName, ColorTokens> = {
  // Soft graphite (zinc): calmer than pure black, still minimal.
  dark: {
    background: '#131316',
    surface: '#1A1A1E',
    surfaceRaised: '#242429',
    border: '#2E2E34',
    text: '#E6E6E9',
    textMuted: '#A1A1AA',
    accent: '#E6E6E9',
    onAccent: '#18181B',
    ...darkSemantic,
  },
  // Pure black for OLED screens (the previous default).
  oled: {
    background: '#000000',
    surface: '#0A0A0A',
    surfaceRaised: '#171717',
    border: '#262626',
    text: '#EDEDED',
    textMuted: '#A1A1A1',
    accent: '#EDEDED',
    onAccent: '#0A0A0A',
    ...darkSemantic,
    overlay: 'rgba(0, 0, 0, 0.72)',
  },
  midnight: {
    background: '#0F1524',
    surface: '#161E31',
    surfaceRaised: '#1F2940',
    border: '#2B3650',
    text: '#E6EAF2',
    textMuted: '#9DA9C2',
    accent: '#8AB4FF',
    onAccent: '#0F1524',
    ...darkSemantic,
  },
  forest: {
    background: '#101613',
    surface: '#16201B',
    surfaceRaised: '#1F2C25',
    border: '#2B3B32',
    text: '#E3EDE6',
    textMuted: '#9EB3A6',
    accent: '#7FD6A4',
    onAccent: '#101613',
    ...darkSemantic,
  },
  light: {
    background: '#FAFAFA',
    surface: '#FFFFFF',
    surfaceRaised: '#F2F2F3',
    border: '#E4E4E7',
    text: '#18181B',
    textMuted: '#62626B',
    accent: '#18181B',
    onAccent: '#FFFFFF',
    ...lightSemantic,
  },
  // Warm paper.
  sepia: {
    background: '#F5EEDF',
    surface: '#FBF7EE',
    surfaceRaised: '#EDE3CF',
    border: '#DDD0B6',
    text: '#2B2418',
    textMuted: '#655842',
    accent: '#7A4E24',
    onAccent: '#FFFFFF',
    ...lightSemantic,
    success: '#15703F',
    verified: '#8F5200',
    warning: '#8F4700',
    bonus: '#B03A08',
    generated: '#655F55',
  },
};

/** Dark themes get light status-bar icons and the dark navigation theme. */
export function isDarkTheme(name: ThemeName): boolean {
  return name !== 'light' && name !== 'sepia';
}

/** Colourful accents for suggestion cards on the home screen. */
export const TINT_NAMES = ['blue', 'green', 'amber', 'purple', 'rose', 'teal'] as const;
export type TintName = (typeof TINT_NAMES)[number];

const darkTints: Record<TintName, string> = {
  blue: '#6EA8FE',
  green: '#4ADE80',
  amber: '#FBBF24',
  purple: '#B197FC',
  rose: '#FB7185',
  teal: '#2DD4BF',
};
const lightTints: Record<TintName, string> = {
  blue: '#1D5FD1',
  green: '#167A3E',
  amber: '#9A5B00',
  purple: '#6D3FD6',
  rose: '#C8193C',
  teal: '#0E7268',
};

export function tintsFor(name: ThemeName): Record<TintName, string> {
  return isDarkTheme(name) ? darkTints : lightTints;
}

/** `#RRGGBB` + alpha (0..1) → `rgba(...)`. */
export function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** 4-pt spacing scale. */
export const spacing = {
  none: 0,
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const radii = {
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  pill: 999,
} as const;

/**
 * Font: Geist (SIL OFL 1.1, ТЗ §12; Latin + Cyrillic), loaded by the app from
 * @expo-google-fonts/geist. Android ignores fontWeight for custom fonts, so every
 * weight is its own family.
 */
export const fontFamilies = {
  regular: 'Geist_400Regular',
  medium: 'Geist_500Medium',
  semibold: 'Geist_600SemiBold',
  bold: 'Geist_700Bold',
  extrabold: 'Geist_700Bold',
} as const;
export type FontWeightName = keyof typeof fontFamilies;

export const typography = {
  family: fontFamilies,
  size: {
    xs: 12,
    sm: 14,
    md: 16,
    lg: 20,
    xl: 24,
    xxl: 32,
  },
  lineHeight: {
    xs: 16,
    sm: 20,
    md: 24,
    lg: 28,
    xl: 32,
    xxl: 40,
  },
} as const;

/**
 * Base animation durations in ms at «норма» speed (ТЗ §10, таблица анимаций).
 * Always read them through `theme.durations`, which applies the user's speed
 * setting and the OS «reduce motion» flag.
 */
export const baseDurations = {
  /** Piece slides to its square with easing (150–220 ms). */
  move: 180,
  /** Captured piece shrinks and fades. */
  capture: 150,
  /** Piece springs back, board shakes, square flashes red. */
  wrongMove: 250,
  /** Move-grade «stamp» pops in (scale 0 → 1.2 → 1). */
  stamp: 300,
  /** Red glow under the king in check. */
  checkPulse: 400,
  /** Confetti, progress bar fill, +XP. */
  lineComplete: 800,
  /** Evaluation bar height change. */
  evalBar: 300,
  /** Shared-element course tile → course screen. */
  screenTransition: 300,
  /** Generic small UI feedback (press, toggle). */
  ui: 150,
  /** Course arrow grows out of its start square after the move. */
  arrow: 320,
} as const;

export type DurationTokens = { -readonly [K in keyof typeof baseDurations]: number };

export const animationSpeedFactor: Record<AnimationSpeed, number> = {
  fast: 0.6,
  normal: 1,
  off: 0,
};

/** Board drag lift scale (ТЗ §10: «Фигура увеличивается (~1.15×)»). */
export const DRAG_SCALE = 1.15;

/**
 * Apply the animation-speed setting. «Reduce motion» on the OS forces `off`.
 * Returned values are integers; 0 means "jump to the end state immediately".
 */
export function scaleDurations(speed: AnimationSpeed, reduceMotion: boolean): DurationTokens {
  const factor = reduceMotion ? 0 : animationSpeedFactor[speed];
  const out = {} as DurationTokens;
  for (const key of Object.keys(baseDurations) as (keyof typeof baseDurations)[]) {
    out[key] = Math.round(baseDurations[key] * factor);
  }
  return out;
}

/** Which concrete theme to show. Dark is the default (ТЗ §10). */
export function resolveThemeName(
  preference: ThemePreference,
  systemScheme: 'dark' | 'light' | null | undefined,
): ThemeName {
  if (preference !== 'system') return preference;
  return systemScheme === 'light' ? 'light' : 'dark';
}

export interface Theme {
  name: ThemeName;
  /** Dark background (light status bar icons). */
  dark: boolean;
  colors: ColorTokens;
  /** Colourful accents for suggestion cards. */
  tints: Record<TintName, string>;
  spacing: typeof spacing;
  radii: typeof radii;
  typography: typeof typography;
  durations: DurationTokens;
  animationSpeed: AnimationSpeed;
  /** True when durations are all 0 (speed «выкл» or OS reduce motion). */
  animationsDisabled: boolean;
}

export function createTheme(
  name: ThemeName,
  speed: AnimationSpeed = 'normal',
  reduceMotion = false,
): Theme {
  const durations = scaleDurations(speed, reduceMotion);
  return {
    name,
    dark: isDarkTheme(name),
    colors: palettes[name],
    tints: tintsFor(name),
    spacing,
    radii,
    typography,
    durations,
    animationSpeed: speed,
    animationsDisabled: durations.move === 0,
  };
}

// ---------------------------------------------------------------------------
// Colour helpers (used by tests and by components that need contrast checks).
// ---------------------------------------------------------------------------

/** Parse `#RGB` / `#RRGGBB` to [r, g, b] in 0..255. */
export function hexToRgb(hex: string): [number, number, number] {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex);
  if (!m || !m[1]) throw new Error(`Not a hex colour: ${hex}`);
  let h = m[1];
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio between two opaque hex colours (1..21). */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}
