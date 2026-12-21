import { useState } from 'react';
import { router } from 'expo-router';
import { Button, ErrorText, Field, H2, Muted, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { View, Text } from 'react-native';
import { colors } from '@/theme';
import { useI18n } from '@/lib/i18n';

export default function Login() {
  const { requestCode, verify } = useAuth();
  const { t } = useI18n();
  const [phone, setPhone] = useState('');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [devCode, setDevCode] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const r = await requestCode(phone);
      setPhone(r.phone);
      setDevCode(r.devCode);
      setStep('code');
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Could not send a code'));
    } finally {
      setBusy(false);
    }
  }

  async function check() {
    setBusy(true);
    setError(null);
    try {
      await verify(phone, code, name.trim() || undefined);
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('That code did not work'));
    } finally {
      setBusy(false);
    }
  }

  return step === 'phone' ? (
    <Screen>
      <H2>{t('Sign in with your phone')}</H2>
      <Muted>{t('We text you a 6-digit code. No password needed.')}</Muted>
      <Field label={t('Mobile number')} ltr value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="010 1234 5678" />
      <Field label={t('Your name')} value={name} onChangeText={setName} autoComplete="name" placeholder={t('So the barber knows who to expect')} />
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Button title={t('Text me a code')} onPress={send} busy={busy} disabled={phone.trim().length < 7} />
    </Screen>
  ) : (
    <Screen>
      <H2>{t('Enter your code')}</H2>
      <Muted>{t('Sent to')} <Text style={{ writingDirection: 'ltr' }}>{phone}</Text>.</Muted>
      {devCode ? (
        <View style={{ backgroundColor: colors.warnSoft, padding: 12, borderRadius: 12 }}>
          <Text style={{ color: colors.warn }}>{t('Development mode: no SMS is sent. Your code is')} <Text style={{ fontWeight: '700', writingDirection: 'ltr' }}>{devCode}</Text></Text>
        </View>
      ) : null}
      <Field label={t('6-digit code')} ltr value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="sms-otp" autoFocus style={{ fontSize: 22, letterSpacing: 6 }} />
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Button title={t('Sign in')} onPress={check} busy={busy} disabled={code.length !== 6} />
      <Button title={t('Change number')} variant="outline" onPress={() => setStep('phone')} />
    </Screen>
  );
}
