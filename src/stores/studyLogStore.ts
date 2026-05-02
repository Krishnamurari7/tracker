import { endOfWeek, format, parseISO, startOfWeek } from 'date-fns';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';

import { getIsOnline } from '@/lib/networkState';
import { mmkvPersistStorage } from '@/lib/zustandStorage';
import { supabase } from '@/lib/supabase';
import { evaluateAchievementsAndCelebrate } from '@/services/achievementService';
import { rescheduleAll } from '@/services/notificationSchedulingService';
import { applyLeaderboardDelta } from '@/services/leaderboardService';
import { useAuthStore } from '@/stores/authStore';
import { generateMutationId, useSyncStore } from '@/stores/syncStore';
import type { StudyLog, SubjectBreakdown, TablesInsert, TablesUpdate, WeeklyStats } from '@/types/database.types';

export type StudyLogAsyncResult = { success: true } | { success: false; error: string };

type StudyLogLoading = {
  fetch: boolean;
  mutate: boolean;
};

function buildWeeklyStats(logs: StudyLog[], weekStart: Date): WeeklyStats {
  const byDayMap = new Map<string, number>();
  let total = 0;
  for (const log of logs) {
    total += log.duration_minutes;
    const key = log.date;
    byDayMap.set(key, (byDayMap.get(key) ?? 0) + log.duration_minutes);
  }
  const byDay = [...byDayMap.entries()]
    .map(([date, minutes]) => ({ date, minutes }))
    .sort((a, b) => a.date.localeCompare(b.date));
  return {
    totalMinutes: total,
    totalLogs: logs.length,
    byDay,
  };
}

function logInCurrentWeek(logDateStr: string, anchor: Date): boolean {
  const ws = startOfWeek(anchor, { weekStartsOn: 1 });
  const we = endOfWeek(anchor, { weekStartsOn: 1 });
  const d = parseISO(`${logDateStr}T12:00:00`);
  return d >= ws && d <= we;
}

function addMinutesToWeekly(draft: { weeklyStats: WeeklyStats }, dateKey: string, minutes: number, logsDelta: number) {
  const byDay = [...draft.weeklyStats.byDay];
  const idx = byDay.findIndex((b) => b.date === dateKey);
  if (idx >= 0) {
    const nextMin = Math.max(0, byDay[idx].minutes + minutes);
    if (nextMin === 0) byDay.splice(idx, 1);
    else byDay[idx] = { date: dateKey, minutes: nextMin };
  } else if (minutes > 0) {
    byDay.push({ date: dateKey, minutes });
    byDay.sort((a, b) => a.date.localeCompare(b.date));
  }
  draft.weeklyStats = {
    totalMinutes: Math.max(0, draft.weeklyStats.totalMinutes + minutes),
    totalLogs: Math.max(0, draft.weeklyStats.totalLogs + logsDelta),
    byDay,
  };
}

type StudyLogState = {
  todayLogs: StudyLog[];
  weeklyStats: WeeklyStats;
  loading: StudyLogLoading;
  error: string | null;
  logStudy: (row: Omit<TablesInsert<'study_logs'>, 'user_id'> & { user_id?: string }) => Promise<StudyLogAsyncResult>;
  updateStudyLog: (id: string, patch: TablesUpdate<'study_logs'>) => Promise<StudyLogAsyncResult>;
  deleteStudyLog: (id: string) => Promise<StudyLogAsyncResult>;
  fetchLogs: (anchorDate?: Date) => Promise<StudyLogAsyncResult>;
  getSubjectBreakdown: (logs?: StudyLog[]) => SubjectBreakdown[];
  /** Merge a study log from the server or realtime (no network). */
  applyLocalStudyLogRow: (log: StudyLog) => void;
  removeLocalStudyLog: (id: string) => void;
};

const emptyWeekly: WeeklyStats = { totalMinutes: 0, totalLogs: 0, byDay: [] };

