import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import Constants from 'expo-constants';
import { api, tokenStore, type Membership, type User } from './api';

interface AuthState {
  ready: boolean;
  user: User | null;
  memberships: Membership[];
  requestCode(phone: string): Promise<{ phone: string; devCode?: string }>;
  verify(phone: string, code: string, name?: string): Promise<void>;
  signOut(): Promise<void>;
  refresh(): Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

/** Registers for push notifications on a real device and sends the token to the API. */
async function registerPush() {
  if (Platform.OS === 'web' || !Device.isDevice) return;
  const { status } = await Notifications.requestPermissionsAsync();
  if (status !== 'granted') return;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return; // push needs an EAS project id
  const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
  await api('/api/v1/push-tokens', { method: 'POST', body: { token: data, platform: Platform.OS } }).catch(() => {});
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [memberships, setMemberships] = useState<Membership[]>([]);

  const refresh = useCallback(async () => {
    try {
      const me = await api<{ user: User; memberships: Membership[] }>('/api/v1/me');
      setUser(me.user);
      setMemberships(me.memberships);
    } catch {
      setUser(null);
      setMemberships([]);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      if (await tokenStore.load()) await refresh();
      setReady(true);
    })();
  }, [refresh]);

  const value: AuthState = {
    ready,
    user,
    memberships,
    refresh,
    requestCode: (phone) => api('/api/v1/auth/request-code', { method: 'POST', body: { phone } }),
    async verify(phone, code, name) {
      const r = await api<{ token: string; user: User; memberships: Membership[] }>('/api/v1/auth/verify', {
        method: 'POST',
        body: { phone, code, ...(name ? { name } : {}) },
      });
      await tokenStore.save(r.token);
      setUser(r.user);
      setMemberships(r.memberships);
      void registerPush();
    },
    async signOut() {
      await api('/api/v1/auth/sign-out', { method: 'POST', body: {} }).catch(() => {});
      await tokenStore.save(null);
      setUser(null);
      setMemberships([]);
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth outside AuthProvider');
  return v;
}
