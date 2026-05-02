import type { Session } from '@supabase/supabase-js';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';

import { mmkvPersistStorage } from '@/lib/zustandStorage';
import { supabase } from '@/lib/supabase';
import { useSyncStore } from '@/stores/syncStore';
import { cancelAllExamReadyScheduledNotifications } from '@/services/notificationCancelUtils';
import type { Profile, TablesUpdate } from '@/types/database.types';

export type AuthAsyncResult = { success: true } | { success: false; error: string };

type AuthState = {
  user: Profile | null;
  session: Session | null;
  isLoading: boolean;
  error: string | null;
  login: (email: string, password: string) => Promise<AuthAsyncResult>;
  logout: () => Promise<AuthAsyncResult>;
  updateProfile: (updates: TablesUpdate<'profiles'>) => Promise<AuthAsyncResult>;
  refreshSession: () => Promise<AuthAsyncResult>;
  /** Call from `onAuthStateChange` to keep session + profile in sync without a full-page loader. */
  applyAuthSessionChange: (session: Session | null) => Promise<AuthAsyncResult>;
};

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw error;
  return data;
}

export const useAuthStore = create<AuthState>()(
  persist(
    immer((set, get) => ({
      user: null,
      session: null,
      isLoading: false,
      error: null,

      login: async (email, password) => {
        set((d) => {
          d.isLoading = true;
          d.error = null;
        });
        try {
          const { data, error } = await supabase.auth.signInWithPassword({ email, password });
          if (error) throw error;
          const session = data.session;
          set((d) => {
            d.session = session;
          });
          if (session?.user) {
            const profile = await fetchProfile(session.user.id);
            set((d) => {
              d.user = profile;
            });
          }
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Sign in failed';
          set((d) => {
            d.error = message;
          });
          return { success: false as const, error: message };
        } finally {
          set((d) => {
            d.isLoading = false;
          });
        }
      },

      logout: async () => {
        set((d) => {
          d.isLoading = true;
          d.error = null;
        });
        try {
          const { error } = await supabase.auth.signOut();
          if (error) throw error;
          await cancelAllExamReadyScheduledNotifications();
          useSyncStore.getState().resetForLogout();
          set((d) => {
            d.session = null;
            d.user = null;
          });
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Sign out failed';
          set((d) => {
            d.error = message;
          });
          return { success: false as const, error: message };
        } finally {
          set((d) => {
            d.isLoading = false;
          });
        }
      },

      updateProfile: async (updates) => {
        const uid = get().user?.id ?? get().session?.user?.id;
        if (!uid) {
          return { success: false as const, error: 'Not signed in' };
        }
        set((d) => {
          d.isLoading = true;
          d.error = null;
        });
        try {
          const { data, error } = await supabase.from('profiles').update(updates).eq('id', uid).select().single();
          if (error) throw error;
          set((d) => {
            d.user = data;
          });
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not update profile';
          set((d) => {
            d.error = message;
          });
          return { success: false as const, error: message };
        } finally {
          set((d) => {
            d.isLoading = false;
          });
        }
      },

      refreshSession: async () => {
        set((d) => {
          d.isLoading = true;
          d.error = null;
        });
        try {
          const { data, error } = await supabase.auth.getSession();
          if (error) throw error;
          const session = data.session;
          set((d) => {
            d.session = session;
          });
          if (session?.user) {
            const profile = await fetchProfile(session.user.id);
            set((d) => {
              d.user = profile;
            });
          } else {
            set((d) => {
              d.user = null;
            });
          }
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not refresh session';
          set((d) => {
            d.error = message;
          });
          return { success: false as const, error: message };
        } finally {
          set((d) => {
            d.isLoading = false;
          });
        }
      },

      applyAuthSessionChange: async (session) => {
        const prevUid = get().session?.user?.id;
        set((d) => {
          d.session = session;
        });
        if (!session?.user) {
          useSyncStore.getState().resetForLogout();
          set((d) => {
            d.user = null;
          });
          return { success: true as const };
        }
        if (prevUid && prevUid !== session.user.id) {
          useSyncStore.getState().resetForLogout();
        }
        try {
          const profile = await fetchProfile(session.user.id);
          set((d) => {
            d.user = profile;
          });
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not load profile';
          set((d) => {
            d.error = message;
          });
          return { success: false as const, error: message };
        }
      },
    })),
    {
      name: 'examready-auth',
      storage: mmkvPersistStorage,
      partialize: (s) => ({ user: s.user }),
      merge: (persisted, current) => {
        const p = persisted as Partial<AuthState>;
        return {
          ...current,
          ...p,
          session: current.session,
          isLoading: current.isLoading,
          error: current.error,
        };
      },
    },
  ),
);
