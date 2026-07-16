import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { mapAuthErrorToKey, type AuthErrorKey } from './authErrors';
import { supabase } from './supabase';

// Mirrors the profiles table (Session 7) — snake_case DB columns mapped
// to camelCase here, once, so nothing downstream touches raw column
// names. See lib/queries/ for the same convention applied to every other
// table.
export type Profile = {
  id: string;
  displayName: string | null;
  phone: string | null;
  createdAt: string;
  /** Session 10A. Flipped manually in the Supabase dashboard only — no
   * in-app path ever sets this to true (RLS also blocks it; see the
   * admin migration's profiles UPDATE grant). */
  isAdmin: boolean;
};

type AuthResult = { error: AuthErrorKey | null };

type AuthContextValue = {
  session: Session | null;
  profile: Profile | null;
  /** True until the stored session has been checked once at cold start —
   * gates the root navigator so it never flashes the signed-out screens
   * before a real session has had a chance to load. */
  loading: boolean;
  signInWithOtp: (phoneE164: string) => Promise<AuthResult>;
  verifyOtp: (phoneE164: string, token: string) => Promise<AuthResult>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function mapProfileRow(row: {
  id: string;
  display_name: string | null;
  phone: string | null;
  created_at: string;
  is_admin: boolean;
}): Profile {
  return {
    id: row.id,
    displayName: row.display_name,
    phone: row.phone,
    createdAt: row.created_at,
    isAdmin: row.is_admin,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (userId: string) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('id, display_name, phone, created_at, is_admin')
      .eq('id', userId)
      .maybeSingle();
    // A missing/errored profile row is handled gracefully, not thrown —
    // the Session-7 trigger creates it on signup, but a brand-new user
    // mid-signup or a transient read error shouldn't crash the app; the
    // UI just shows what it has (e.g. phone only) until it loads.
    if (!error && data) {
      setProfile(mapProfileRow(data));
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!isMounted) return;
      setSession(data.session);
      if (data.session) {
        loadProfile(data.session.user.id).finally(() => {
          if (isMounted) setLoading(false);
        });
      } else {
        setLoading(false);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (!isMounted) return;
      setSession(newSession);
      if (newSession) {
        loadProfile(newSession.user.id);
      } else {
        setProfile(null);
      }
    });

    return () => {
      isMounted = false;
      listener.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signInWithOtp = useCallback(async (phoneE164: string): Promise<AuthResult> => {
    const { error } = await supabase.auth.signInWithOtp({ phone: phoneE164 });
    return { error: error ? mapAuthErrorToKey(error) : null };
  }, []);

  const verifyOtp = useCallback(async (phoneE164: string, token: string): Promise<AuthResult> => {
    const { error } = await supabase.auth.verifyOtp({ phone: phoneE164, token, type: 'sms' });
    return { error: error ? mapAuthErrorToKey(error) : null };
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const refreshProfile = useCallback(async () => {
    if (session) await loadProfile(session.user.id);
  }, [session, loadProfile]);

  const value = useMemo<AuthContextValue>(
    () => ({ session, profile, loading, signInWithOtp, verifyOtp, signOut, refreshProfile }),
    [session, profile, loading, signInWithOtp, verifyOtp, signOut, refreshProfile],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
