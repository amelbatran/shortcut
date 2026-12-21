import { useState } from 'react';
import { router } from 'expo-router';
import { Button, ErrorText, Field, H2, Muted, Screen } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { View, Text } from 'react-native';
import { colors } from '@/theme';

export default function Login() {
  const { requestCode, verify } = useAuth();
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
      setError(e instanceof Error ? e.message : 'Could not send a code');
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
      setError(e instanceof Error ? e.message : 'That code did not work');
    } finally {
      setBusy(false);
    }
  }

  return step === 'phone' ? (
    <Screen>
      <H2>Sign in with your phone</H2>
      <Muted>We text you a 6-digit code. No password needed.</Muted>
      <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="(555) 123-4567" />
      <Field label="Your name" value={name} onChangeText={setName} autoComplete="name" placeholder="So the barber knows who to expect" />
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Button title="Text me a code" onPress={send} busy={busy} disabled={phone.trim().length < 7} />
    </Screen>
  ) : (
    <Screen>
      <H2>Enter your code</H2>
      <Muted>Sent to {phone}.</Muted>
      {devCode ? (
        <View style={{ backgroundColor: colors.warnSoft, padding: 12, borderRadius: 12 }}>
          <Text style={{ color: colors.warn }}>Development mode: no SMS is sent. Your code is {devCode}.</Text>
        </View>
      ) : null}
      <Field label="6-digit code" value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="sms-otp" autoFocus style={{ fontSize: 22, letterSpacing: 6 }} />
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Button title="Sign in" onPress={check} busy={busy} disabled={code.length !== 6} />
      <Button title="Change number" variant="outline" onPress={() => setStep('phone')} />
    </Screen>
  );
}
