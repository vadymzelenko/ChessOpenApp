import {
  type AnimationSpeed,
  BOARD_THEME_IDS,
  Button,
  Card,
  Check,
  type MoveInputMode,
  PIECE_SET_IDS,
  Play,
  Screen,
  SegmentedControl,
  THEME_NAMES,
  ThemedText,
  type ThemePreference,
  ToggleRow,
  useTheme,
} from '@chess-open/ui';
import { useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, Pressable, View } from 'react-native';

import { AccountCard } from '@/components/AccountCard';
import { BackButton } from '@/components/BackButton';
import {
  BoardPreview,
  BoardSwatch,
  LANGUAGE_NAMES,
  PieceSetSwatch,
  ThemeSwatch,
} from '@/components/SettingsParts';
import { canVibrate, haptic, playSound } from '@/services/feedback';
import { useSettings, type LanguageSetting, type SoundSet } from '@/store/settings';

const SECTIONS = ['account', 'appearance', 'board', 'play', 'sound', 'language'] as const;
type Section = (typeof SECTIONS)[number];

export function generateStaticParams(): { section: string }[] {
  return SECTIONS.map((section) => ({ section }));
}

const TITLE_KEY: Record<Section, string> = {
  account: 'settings.sectionAccount',
  appearance: 'settings.sectionAppearance',
  board: 'settings.sectionBoard',
  play: 'settings.sectionPlay',
  sound: 'settings.sectionSound',
  language: 'settings.sectionLanguage',
};

/** One settings section on its own page. */
export default function PrefsScreen() {
  const { t } = useTranslation();
  const { section: raw } = useLocalSearchParams<{ section: string }>();
  const section: Section = (SECTIONS as readonly string[]).includes(raw)
    ? (raw as Section)
    : 'appearance';
  const [width, setWidth] = useState(0);

  let body: ReactNode = null;
  if (width > 0) {
    if (section === 'account') body = <AccountCard />;
    else if (section === 'appearance') body = <Appearance width={width} />;
    else if (section === 'board') body = <BoardSection width={width} />;
    else if (section === 'play') body = <PlaySection />;
    else if (section === 'sound') body = <SoundSection />;
    else body = <LanguageSection />;
  }

  return (
    <Screen
      title={t(TITLE_KEY[section])}
      right={<BackButton href="/settings" />}
      contentStyle={{ maxWidth: 680 }}>
      <View style={{ gap: 12 }} onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}>
        {body}
      </View>
    </Screen>
  );
}

function Label({ children }: { children: string }) {
  const theme = useTheme();
  return (
    <ThemedText variant="label" tone="textMuted" style={{ marginTop: theme.spacing.xs }}>
      {children}
    </ThemedText>
  );
}

/** Fixed-width grid cells that fill the row. */
function cells(width: number, min: number, gap: number) {
  const n = Math.max(2, Math.floor((width + gap) / (min + gap)));
  return Math.floor((width - gap * (n - 1)) / n);
}

