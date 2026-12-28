import {
  DEFAULT_PIECE_SET,
  boardThemes,
  palettes,
  pieceSets,
  type AnimationSpeed,
  type BoardThemeId,
  type MoveInputMode,
  type PieceSetId,
  type ThemePreference,
} from '@chess-open/ui';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { kvStorage } from '@/services/kvStorage';

export type SoundSet = 'wood' | 'soft' | 'marimba' | 'off';
export type LanguageSetting = 'auto' | 'ru' | 'uk' | 'pl' | 'en';

export interface Settings {
  theme: ThemePreference;
  animationSpeed: AnimationSpeed;
  boardTheme: BoardThemeId;
  pieceSet: PieceSetId;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  moveInput: MoveInputMode;
  autoQueen: boolean;
  /** Only the course move counts: no «also a strong move» notices. */
  strictMoves: boolean;
  soundSet: SoundSet;
  haptics: boolean;
  language: LanguageSetting;
  /** Opening block shown on the home screen. */
  activePack: string;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  animationSpeed: 'normal',
  boardTheme: 'graphite',
  pieceSet: DEFAULT_PIECE_SET,
  showCoordinates: true,
  showLegalMoves: true,
  moveInput: 'both',
  autoQueen: false,
  strictMoves: true,
  soundSet: 'wood',
  haptics: true,
  language: 'auto',
  activePack: 'london',
};

interface SettingsState extends Settings {
  set: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  reset: () => void;
}

/**
 * App settings (ТЗ §10 «Темы и настройки»), persisted locally.
 * On web the store hydrates after the first render (see RootLayout) so that
 * statically pre-rendered HTML matches the client markup.
 */
export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      set: (key, value) => set({ [key]: value } as Pick<Settings, typeof key>),
      reset: () => set(DEFAULT_SETTINGS),
    }),
    {
      name: 'settings',
      version: 4,
      storage: createJSONStorage(() => kvStorage),
      partialize: ({ set: _set, reset: _reset, ...rest }) => rest,
      migrate: (persisted, version) => {
        const p = persisted as Settings;
        // v3: the redesign replaced the old default green board.
        if (version < 3 && p.boardTheme === 'green') return { ...p, boardTheme: 'graphite' };
        // v4: the minimal redesign; the previous default board follows it.
        if (version < 4 && p.boardTheme === 'night') return { ...p, boardTheme: 'graphite' };
        return p;
      },
      // Unknown / missing keys fall back to defaults; values that no longer exist are dropped.
      merge: (persisted, current) => {
        const p = { ...(persisted as Partial<Settings>) };
        if (p.pieceSet && !(p.pieceSet in pieceSets)) delete p.pieceSet;
        if (p.boardTheme && !(p.boardTheme in boardThemes)) delete p.boardTheme;
        if (p.theme && p.theme !== 'system' && !(p.theme in palettes)) delete p.theme;
        if (p.soundSet && !['wood', 'soft', 'marimba', 'off'].includes(p.soundSet))
          delete p.soundSet;
        return { ...current, ...p };
      },
      skipHydration: Platform.OS === 'web',
    },
  ),
);
