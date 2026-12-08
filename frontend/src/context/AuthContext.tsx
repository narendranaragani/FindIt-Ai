import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import { authApi } from '../api/auth.api';
import { ApiError } from '../api/client';
import { firebaseAuth } from '../lib/firebase';
import type { User } from '../types/api';
import { firebaseAuthMessage } from '../utils/errors';


interface AuthState {
  /** Authoritative profile loaded from the backend (never derived from client-side claims). */
  user: User | null;
  loading: boolean;
  isAdmin: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (input: { fullName: string; email: string; password: string }) => Promise<User>;
  logout: () => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  setUser: (user: User) => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(firebaseAuth));
  // While login/register run their own profile load, the auth listener must not race them.
  const busy = useRef(false);

  useEffect(() => {
    if (!firebaseAuth) return;
    return onAuthStateChanged(firebaseAuth, async (fbUser) => {
      if (busy.current) return;
      if (!fbUser) {
        setUser(null);
        setLoading(false);
        return;
      }
      try {
        setUser(await authApi.me());
      } catch (error) {
        // Disabled/removed accounts (401/403) are signed out; transient errors keep the Firebase session.
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
          await signOut(firebaseAuth!);
        }
        setUser(null);
      } finally {
        setLoading(false);
      }
    });
  }, []);

  const requireAuth = () => {
    if (!firebaseAuth) throw new Error('Firebase is not configured. See frontend/.env.example.');
    return firebaseAuth;
  };

  const login = useCallback(async (email: string, password: string) => {
    const auth = requireAuth();
    busy.current = true;
    try {
      await signInWithEmailAndPassword(auth, email, password).catch((e: unknown) => {
        throw new Error(firebaseAuthMessage(e));
      });
      try {
        const profile = await authApi.login();
        setUser(profile);
        return profile;
      } catch (error) {
        await signOut(auth);
        throw error;
      }
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, []);

  const register = useCallback(
    async (input: { fullName: string; email: string; password: string }) => {
      const auth = requireAuth();
      busy.current = true;
      try {
        // The backend creates the Firebase account and the profile document together.
        await authApi.register(input);
        await signInWithEmailAndPassword(auth, input.email, input.password).catch((e: unknown) => {
          throw new Error(firebaseAuthMessage(e));
        });
        const profile = await authApi.login();
        setUser(profile);
        return profile;
      } finally {
        busy.current = false;
        setLoading(false);
      }
    },
    []
  );

  const logout = useCallback(async () => {
    const auth = requireAuth();
    try {
      await authApi.logout();
    } catch {
      // Sign-out must succeed locally even if the server call fails.
    }
    await signOut(auth);
    setUser(null);
    queryClient.clear();
  }, [queryClient]);

  const sendPasswordReset = useCallback(async (email: string) => {
    const auth = requireAuth();
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (e) {
      const code = (e as { code?: string }).code;
      // Do not reveal whether an address has an account.
      if (code === 'auth/user-not-found') return;
      throw new Error(firebaseAuthMessage(e));
    }
  }, []);

  const value = useMemo<AuthState>(
    () => ({ user, loading, isAdmin: user?.role === 'ADMIN', login, register, logout, sendPasswordReset, setUser }),
    [user, loading, login, register, logout, sendPasswordReset]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
