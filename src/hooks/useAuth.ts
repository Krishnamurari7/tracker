import type { Session, User } from '@supabase/supabase-js';
import { useEffect } from 'react';

import { supabase } from '@/lib/supabase';
import { maybeTouchLastActive } from '@/services/lastActiveService';
import { useAuthStore } from '@/stores/authStore';
import type { Profile } from '@/types/database.types';

export type UseAuthResult = {
  session: Session | null;
  /** Supabase auth user (JWT subject). */
  user: User | null;
  /** App profile row from `public.profiles`. */
  profile: Profile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  signOut: () => Promise<void>;
  refreshSession: () => Promise<void>;
};

let authBridgeInitialized = false;

function ensureAuthBridgeInitialized() {
  if (authBridgeInitialized) return;
  authBridgeInitialized = true;

  // Keep one app-wide auth bridge to avoid duplicate refreshes/listeners from multiple hook consumers.
  void useAuthStore.getState().refreshSession();
  supabase.auth.onAuthStateChange((_event, nextSession) => {
    void useAuthStore.getState().applyAuthSessionChange(nextSession);
  });
}

/**
 * Subscribes to Supabase auth and mirrors session + profile into `useAuthStore`.
 * Session persistence and token refresh are configured on the Supabase client (`src/lib/supabase.ts`).
 */
export function useAuth(): UseAuthResult {
  const session = useAuthStore((s) => s.session);
  const profile = useAuthStore((s) => s.user);
  const isLoading = useAuthStore((s) => s.isLoading);
  const refreshSession = useAuthStore((s) => s.refreshSession);
  const logout = useAuthStore((s) => s.logout);

  useEffect(() => {
    ensureAuthBridgeInitialized();
  }, []);

  useEffect(() => {
    if (!profile?.id || profile.is_banned) return;
    void maybeTouchLastActive();
  }, [profile?.id, profile?.is_banned]);

  return {
    session,
    user: session?.user ?? null,
    profile,
    isLoading,
    isAuthenticated: Boolean(session?.user),
    signOut: async () => {
      await logout();
    },
    refreshSession: async () => {
      await refreshSession();
    },
  };
}
