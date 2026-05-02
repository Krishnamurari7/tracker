import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';

import { mmkvPersistStorage } from '@/lib/zustandStorage';
import { supabase } from '@/lib/supabase';
import { rescheduleAll } from '@/services/notificationSchedulingService';
import type { Exam, TablesInsert, UserExamWithExam } from '@/types/database.types';

export type ExamAsyncResult = { success: true } | { success: false; error: string };

function dayStartMs(dateInput: string): number | null {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function examDateMs(row: UserExamWithExam): number | null {
  const custom = row.custom_exam_date ? dayStartMs(row.custom_exam_date) : null;
  if (custom != null) return custom;
  return row.exam?.exam_date ? dayStartMs(row.exam.exam_date) : null;
}

function sortByClosestExamDate(rows: UserExamWithExam[]): UserExamWithExam[] {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const todayMs = now.getTime();

  return [...rows].sort((a, b) => {
    const aMs = examDateMs(a);
    const bMs = examDateMs(b);

    // Keep undated exams at the end.
    if (aMs == null && bMs == null) return (a.priority ?? 0) - (b.priority ?? 0);
    if (aMs == null) return 1;
    if (bMs == null) return -1;

    // Treat past exams as 0 days left so urgent/expired exams stay on top.
    const aDaysLeft = Math.max(0, Math.floor((aMs - todayMs) / (24 * 60 * 60 * 1000)));
    const bDaysLeft = Math.max(0, Math.floor((bMs - todayMs) / (24 * 60 * 60 * 1000)));
    if (aDaysLeft !== bDaysLeft) return aDaysLeft - bDaysLeft;

    if (aMs !== bMs) return aMs - bMs;
    return (a.priority ?? 0) - (b.priority ?? 0);
  });
}

type ExamLoading = {
  fetchUser: boolean;
  fetchAll: boolean;
  mutate: boolean;
};

type ExamState = {
  userExams: UserExamWithExam[];
  allExams: Exam[];
  selectedExam: Exam | null;
  loading: ExamLoading;
  error: string | null;
  fetchUserExams: () => Promise<ExamAsyncResult>;
  addExam: (row: Omit<TablesInsert<'user_exams'>, 'user_id'> & { user_id?: string }) => Promise<ExamAsyncResult>;
  removeExam: (userExamId: string) => Promise<ExamAsyncResult>;
  fetchAllExams: () => Promise<ExamAsyncResult>;
  setSelectedExam: (exam: Exam | null) => void;
};

export const useExamStore = create<ExamState>()(
  persist(
    immer((set, get) => ({
      userExams: [],
      allExams: [],
      selectedExam: null,
      loading: { fetchUser: false, fetchAll: false, mutate: false },
      error: null,

      setSelectedExam: (exam) => {
        set((d) => {
          d.selectedExam = exam;
        });
      },

      fetchUserExams: async () => {
        const uid = (await supabase.auth.getUser()).data.user?.id;
        if (!uid) {
          return { success: false as const, error: 'Not signed in' };
        }
        set((d) => {
          d.loading.fetchUser = true;
          d.error = null;
        });
        try {
          const { data, error } = await supabase
            .from('user_exams')
            .select('*, exam:exams(*)')
            .eq('user_id', uid)
            .order('priority', { ascending: true });
          if (error) throw error;
          const rows = (data ?? []) as UserExamWithExam[];
          set((d) => {
            d.userExams = sortByClosestExamDate(rows);
          });
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not load your exams';
          set((d) => {
            d.error = message;
          });
          return { success: false as const, error: message };
        } finally {
          set((d) => {
            d.loading.fetchUser = false;
          });
        }
      },

      addExam: async (row) => {
        const uid = (await supabase.auth.getUser()).data.user?.id;
        if (!uid) {
          return { success: false as const, error: 'Not signed in' };
        }
        set((d) => {
          d.loading.mutate = true;
          d.error = null;
        });
        try {
          const { error } = await supabase.from('user_exams').insert({ ...row, user_id: uid });
          if (error) throw error;
          await get().fetchUserExams();
          void rescheduleAll();
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not add exam';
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

      removeExam: async (userExamId) => {
        set((d) => {
          d.loading.mutate = true;
          d.error = null;
        });
        try {
          const { error } = await supabase.from('user_exams').delete().eq('id', userExamId);
          if (error) throw error;
          set((d) => {
            d.userExams = d.userExams.filter((ue) => ue.id !== userExamId);
          });
          void rescheduleAll();
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not remove exam';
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

      fetchAllExams: async () => {
        set((d) => {
          d.loading.fetchAll = true;
          d.error = null;
        });
        try {
          const { data, error } = await supabase.from('exams').select('*').eq('is_active', true).order('name');
          if (error) throw error;
          set((d) => {
            d.allExams = data ?? [];
          });
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not load exams';
          set((d) => {
            d.error = message;
          });
          return { success: false as const, error: message };
        } finally {
          set((d) => {
            d.loading.fetchAll = false;
          });
        }
      },
    })),
    {
      name: 'examready-exams',
      storage: mmkvPersistStorage,
      partialize: (s) => ({
        userExams: s.userExams,
        allExams: s.allExams,
        selectedExam: s.selectedExam,
      }),
    },
  ),
);
