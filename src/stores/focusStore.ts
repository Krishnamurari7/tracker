import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';

import { mmkvPersistStorage } from '@/lib/zustandStorage';
import { supabase } from '@/lib/supabase';
import type { FocusSession, TablesInsert, TablesUpdate } from '@/types/database.types';

export type FocusAsyncResult = { success: true } | { success: false; error: string };

type FocusLoading = {
  history: boolean;
  mutate: boolean;
};

export type StartFocusPayload = Pick<
  TablesInsert<'focus_sessions'>,
  'planned_minutes' | 'subject' | 'chapter' | 'session_type' | 'sound'
>;

type FocusState = {
  activeSession: FocusSession | null;
  sessionHistory: FocusSession[];
  isRunning: boolean;
  elapsedSeconds: number;
  loading: FocusLoading;
  error: string | null;
  startSession: (payload: StartFocusPayload) => Promise<FocusAsyncResult>;
  pauseSession: () => Promise<FocusAsyncResult>;
  resumeSession: () => Promise<FocusAsyncResult>;
  endSession: (
    updates?: Partial<Pick<TablesUpdate<'focus_sessions'>, 'completed' | 'focus_score' | 'actual_minutes'>>,
  ) => Promise<FocusAsyncResult>;
  fetchHistory: (limit?: number) => Promise<FocusAsyncResult>;
  tick: () => void;
  resetTimerUi: () => void;
};

export const useFocusStore = create<FocusState>()(
  persist(
    immer((set, get) => ({
      activeSession: null,
      sessionHistory: [],
      isRunning: false,
      elapsedSeconds: 0,
      loading: { history: false, mutate: false },
      error: null,

      tick: () => {
        set((d) => {
          if (d.isRunning) {
            d.elapsedSeconds += 1;
          }
        });
      },

      resetTimerUi: () => {
        set((d) => {
          d.isRunning = false;
          d.elapsedSeconds = 0;
          d.activeSession = null;
        });
      },

      startSession: async (payload) => {
        const uid = (await supabase.auth.getUser()).data.user?.id;
        if (!uid) {
          return { success: false as const, error: 'Not signed in' };
        }
        set((d) => {
          d.loading.mutate = true;
          d.error = null;
        });
        try {
          const start_time = new Date().toISOString();
          const { data, error } = await supabase
            .from('focus_sessions')
            .insert({
              user_id: uid,
              start_time,
              planned_minutes: payload.planned_minutes,
              subject: payload.subject ?? null,
              chapter: payload.chapter ?? null,
              session_type: payload.session_type ?? 'pomodoro',
              sound: payload.sound ?? null,
              pause_count: 0,
              actual_minutes: 0,
              completed: false,
            })
            .select()
            .single();
          if (error) throw error;
          set((d) => {
            d.activeSession = data;
            d.isRunning = true;
            d.elapsedSeconds = 0;
          });
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not start session';
          set((d) => {
            d.error = message;
          });
          return { success: false as const, error: message };
        } finally {
          set((d) => {
            d.loading.mutate = false;
          });
        }
      },

      pauseSession: async () => {
        const row = get().activeSession;
        if (!row) {
          return { success: false as const, error: 'No active session' };
        }
        set((d) => {
          d.isRunning = false;
        });
        try {
          const nextPause = (row.pause_count ?? 0) + 1;
          const { data, error } = await supabase
            .from('focus_sessions')
            .update({ pause_count: nextPause })
            .eq('id', row.id)
            .select()
            .single();
          if (error) throw error;
          if (data) {
            set((d) => {
              d.activeSession = data;
            });
          }
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not pause session';
          set((d) => {
            d.error = message;
          });
          return { success: false as const, error: message };
        }
      },

      resumeSession: async () => {
        if (!get().activeSession) {
          return { success: false as const, error: 'No active session' };
        }
        set((d) => {
          d.isRunning = true;
        });
        return { success: true as const };
      },

      endSession: async (extra) => {
        const row = get().activeSession;
        if (!row) {
          return { success: false as const, error: 'No active session' };
        }
        const elapsed = get().elapsedSeconds;
        const actual_minutes =
          extra?.actual_minutes != null
            ? Math.max(1, extra.actual_minutes)
            : Math.max(1, Math.round(elapsed / 60));
        set((d) => {
          d.loading.mutate = true;
          d.error = null;
          d.isRunning = false;
        });
        try {
          const end_time = new Date().toISOString();
          const { data, error } = await supabase
            .from('focus_sessions')
            .update({
              end_time,
              actual_minutes,
              completed: extra?.completed ?? true,
              focus_score: extra?.focus_score ?? null,
            })
            .eq('id', row.id)
            .select()
            .single();
          if (error) throw error;
          set((d) => {
            d.activeSession = null;
            d.elapsedSeconds = 0;
            if (data) {
              d.sessionHistory = [data, ...d.sessionHistory.filter((s) => s.id !== data.id)];
            }
          });
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not end session';
          set((d) => {
            d.error = message;
          });
          return { success: false as const, error: message };
        } finally {
          set((d) => {
            d.loading.mutate = false;
          });
        }
      },

      fetchHistory: async (limit = 40) => {
        const uid = (await supabase.auth.getUser()).data.user?.id;
        if (!uid) {
          return { success: false as const, error: 'Not signed in' };
        }
        set((d) => {
          d.loading.history = true;
          d.error = null;
        });
        try {
          const { data, error } = await supabase
            .from('focus_sessions')
            .select('*')
            .eq('user_id', uid)
            .order('created_at', { ascending: false })
            .limit(limit);
          if (error) throw error;
          set((d) => {
            d.sessionHistory = data ?? [];
          });
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not load focus history';
          set((d) => {
            d.error = message;
          });
          return { success: false as const, error: message };
        } finally {
          set((d) => {
            d.loading.history = false;
          });
        }
      },
    })),
    {
      name: 'examready-focus',
      storage: mmkvPersistStorage,
      partialize: (s) => ({ sessionHistory: s.sessionHistory }),
      merge: (persisted, current) => {
        const p = persisted as Partial<FocusState>;
        return {
          ...current,
          sessionHistory: p.sessionHistory ?? current.sessionHistory,
        };
      },
    },
  ),
);