function Appearance({ width }: { width: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const s = useSettings();
  const gap = theme.spacing.sm;
  // Six themes: always two even rows of three.
  const w = Math.floor((width - gap * 2) / 3);
  const speedOptions: { value: AnimationSpeed; label: string }[] = [
    { value: 'fast', label: t('settings.animationsFast') },
    { value: 'normal', label: t('settings.animationsNormal') },
    { value: 'off', label: t('settings.animationsOff') },
  ];
  const setTheme = (v: ThemePreference) => s.set('theme', v);
  return (
    <>
      <Label>{t('settings.appTheme')}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
        {THEME_NAMES.map((name) => (
          <ThemeSwatch
            key={name}
            name={name}
            label={t(`settings.themes.${name}`)}
            selected={s.theme === name}
            onPress={() => setTheme(name)}
            width={w}
          />
        ))}
      </View>
      <RadioRow
        label={t('settings.themeAuto')}
        hint={t('settings.themeAutoHint')}
        selected={s.theme === 'system'}
        onPress={() => setTheme('system')}
      />
      <Label>{t('settings.animations')}</Label>
      <SegmentedControl
        accessibilityLabel={t('settings.animations')}
        options={speedOptions}
        value={s.animationSpeed}
        onChange={(v) => s.set('animationSpeed', v)}
      />
      <ThemedText variant="caption" tone="textMuted">
        {t('settings.reduceMotionNote')}
      </ThemedText>
    </>
  );
}

function BoardSection({ width }: { width: number }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const s = useSettings();
  const gap = theme.spacing.sm;
  return (
    <>
      <BoardPreview boardTheme={s.boardTheme} pieceSet={s.pieceSet} width={Math.min(width, 360)} />
      <Label>{t('settings.boardTheme')}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
        {BOARD_THEME_IDS.map((id) => (
          <BoardSwatch
            key={id}
            id={id}
            label={t(`settings.boards.${id}`)}
            selected={s.boardTheme === id}
            onPress={() => s.set('boardTheme', id)}
            width={cells(width, 72, gap)}
          />
        ))}
      </View>
      <Label>{t('settings.pieceSet')}</Label>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
        {PIECE_SET_IDS.map((id) => (
          <PieceSetSwatch
            key={id}
            id={id}
            boardTheme={s.boardTheme}
            selected={s.pieceSet === id}
            onPress={() => s.set('pieceSet', id)}
            width={cells(width, 92, gap)}
          />
        ))}
      </View>
      <ToggleRow
        label={t('settings.coordinates')}
        value={s.showCoordinates}
        onChange={(v) => s.set('showCoordinates', v)}
      />
    </>
  );
}

function PlaySection() {
  const { t } = useTranslation();
  const s = useSettings();
  const inputOptions: { value: MoveInputMode; label: string }[] = [
    { value: 'drag', label: t('settings.moveInputDrag') },
    { value: 'tap', label: t('settings.moveInputTap') },
    { value: 'both', label: t('settings.moveInputBoth') },
  ];
  return (
    <>
      <Label>{t('settings.moveInput')}</Label>
      <SegmentedControl
        accessibilityLabel={t('settings.moveInput')}
        options={inputOptions}
        value={s.moveInput}
        onChange={(v) => s.set('moveInput', v)}
      />
      <Card>
        <ToggleRow
          label={t('settings.strictMoves')}
          hint={t('settings.strictMovesHint')}
          value={s.strictMoves}
          onChange={(v) => s.set('strictMoves', v)}
        />
        <ToggleRow
          label={t('settings.legalMoves')}
          value={s.showLegalMoves}
          onChange={(v) => s.set('showLegalMoves', v)}
        />
        <ToggleRow
          label={t('settings.autoQueen')}
          hint={t('settings.autoQueenHint')}
          value={s.autoQueen}
          onChange={(v) => s.set('autoQueen', v)}
        />
      </Card>
    </>
  );
}

function SoundSection() {
  const { t } = useTranslation();
  const theme = useTheme();
  const s = useSettings();
  const options: { value: SoundSet; label: string }[] = [
    { value: 'wood', label: t('settings.soundWood') },
    { value: 'soft', label: t('settings.soundSoft') },
    { value: 'marimba', label: t('settings.soundMarimba') },
    { value: 'off', label: t('settings.soundOff') },
  ];
  const vibrate = canVibrate();
  const demo = () => {
    playSound('move');
    setTimeout(() => playSound('capture'), 350);
    setTimeout(() => playSound('correct'), 800);
  };
  return (
    <>
      <Label>{t('settings.sound')}</Label>
      {options.map((o) => (
        <RadioRow
          key={o.value}
          label={o.label}
          selected={s.soundSet === o.value}
          onPress={() => {
            s.set('soundSet', o.value);
            if (o.value !== 'off') setTimeout(demo, 0);
          }}
        />
      ))}
      {s.soundSet !== 'off' ? (
        <Button
          icon={Play}
          label={t('settings.test')}
          onPress={demo}
          style={{ alignSelf: 'flex-start' }}
        />
      ) : null}
      <Label>{t('settings.haptics')}</Label>
      {vibrate ? (
        <Card>
          <ToggleRow
            label={t('settings.haptics')}
            value={s.haptics}
            onChange={(v) => {
              s.set('haptics', v);
              if (v) setTimeout(() => haptic('success'), 0);
            }}
          />
        </Card>
      ) : null}
      <ThemedText variant="caption" tone="textMuted" style={{ marginTop: theme.spacing.xs }}>
        {vibrate
          ? Platform.OS === 'web'
            ? t('settings.hapticsWebNote')
            : ''
          : t('settings.vibrationUnsupported')}
      </ThemedText>
    </>
  );
}

function LanguageSection() {
  const { t } = useTranslation();
  const s = useSettings();
  const options: { value: LanguageSetting; label: string }[] = [
    { value: 'auto', label: t('settings.languageAuto') },
    ...(Object.keys(LANGUAGE_NAMES) as (keyof typeof LANGUAGE_NAMES)[]).map((k) => ({
      value: k,
      label: LANGUAGE_NAMES[k],
    })),
  ];
  return (
    <>
      {options.map((o) => (
        <RadioRow
          key={o.value}
          label={o.label}
          selected={s.language === o.value}
          onPress={() => s.set('language', o.value)}
        />
      ))}
    </>
  );
}

function RadioRow({
  label,
  hint,
  selected,
  onPress,
}: {
  label: string;
  hint?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const theme = useTheme();
  const c = theme.colors;
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        minHeight: 52,
        paddingHorizontal: theme.spacing.lg,
        paddingVertical: theme.spacing.sm,
        borderRadius: theme.radii.lg,
        borderWidth: 1,
        borderColor: selected ? c.accent : c.border,
        backgroundColor: pressed ? c.surfaceRaised : c.surface,
      })}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <ThemedText>{label}</ThemedText>
        {hint ? (
          <ThemedText variant="caption" tone="textMuted">
            {hint}
          </ThemedText>
        ) : null}
      </View>
      {selected ? <Check color={c.accent} size={18} /> : null}
    </Pressable>
  );
}
