import {
  baseDurations,
  contrastRatio,
  createTheme,
  hexToRgb,
  palettes,
  resolveThemeName,
  scaleDurations,
  type ColorTokens,
  isDarkTheme,
  THEME_NAMES,
  TINT_NAMES,
  tintsFor,
  withAlpha,
} from './tokens';

const AA_TEXT = 4.5;
const AA_UI = 3;

describe('palettes', () => {
  it.each(THEME_NAMES)('%s defines exactly the same tokens as dark', (name) => {
    expect(Object.keys(palettes[name]).sort()).toEqual(Object.keys(palettes.dark).sort());
  });

  describe.each(THEME_NAMES)('%s theme contrast (WCAG AA)', (name) => {
    const c: ColorTokens = palettes[name];

    it.each(['background', 'surface', 'surfaceRaised'] as const)(
      'text and textMuted on %s',
      (bg) => {
        expect(contrastRatio(c.text, c[bg])).toBeGreaterThanOrEqual(AA_TEXT);
        expect(contrastRatio(c.textMuted, c[bg])).toBeGreaterThanOrEqual(AA_TEXT);
      },
    );

    it('onAccent on accent', () => {
      expect(contrastRatio(c.onAccent, c.accent)).toBeGreaterThanOrEqual(AA_TEXT);
    });

    it.each([
      'accent',
      'success',
      'warning',
      'danger',
      'verified',
      'generated',
      'boss',
      'bonus',
    ] as const)('%s is visible on background and surface', (key) => {
      expect(contrastRatio(c[key], c.background)).toBeGreaterThanOrEqual(AA_UI);
      expect(contrastRatio(c[key], c.surface)).toBeGreaterThanOrEqual(AA_UI);
    });

    it.each(TINT_NAMES)('tint %s is readable on background and surface', (tint) => {
      const fg = tintsFor(name)[tint];
      expect(contrastRatio(fg, c.background)).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrastRatio(fg, c.surface)).toBeGreaterThanOrEqual(AA_TEXT);
    });
  });
});

describe('theme helpers', () => {
  it('marks dark and light themes', () => {
    expect(isDarkTheme('dark')).toBe(true);
    expect(isDarkTheme('midnight')).toBe(true);
    expect(isDarkTheme('light')).toBe(false);
    expect(isDarkTheme('sepia')).toBe(false);
    expect(createTheme('sepia').dark).toBe(false);
  });

  it('withAlpha builds rgba', () => {
    expect(withAlpha('#FF8000', 0.5)).toBe('rgba(255, 128, 0, 0.5)');
  });
});

describe('resolveThemeName', () => {
  it('honours an explicit preference', () => {
    expect(resolveThemeName('light', 'dark')).toBe('light');
    expect(resolveThemeName('dark', 'light')).toBe('dark');
  });

  it('follows the system when preference is "system"', () => {
    expect(resolveThemeName('system', 'light')).toBe('light');
    expect(resolveThemeName('system', 'dark')).toBe('dark');
  });

  it('defaults to dark when the system scheme is unknown', () => {
    expect(resolveThemeName('system', null)).toBe('dark');
    expect(resolveThemeName('system', undefined)).toBe('dark');
  });
});

describe('scaleDurations', () => {
  it('keeps base values at normal speed', () => {
    expect(scaleDurations('normal', false)).toEqual(baseDurations);
  });

  it('shortens every duration at fast speed', () => {
    const fast = scaleDurations('fast', false);
    for (const key of Object.keys(baseDurations) as (keyof typeof baseDurations)[]) {
      expect(fast[key]).toBeLessThan(baseDurations[key]);
      expect(fast[key]).toBeGreaterThan(0);
    }
  });

  it('zeroes everything when off or when OS reduce-motion is on', () => {
    for (const d of [scaleDurations('off', false), scaleDurations('normal', true)]) {
      expect(Object.values(d).every((v) => v === 0)).toBe(true);
    }
  });

  it('matches ТЗ §10 ranges at normal speed', () => {
    expect(baseDurations.move).toBeGreaterThanOrEqual(150);
    expect(baseDurations.move).toBeLessThanOrEqual(220);
    expect(baseDurations.capture).toBe(150);
    expect(baseDurations.wrongMove).toBe(250);
    expect(baseDurations.lineComplete).toBe(800);
  });
});

describe('createTheme', () => {
  it('builds a theme with the requested palette and flags disabled animations', () => {
    const t = createTheme('light', 'off');
    expect(t.colors).toBe(palettes.light);
    expect(t.animationsDisabled).toBe(true);
    expect(createTheme('dark').animationsDisabled).toBe(false);
  });
});

describe('hexToRgb', () => {
  it('parses short and long forms', () => {
    expect(hexToRgb('#fff')).toEqual([255, 255, 255]);
    expect(hexToRgb('#0F1115')).toEqual([15, 17, 21]);
  });

  it('rejects invalid input', () => {
    expect(() => hexToRgb('red')).toThrow();
  });
});
