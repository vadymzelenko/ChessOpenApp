import {
  Button,
  ChessKnight,
  Globe,
  Info,
  LayoutGrid,
  Palette,
  pieceSets,
  Screen,
  UserCircle,
  Volume2,
  useTheme,
} from '@chess-open/ui';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { LANGUAGE_NAMES, MenuGroup, MenuRow } from '@/components/SettingsParts';
import { syncConfigured } from '@/services/supabase';
import { useAccount } from '@/services/sync';
import { useSettings } from '@/store/settings';

/** Settings: a short menu; every section opens its own page (/prefs/<section>). */
export default function SettingsScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const s = useSettings();
  const account = useAccount();

  const themeLabel =
    s.theme === 'system' ? t('settings.themeAuto') : t(`settings.themes.${s.theme}`);
  const soundLabel = {
    wood: t('settings.soundWood'),
    soft: t('settings.soundSoft'),
    marimba: t('settings.soundMarimba'),
    off: t('settings.soundOff'),
  }[s.soundSet];
  const inputLabel = {
    drag: t('settings.moveInputDrag'),
    tap: t('settings.moveInputTap'),
    both: t('settings.moveInputBoth'),
  }[s.moveInput];
  const languageLabel =
    s.language === 'auto' ? t('settings.languageAuto') : LANGUAGE_NAMES[s.language];
  const accountLabel = !syncConfigured
    ? t('settings.syncOff')
    : (account.email ?? t('settings.signedOut'));
  const go = (section: string) => router.push(`/prefs/${section}`);

  return (
    <Screen title={t('tabs.settings')} contentStyle={{ maxWidth: 680 }}>
      <MenuGroup>
        <MenuRow
          first
          icon={UserCircle}
          title={t('settings.sectionAccount')}
          value={accountLabel}
          onPress={() => go('account')}
        />
      </MenuGroup>
      <MenuGroup>
        <MenuRow
          first
          icon={Palette}
          title={t('settings.sectionAppearance')}
          value={themeLabel}
          onPress={() => go('appearance')}
        />
        <MenuRow
          icon={LayoutGrid}
          title={t('settings.sectionBoard')}
          value={pieceSets[s.pieceSet].name}
          onPress={() => go('board')}
        />
        <MenuRow
          icon={ChessKnight}
          title={t('settings.sectionPlay')}
          value={inputLabel}
          onPress={() => go('play')}
        />
        <MenuRow
          icon={Volume2}
          title={t('settings.sectionSound')}
          value={soundLabel}
          onPress={() => go('sound')}
        />
        <MenuRow
          icon={Globe}
          title={t('settings.sectionLanguage')}
          value={languageLabel}
          onPress={() => go('language')}
        />
      </MenuGroup>
      <MenuGroup>
        <MenuRow
          first
          icon={Info}
          title={t('settings.sectionAbout')}
          onPress={() => router.push('/licenses')}
        />
      </MenuGroup>
      <View style={{ marginTop: theme.spacing.sm }}>
        <Button
          variant="ghost"
          label={t('settings.reset')}
          onPress={s.reset}
          style={{ alignSelf: 'flex-start' }}
        />
      </View>
    </Screen>
  );
}
