import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AuthTokens, AuthUser } from '@nutrialert/shared';
import { api, setSignedOutHandler, tokens } from './api';
import { scanStore } from './scan-store';
import { secure } from './secure';
import { queryClient } from './query';

interface AuthValue {
  user: AuthUser | null;
  ready: boolean;
  signIn: (t: AuthTokens) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
  setUser: (u: AuthUser) => void;
}

const AuthContext = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [ready, setReady] = useState(false);

  const refreshUser = useCallback(async () => {
    try {
      setUser(await api<AuthUser>('/me'));
    } catch {
      /* offline or signed out: keep what we have */
    }
  }, []);

  useEffect(() => {
    setSignedOutHandler(() => {
      void secure.remove('na.user');
      scanStore.set({ label: null, food: null, photoUri: null });
      queryClient.removeQueries({ queryKey: ['progress'] });
      setUser(null);
    });
    void (async () => {
      const { accessToken, refreshToken } = await tokens.load();
      const cached = await secure.get('na.user');
      if (cached && (accessToken || refreshToken)) {
        try {
          setUser(JSON.parse(cached));
        } catch {
          await secure.remove('na.user');
        }
      }
      if (accessToken || refreshToken) await refreshUser();
      setReady(true);
    })();
  }, [refreshUser]);

  useEffect(() => {
    if (user) void secure.set('na.user', JSON.stringify(user));
  }, [user]);

  const signIn = useCallback(async (t: AuthTokens) => {
    await tokens.save(t);
    setUser(t.user);
    await queryClient.invalidateQueries();
  }, []);

  const signOut = useCallback(async () => {
    const refreshToken = await secure.get('na.refresh');
    if (refreshToken) await api('/auth/logout', { body: { refreshToken } }).catch(() => undefined);
    await tokens.clear();
    scanStore.set({ label: null, food: null, photoUri: null });
    await secure.remove('na.user');
    setUser(null);
    queryClient.removeQueries({ queryKey: ['progress'] });
  }, []);

  const value = useMemo(
    () => ({ user, ready, signIn, signOut, refreshUser, setUser }),
    [user, ready, signIn, signOut, refreshUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}
