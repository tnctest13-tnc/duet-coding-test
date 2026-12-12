import {
  createContext,
  startTransition,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { ApiError, api } from '../api/client';
import type { Role, User } from '../api/types';

interface AuthState {
  /** undefined while the initial session check is running. */
  user: User | null | undefined;
  login: (email: string, password: string) => Promise<User>;
  register: (input: { email: string; name: string; password: string; role: Role }) => Promise<User>;
  /**
   * Signs out. `thenNavigate` runs in the same transition as clearing the
   * user, so a protected page never renders signed-out (which would make its
   * guard redirect to the sign-in page) before the navigation lands.
   */
  logout: (thenNavigate?: () => void) => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    api
      .me()
      .then((u) => !cancelled && setUser(u))
      .catch((error: unknown) => {
        if (cancelled) return;
        // 401 just means "not signed in"; anything else we also treat as signed out.
        if (!(error instanceof ApiError) || error.status !== 401) console.warn(error);
        setUser(null);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const u = await api.login(email, password);
    setUser(u);
    return u;
  }, []);

  const register = useCallback(
    async (input: { email: string; name: string; password: string; role: Role }) => {
      const u = await api.register(input);
      setUser(u);
      return u;
    },
    [],
  );

  const logout = useCallback(async (thenNavigate?: () => void) => {
    try {
      await api.logout();
    } finally {
      startTransition(() => {
        thenNavigate?.();
        setUser(null);
      });
    }
  }, []);

  const value = useMemo(() => ({ user, login, register, logout }), [user, login, register, logout]);
  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthState {
  const ctx = use(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** The landing page for each role after signing in. */
export function homeFor(role: Role): string {
  return role === 'instructor' ? '/teaching' : '/my-courses';
}