export const useStudyLogStore = create<StudyLogState>()(
  persist(
    immer((set, get) => ({
      todayLogs: [],
      weeklyStats: emptyWeekly,
      loading: { fetch: false, mutate: false },
      error: null,

      applyLocalStudyLogRow: (log) => {
        const anchor = new Date();
        const today = format(anchor, 'yyyy-MM-dd');
        set((d) => {
          const prev = d.todayLogs.find((l) => l.id === log.id);
          if (prev && logInCurrentWeek(prev.date, anchor)) {
            addMinutesToWeekly(d, prev.date, -prev.duration_minutes, -1);
          }
          if (log.date === today) {
            d.todayLogs = [log, ...d.todayLogs.filter((l) => l.id !== log.id)];
            d.todayLogs.sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''));
          }
          if (logInCurrentWeek(log.date, anchor)) {
            addMinutesToWeekly(d, log.date, log.duration_minutes, 1);
          }
        });
      },

      removeLocalStudyLog: (id) => {
        const anchor = new Date();
        set((d) => {
          const found = d.todayLogs.find((l) => l.id === id);
          d.todayLogs = d.todayLogs.filter((l) => l.id !== id);
          if (found && logInCurrentWeek(found.date, anchor)) {
            addMinutesToWeekly(d, found.date, -found.duration_minutes, -1);
          }
        });
      },

      getSubjectBreakdown: (logs) => {
        const source = logs ?? get().todayLogs;
        const map = new Map<string, { minutes: number; logCount: number }>();
        for (const log of source) {
          const cur = map.get(log.subject) ?? { minutes: 0, logCount: 0 };
          cur.minutes += log.duration_minutes;
          cur.logCount += 1;
          map.set(log.subject, cur);
        }
        return [...map.entries()].map(([subject, v]) => ({
          subject,
          minutes: v.minutes,
          logCount: v.logCount,
        }));
      },

      logStudy: async (row) => {
        const uid = (await supabase.auth.getUser()).data.user?.id;
        if (!uid) {
          return { success: false as const, error: 'Not signed in' };
        }
        set((d) => {
          d.loading.mutate = true;
          d.error = null;
        });
        try {
          if (!getIsOnline()) {
            const logId = generateMutationId();
            const logDate = row.date ?? format(new Date(), 'yyyy-MM-dd');
            const insert: TablesInsert<'study_logs'> & { id: string } = {
              id: logId,
              date: logDate,
              subject: row.subject,
              chapter: row.chapter ?? null,
              topic: row.topic ?? null,
              duration_minutes: row.duration_minutes,
              quality_rating: row.quality_rating ?? null,
              notes: row.notes ?? null,
              log_type: row.log_type ?? null,
              exam_id: row.exam_id ?? null,
            };
            const optimistic: StudyLog = {
              id: logId,
              user_id: uid,
              date: logDate,
              subject: row.subject,
              chapter: row.chapter ?? null,
              topic: row.topic ?? null,
              duration_minutes: row.duration_minutes,
              quality_rating: row.quality_rating ?? null,
              notes: row.notes ?? null,
              log_type: row.log_type ?? null,
              exam_id: row.exam_id ?? null,
              created_at: new Date().toISOString(),
            };
            get().applyLocalStudyLogRow(optimistic);
            useSyncStore.getState().enqueue({
              opId: generateMutationId(),
              kind: 'study_log_insert',
              insert,
            });
            return { success: true as const };
          }
          const { error } = await supabase.from('study_logs').insert({ ...row, user_id: uid }).select().single();
          if (error) throw error;
          const logDate = row.date ?? format(new Date(), 'yyyy-MM-dd');
          void applyLeaderboardDelta(uid, parseISO(logDate), { studyMinutes: row.duration_minutes }, row.exam_id ?? null);
          void evaluateAchievementsAndCelebrate();
          await get().fetchLogs();
          void useAuthStore.getState().refreshSession();
          void rescheduleAll();
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not log study';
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

      updateStudyLog: async (id, patch) => {
        const uid = (await supabase.auth.getUser()).data.user?.id;
        if (!uid) {
          return { success: false as const, error: 'Not signed in' };
        }
        set((d) => {
          d.loading.mutate = true;
          d.error = null;
        });
        try {
          if (!getIsOnline()) {
            const prev = get().todayLogs.find((l) => l.id === id);
            if (prev) {
              const merged = { ...prev, ...patch } as StudyLog;
              set((d) => {
                d.todayLogs = d.todayLogs.map((l) => (l.id === id ? merged : l));
                if (
                  patch.duration_minutes != null &&
                  logInCurrentWeek(prev.date, new Date()) &&
                  prev.duration_minutes !== patch.duration_minutes
                ) {
                  addMinutesToWeekly(d, prev.date, patch.duration_minutes - prev.duration_minutes, 0);
                }
              });
            }
            useSyncStore.getState().enqueue({
              opId: generateMutationId(),
              kind: 'study_log_update',
              id,
              patch,
            });
            return { success: true as const };
          }
          const { error } = await supabase.from('study_logs').update(patch).eq('id', id).eq('user_id', uid);
          if (error) throw error;
          await get().fetchLogs();
          void useAuthStore.getState().refreshSession();
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not update study log';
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

      deleteStudyLog: async (id) => {
        const uid = (await supabase.auth.getUser()).data.user?.id;
        if (!uid) {
          return { success: false as const, error: 'Not signed in' };
        }
        set((d) => {
          d.loading.mutate = true;
          d.error = null;
        });
        try {
          if (!getIsOnline()) {
            get().removeLocalStudyLog(id);
            useSyncStore.getState().enqueue({
              opId: generateMutationId(),
              kind: 'study_log_delete',
              id,
            });
            return { success: true as const };
          }
          const { error } = await supabase.from('study_logs').delete().eq('id', id).eq('user_id', uid);
          if (error) throw error;
          await get().fetchLogs();
          void useAuthStore.getState().refreshSession();
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not delete study log';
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

      fetchLogs: async (anchorDate = new Date()) => {
        const uid = (await supabase.auth.getUser()).data.user?.id;
        if (!uid) {
          return { success: false as const, error: 'Not signed in' };
        }
        if (!getIsOnline()) {
          return { success: true as const };
        }
        const ws = startOfWeek(anchorDate, { weekStartsOn: 1 });
        const we = endOfWeek(anchorDate, { weekStartsOn: 1 });
        const from = format(ws, 'yyyy-MM-dd');
        const to = format(we, 'yyyy-MM-dd');
        const today = format(new Date(), 'yyyy-MM-dd');

        set((d) => {
          d.loading.fetch = true;
          d.error = null;
        });
        try {
          const { data, error } = await supabase
            .from('study_logs')
            .select('*')
            .eq('user_id', uid)
            .gte('date', from)
            .lte('date', to)
            .order('date', { ascending: false })
            .order('created_at', { ascending: false });
          if (error) throw error;
          const list = data ?? [];
          set((d) => {
            d.todayLogs = list.filter((l) => l.date === today);
            d.weeklyStats = buildWeeklyStats(list, ws);
          });
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not load study logs';
          set((d) => {
            d.error = message;
          });
          return { success: false as const, error: message };
        } finally {
          set((d) => {
            d.loading.fetch = false;
          });
        }
      },
    })),
    {
      name: 'examready-study-logs',
      storage: mmkvPersistStorage,
      partialize: (s) => ({
        todayLogs: s.todayLogs,
        weeklyStats: s.weeklyStats,
      }),
    },
  ),
);
