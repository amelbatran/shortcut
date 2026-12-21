import { useEffect, useState } from 'react';
import { Alert, Pressable, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Button, Card, ErrorText, Field, H2, Muted, Screen, s } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { colors } from '@/theme';

export default function Profile() {
  const { user, memberships, signOut, refresh } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [smsOptIn, setSmsOptIn] = useState(user?.smsOptIn ?? true);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setName(user?.name ?? '');
    setSmsOptIn(user?.smsOptIn ?? true);
  }, [user]);

  if (!user) {
    return (
      <Screen>
        <H2>Your profile</H2>
        <Muted>Sign in with your phone number to book and manage appointments.</Muted>
        <Button title="Sign in" onPress={() => router.push('/login')} />
      </Screen>
    );
  }

  async function save() {
    setError(null);
    try {
      await api('/api/v1/me', { method: 'PATCH', body: { name, smsOptIn } });
      await refresh();
      setMsg('Saved.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save');
    }
  }

  return (
    <Screen>
      <Card style={{ gap: 14 }}>
        <Field label="Name" value={name} onChangeText={setName} autoComplete="name" />
        <Muted small>Phone: {user.phone}</Muted>
        <View style={[s.row, { justifyContent: 'space-between' }]}>
          <Text style={{ color: colors.ink, flex: 1 }}>Reminder texts before bookings</Text>
          <Switch value={smsOptIn} onValueChange={setSmsOptIn} accessibilityLabel="Reminder texts" />
        </View>
        {error ? <ErrorText>{error}</ErrorText> : null}
        {msg ? <Muted small>{msg}</Muted> : null}
        <Button title="Save" onPress={save} />
      </Card>
      {memberships.length ? (
        <Card style={{ gap: 10 }}>
          <H2>Shop mode</H2>
          {memberships.map((m) => (
            <Pressable key={m.shopId} onPress={() => router.push(`/shop-mode/${m.shopId}`)} style={[s.row, { justifyContent: 'space-between', minHeight: 44 }]}>
              <Text style={{ fontWeight: '600', color: colors.ink }}>{m.shopName}</Text>
              <Muted small>{m.role} ›</Muted>
            </Pressable>
          ))}
          <Muted small>Services, staff and settings are on the web dashboard.</Muted>
        </Card>
      ) : null}
      <Button title="Sign out" variant="outline" onPress={signOut} />
      <Button
        title="Delete my account"
        variant="danger"
        onPress={() =>
          Alert.alert('Delete account?', 'This cancels your upcoming bookings and removes your details.', [
            { text: 'Keep account', style: 'cancel' },
            {
              text: 'Delete',
              style: 'destructive',
              onPress: async () => {
                try {
                  await api('/api/v1/me', { method: 'DELETE' });
                  await signOut();
                } catch (e) {
                  Alert.alert('Could not delete', e instanceof Error ? e.message : '');
                }
              },
            },
          ])
        }
      />
    </Screen>
  );
}
