import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { STAFF_ROLES, VERIFIER_ROLES, type AuthUser, type Role } from '@nutrialert/shared';
import { api, session } from './api';

interface AuthValue {
  user: AuthUser | null;
  loading: boolean;
  setUser: (u: AuthUser | null) => void;
  can: (...roles: Role[]) => boolean;
  canVerify: boolean;
  logout: () => void;
}

const Ctx = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!session.access() && !session.refresh()) return setLoading(false);
    api<AuthUser>('/me')
      .then((u) => setUser(STAFF_ROLES.includes(u.role) ? u : null))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const can = (...roles: Role[]) => !!user && (user.role === 'ADMIN' || roles.includes(user.role));
  const logout = () => {
    const refreshToken = session.refresh();
    if (refreshToken) void api('/auth/logout', { body: { refreshToken } }).catch(() => undefined);
    session.clear();
    setUser(null);
  };
  return (
    <Ctx.Provider value={{ user, loading, setUser, can, canVerify: !!user && VERIFIER_ROLES.includes(user.role), logout }}>
      {children}
    </Ctx.Provider>
  );
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth outside provider');
  return c;
}
