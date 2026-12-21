import { useEffect, useState } from 'react';
import { Alert, Pressable, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, Chip, ErrorText, Field, H2, Muted, Screen, s } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { LOCALES, LOCALE_NAMES, type Locale } from '@shortcut/core';
import { colors } from '@/theme';
import { useI18n } from '@/lib/i18n';

export default function Profile() {
  const { user, memberships, signOut, refresh } = useAuth();
  const { t, locale, setLocale, dir } = useI18n();
  const [name, setName] = useState(user?.name ?? '');
  const [smsOptIn, setSmsOptIn] = useState(user?.smsOptIn ?? true);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setName(user?.name ?? '');
    setSmsOptIn(user?.smsOptIn ?? true);
  }, [user]);

  /** Switches the app's language; signed-in people get their texts in it too. */
  async function chooseLocale(l: Locale) {
    await setLocale(l);
    if (user) await api('/api/v1/me', { method: 'PATCH', body: { locale: l } }).catch(() => {});
  }

  const language = (
    <Card style={{ gap: 10 }}>
      <H2>{t('Language')}</H2>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {LOCALES.map((l) => <Chip key={l} label={LOCALE_NAMES[l]} on={l === locale} onPress={() => void chooseLocale(l)} />)}
      </View>
    </Card>
  );

  if (!user) {
    return (
      <Screen>
        <H2>{t('Your profile')}</H2>
        <Muted>{t('Sign in with your phone number to book and manage appointments.')}</Muted>
        <Button title={t('Sign in')} onPress={() => router.push('/login')} />
        {language}
      </Screen>
    );
  }

  async function save() {
    setError(null);
    try {
      await api('/api/v1/me', { method: 'PATCH', body: { name, smsOptIn } });
      await refresh();
      setMsg(t('Saved.'));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Could not save'));
    }
  }

  return (
    <Screen>
      <Card style={{ gap: 14 }}>
        <Field label={t('Name')} value={name} onChangeText={setName} autoComplete="name" />
        <Muted small>{t('Phone')}: <Text style={{ writingDirection: 'ltr' }}>{user.phone}</Text></Muted>
        <View style={[s.row, { justifyContent: 'space-between' }]}>
          <Text style={{ color: colors.ink, flex: 1 }}>{t('Reminder texts before bookings')}</Text>
          <Switch value={smsOptIn} onValueChange={setSmsOptIn} accessibilityLabel={t('Reminder texts')} />
        </View>
        {error ? <ErrorText>{error}</ErrorText> : null}
        {msg ? <Muted small>{msg}</Muted> : null}
        <Button title={t('Save')} onPress={save} />
      </Card>
      {language}
      {memberships.length ? (
        <Card style={{ gap: 10 }}>
          <H2>{t('Shop mode')}</H2>
          {memberships.map((m) => (
            <Pressable key={m.shopId} onPress={() => router.push(`/shop-mode/${m.shopId}`)} style={[s.row, { justifyContent: 'space-between', minHeight: 44 }]}>
              <Text style={{ fontWeight: '600', color: colors.ink }}>{m.shopName}</Text>
              <Muted small>{t(m.role)} {dir === 'rtl' ? '‹' : '›'}</Muted>
            </Pressable>
          ))}
          <Muted small>{t('Services, staff and settings are on the web dashboard.')}</Muted>
        </Card>
      ) : null}
      <Button title={t('Sign out')} variant="outline" onPress={signOut} />
      <Button
        title={t('Delete my account')}
        variant="danger"
        onPress={() =>
          Alert.alert(t('Delete account?'), t('This cancels your upcoming bookings and removes your details.'), [
            { text: t('Keep account'), style: 'cancel' },
            {
              text: t('Delete'),
              style: 'destructive',
              onPress: async () => {
                try {
                  await api('/api/v1/me', { method: 'DELETE' });
                  await signOut();
                } catch (e) {
                  Alert.alert(t('Could not delete'), e instanceof Error ? e.message : '');
                }
              },
            },
          ])
        }
      />
    </Screen>
  );
}
