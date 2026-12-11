import {
  Button,
  Card,
  CloudCheck,
  IconBadge,
  SignOut,
  ThemedText,
  UserCircle,
  useTheme,
} from '@chess-open/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';

import { syncConfigured } from '@/services/supabase';
import { sendLoginCode, signOut, syncNow, useAccount, verifyLoginCode } from '@/services/sync';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Account: sign in with an e-mail code (no password) to keep progress and
 * settings in sync between the phone and the laptop.
 */
export function AccountCard() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const c = theme.colors;
  const account = useAccount();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const input = {
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: theme.radii.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm + 2,
    color: c.text,
    backgroundColor: c.background,
    fontFamily: theme.typography.family.regular,
    fontSize: theme.typography.size.md,
  } as const;

  const run = async (fn: () => Promise<string | null>, onOk: () => void) => {
    setBusy(true);
    setError(null);
    const err = await fn();
    setBusy(false);
    if (err) setError(err);
    else onOk();
  };

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
      <IconBadge icon={UserCircle} color={c.accent} size={38} />
      <View style={{ flex: 1 }}>
        <ThemedText variant="heading">{t('account.title')}</ThemedText>
        <ThemedText variant="caption" tone="textMuted">
          {t('account.subtitle')}
        </ThemedText>
      </View>
    </View>
  );

  let body;
  if (!syncConfigured) {
    body = (
      <ThemedText variant="caption" tone="textMuted">
        {t('account.notConfigured')}
      </ThemedText>
    );
  } else if (account.email) {
    const time =
      account.lastSync !== null
        ? new Date(account.lastSync).toLocaleTimeString(i18n.language, {
            hour: '2-digit',
            minute: '2-digit',
          })
        : null;
    body = (
      <>
        <ThemedText>{t('account.signedInAs', { email: account.email })}</ThemedText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xs }}>
          {account.status === 'ok' ? <CloudCheck color={c.success} size={16} /> : null}
          <ThemedText
            variant="caption"
            tone={account.status === 'error' ? 'danger' : 'textMuted'}
            style={{ flex: 1 }}>
            {account.status === 'syncing'
              ? t('account.syncing')
              : account.status === 'error'
                ? t('account.syncError', { error: account.error ?? '' })
                : time
                  ? t('account.syncedAt', { time })
                  : t('account.syncSoon')}
          </ThemedText>
        </View>
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          <Button
            grow
            icon={CloudCheck}
            label={t('account.syncNow')}
            onPress={() => void syncNow()}
            disabled={account.status === 'syncing'}
          />
          <Button
            icon={SignOut}
            label={t('account.signOut')}
            onPress={() => void signOut()}
            variant="ghost"
          />
        </View>
      </>
    );
  } else if (step === 'email') {
    const valid = EMAIL_RE.test(email.trim());
    body = (
      <>
        <TextInput
          value={email}
          onChangeText={setEmail}
          placeholder={t('account.emailPlaceholder')}
          placeholderTextColor={c.textMuted}
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          inputMode="email"
          textContentType="emailAddress"
          accessibilityLabel={t('account.email')}
          style={input}
          onSubmitEditing={() =>
            valid &&
            void run(
              () => sendLoginCode(email),
              () => setStep('code'),
            )
          }
        />
        <Button
          variant="primary"
          label={busy ? t('account.sending') : t('account.getCode')}
          disabled={!valid || busy}
          onPress={() =>
            void run(
              () => sendLoginCode(email),
              () => setStep('code'),
            )
          }
        />
      </>
    );
  } else {
    const valid = /^\d{6,8}$/.test(code.trim());
    body = (
      <>
        <ThemedText variant="caption" tone="textMuted">
          {t('account.codeSent', { email: email.trim() })}
        </ThemedText>
        <TextInput
          value={code}
          onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 8))}
          placeholder="123456"
          placeholderTextColor={c.textMuted}
          keyboardType="number-pad"
          inputMode="numeric"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          accessibilityLabel={t('account.code')}
          style={[input, { letterSpacing: 6, fontVariant: ['tabular-nums'] }]}
        />
        <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
          <Button
            variant="ghost"
            label={t('account.otherEmail')}
            onPress={() => {
              setStep('email');
              setCode('');
              setError(null);
            }}
          />
          <Button
            grow
            variant="primary"
            label={busy ? t('account.checking') : t('account.signIn')}
            disabled={!valid || busy}
            onPress={() =>
              void run(
                () => verifyLoginCode(email, code),
                () => setCode(''),
              )
            }
          />
        </View>
      </>
    );
  }

  return (
    <Card
      style={{ borderRadius: theme.radii.xl, gap: theme.spacing.sm, padding: theme.spacing.lg }}>
      {header}
      {body}
      {error ? (
        <ThemedText variant="caption" tone="danger">
          {t('account.failed', { error })}
        </ThemedText>
      ) : null}
    </Card>
  );
}
