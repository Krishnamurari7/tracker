import { addDays, format, getISODay, parseISO, subDays } from 'date-fns';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';

import { getIsOnline } from '@/lib/networkState';
import { mmkvPersistStorage } from '@/lib/zustandStorage';
import { supabase } from '@/lib/supabase';
import { rescheduleAll } from '@/services/notificationSchedulingService';
import { completeTaskWithSideEffects } from '@/services/taskCompletionService';
import { generateMutationId, useSyncStore } from '@/stores/syncStore';
import { useStudyLogStore } from '@/stores/studyLogStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import type { TablesInsert, TablesUpdate, Task } from '@/types/database.types';
import Toast from 'react-native-toast-message';

export type TaskAsyncResult = { success: true } | { success: false; error: string };

type TaskLoading = {
  fetch: boolean;
  mutate: boolean;
};

type WeekTasksSerialized = Record<string, Task[]>;

type TaskState = {
  todayTasks: Task[];
  weekTasks: Map<string, Task[]>;
  loading: TaskLoading;
  error: string | null;
  fetchTasks: (date: Date | string) => Promise<TaskAsyncResult>;
  addTask: (row: Omit<TablesInsert<'tasks'>, 'user_id'> & { user_id?: string }) => Promise<TaskAsyncResult>;
  updateTask: (id: string, updates: TablesUpdate<'tasks'>) => Promise<TaskAsyncResult>;
  toggleComplete: (id: string, completed: boolean) => Promise<TaskAsyncResult>;
  deleteTask: (id: string) => Promise<TaskAsyncResult>;
  reorderTasks: (orderedIds: string[], dateKey: string) => Promise<TaskAsyncResult>;
  fetchTasksInRange: (from: string, to: string) => Promise<TaskAsyncResult>;
  copyPreviousWeekTasks: (targetWeekMonday: string) => Promise<TaskAsyncResult>;
  countTasksOnDate: (dateKey: string) => Promise<number>;
  /** Merge a task row from the server into local caches (no network). */
  applyLocalTaskRow: (task: Task) => void;
  /** Remove a task from local caches (e.g. realtime delete). */
  removeLocalTaskById: (id: string) => void;
  /** Batch insert many tasks (e.g. AI study plan). */
  addTasksBulk: (rows: Omit<TablesInsert<'tasks'>, 'user_id'>[]) => Promise<TaskAsyncResult>;
};

function toDateKey(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return format(d, 'yyyy-MM-dd');
}

function weekTasksToRecord(m: Map<string, Task[]>): WeekTasksSerialized {
  const o: WeekTasksSerialized = {};
  for (const [k, v] of m) {
    o[k] = v;
  }
  return o;
}

function recordToWeekTasks(r: WeekTasksSerialized): Map<string, Task[]> {
  return new Map(Object.entries(r));
}

function findTaskById(state: TaskState, id: string): Task | null {
  for (const list of state.weekTasks.values()) {
    const hit = list.find((t) => t.id === id);
    if (hit) return hit;
  }
  return state.todayTasks.find((t) => t.id === id) ?? null;
}

function recurrenceSignature(task: Pick<
  Task,
  | 'title'
  | 'subject'
  | 'chapter'
  | 'topic'
  | 'duration_minutes'
  | 'priority'
  | 'exam_id'
  | 'is_recurring'
  | 'recurrence_pattern'
  | 'notes'
  | 'start_minutes'
>): string {
  return JSON.stringify({
    title: task.title ?? '',
    subject: task.subject ?? '',
    chapter: task.chapter ?? '',
    topic: task.topic ?? '',
    duration_minutes: task.duration_minutes ?? null,
    priority: task.priority ?? '',
    exam_id: task.exam_id ?? '',
    is_recurring: Boolean(task.is_recurring),
    recurrence_pattern: task.recurrence_pattern ?? '',
    notes: task.notes ?? '',
    start_minutes: task.start_minutes ?? null,
  });
}

function shouldOccurOnDate(baseDateKey: string, targetDateKey: string, recurrencePattern: string | null): boolean {
  const pattern = (recurrencePattern ?? 'weekly').trim().toLowerCase();
  const base = parseISO(`${baseDateKey}T12:00:00`);
  const target = parseISO(`${targetDateKey}T12:00:00`);
  if (Number.isNaN(base.getTime()) || Number.isNaN(target.getTime())) return false;

  if (pattern === 'daily') return true;
  if (pattern === 'weekdays') {
    const day = getISODay(target);
    return day >= 1 && day <= 5;
  }
  if (pattern === 'weekly') {
    return getISODay(target) === getISODay(base);
  }
  if (pattern.startsWith('custom:')) {
    const days = pattern
      .slice('custom:'.length)
      .split(',')
      .map((n) => parseInt(n.trim(), 10))
      .filter((n) => !Number.isNaN(n) && n >= 1 && n <= 7);
    if (!days.length) return false;
    return days.includes(getISODay(target));
  }
  return false;
}

async function ensureRecurringTasksForRange(uid: string, from: string, to: string): Promise<void> {
  const { data: recurringRows, error: recurringErr } = await supabase
    .from('tasks')
    .select('*')
    .eq('user_id', uid)
    .eq('is_recurring', true)
    .not('recurrence_pattern', 'is', null)
    .order('date', { ascending: true });
  if (recurringErr || !recurringRows?.length) return;

  const { data: inRangeRows, error: inRangeErr } = await supabase
    .from('tasks')
    .select('*')
    .eq('user_id', uid)
    .gte('date', from)
    .lte('date', to);
  if (inRangeErr) return;

  const existing = inRangeRows ?? [];
  const existingSet = new Set(existing.map((t) => `${recurrenceSignature(t)}|${t.date}`));
  const sortOrderByDate = new Map<string, number>();
  for (const row of existing) {
    sortOrderByDate.set(row.date, Math.max(sortOrderByDate.get(row.date) ?? -1, row.sort_order ?? -1));
  }

  const recurringBySignature = new Map<string, Task>();
  for (const row of recurringRows as Task[]) {
    const sig = recurrenceSignature(row);
    const prev = recurringBySignature.get(sig);
    if (!prev || row.date < prev.date) {
      recurringBySignature.set(sig, row);
    }
  }

  const inserts: TablesInsert<'tasks'>[] = [];
  for (const template of recurringBySignature.values()) {
    let day = parseISO(`${from}T12:00:00`);
    const end = parseISO(`${to}T12:00:00`);
    while (day.getTime() <= end.getTime()) {
      const dateKey = format(day, 'yyyy-MM-dd');
      if (shouldOccurOnDate(template.date, dateKey, template.recurrence_pattern)) {
        const dedupeKey = `${recurrenceSignature(template)}|${dateKey}`;
        if (!existingSet.has(dedupeKey)) {
          const nextSort = (sortOrderByDate.get(dateKey) ?? -1) + 1;
          sortOrderByDate.set(dateKey, nextSort);
          inserts.push({
            title: template.title,
            subject: template.subject,
            chapter: template.chapter,
            topic: template.topic,
            date: dateKey,
            duration_minutes: template.duration_minutes,
            priority: template.priority,
            completed: false,
            completed_at: null,
            sort_order: nextSort,
            exam_id: template.exam_id,
            is_recurring: true,
            recurrence_pattern: template.recurrence_pattern,
            notes: template.notes,
            start_minutes: template.start_minutes,
            user_id: uid,
          });
          existingSet.add(dedupeKey);
        }
      }
      day = addDays(day, 1);
    }
  }

  if (!inserts.length) return;
  await supabase.from('tasks').insert(inserts);
}

export const useTaskStore = create<TaskState>()(
  persist(
    immer((set, get) => ({
      todayTasks: [],
      weekTasks: new Map<string, Task[]>(),
      loading: { fetch: false, mutate: false },
      error: null,

      fetchTasks: async (date) => {
        const uid = (await supabase.auth.getUser()).data.user?.id;
        if (!uid) {
          return { success: false as const, error: 'Not signed in' };
        }
        const key = toDateKey(date);
        if (!getIsOnline()) {
          const list = get().weekTasks.get(key) ?? [];
          set((d) => {
            d.todayTasks = list;
            d.error = null;
          });
          return { success: true as const };
        }
        set((d) => {
          d.loading.fetch = true;
          d.error = null;
        });
        try {
          await ensureRecurringTasksForRange(uid, key, key);
          const { data, error } = await supabase
            .from('tasks')
            .select('*')
            .eq('user_id', uid)
            .eq('date', key)
            .order('sort_order', { ascending: true });
          if (error) throw error;
          const list = data ?? [];
          set((d) => {
            d.todayTasks = list;
            d.weekTasks.set(key, list);
          });
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not load tasks';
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

      addTask: async (row) => {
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
            const id = generateMutationId();
            const insertPayload: TablesInsert<'tasks'> & { id: string } = {
              id,
              title: row.title,
              subject: row.subject ?? null,
              chapter: row.chapter ?? null,
              topic: row.topic ?? null,
              date: row.date,
              duration_minutes: row.duration_minutes ?? null,
              priority: row.priority ?? null,
              completed: row.completed ?? false,
              completed_at: row.completed_at ?? null,
              sort_order: row.sort_order ?? null,
              exam_id: row.exam_id ?? null,
              is_recurring: row.is_recurring ?? null,
              recurrence_pattern: row.recurrence_pattern ?? null,
              notes: row.notes ?? null,
              start_minutes: row.start_minutes ?? null,
            };
            const optimistic = {
              ...insertPayload,
              user_id: uid,
              created_at: new Date().toISOString(),
            } as Task;
            const dateKey = optimistic.date;
            set((d) => {
              const bucket = d.weekTasks.get(dateKey) ?? [];
              d.weekTasks.set(dateKey, [...bucket, optimistic]);
              if (dateKey === toDateKey(new Date())) {
                d.todayTasks = d.weekTasks.get(dateKey) ?? [];
              }
            });
            useSyncStore.getState().enqueue({
              opId: generateMutationId(),
              kind: 'task_insert',
              insert: insertPayload,
            });
            void rescheduleAll();
            return { success: true as const };
          }
          const { data, error } = await supabase
            .from('tasks')
            .insert({ ...row, user_id: uid })
            .select()
            .single();
          if (error) throw error;
          if (data) {
            const key = data.date;
            const todayKey = toDateKey(new Date());
            set((d) => {
              const bucket = d.weekTasks.get(key) ?? [];
              d.weekTasks.set(key, [...bucket, data]);
              if (key === todayKey) {
                d.todayTasks = d.weekTasks.get(key) ?? [];
              }
            });
          }
          void rescheduleAll();
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not add task';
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

      updateTask: async (id, updates) => {
        set((d) => {
          d.loading.mutate = true;
          d.error = null;
        });
        try {
          if (!getIsOnline()) {
            const prev = findTaskById(get(), id);
            if (!prev) {
              return { success: false as const, error: 'Task not found' };
            }
            const merged = { ...prev, ...updates } as Task;
            get().applyLocalTaskRow(merged);
            useSyncStore.getState().enqueue({
              opId: generateMutationId(),
              kind: 'task_update',
              id,
              patch: updates,
            });
            void rescheduleAll();
            return { success: true as const };
          }
          const { data, error } = await supabase.from('tasks').update(updates).eq('id', id).select().single();
          if (error) throw error;
          if (data) {
            set((d) => {
              for (const [dateKey, list] of d.weekTasks.entries()) {
                d.weekTasks.set(
                  dateKey,
                  list.filter((t) => t.id !== id),
                );
              }
              const newKey = data.date;
              const bucket = d.weekTasks.get(newKey) ?? [];
              const merged = [...bucket, data].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
              d.weekTasks.set(newKey, merged);
              const todayKey = toDateKey(new Date());
              d.todayTasks = d.weekTasks.get(todayKey) ?? [];
            });
          }
          void rescheduleAll();
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not update task';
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

      applyLocalTaskRow: (task) => {
        set((d) => {
          for (const [dateKey, list] of d.weekTasks.entries()) {
            d.weekTasks.set(
              dateKey,
              list.filter((t) => t.id !== task.id),
            );
          }
          const newKey = task.date;
          const bucket = d.weekTasks.get(newKey) ?? [];
          const merged = [...bucket, task].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
          d.weekTasks.set(newKey, merged);
          const todayKey = toDateKey(new Date());
          d.todayTasks = d.weekTasks.get(todayKey) ?? [];
        });
      },

      removeLocalTaskById: (id) => {
        set((d) => {
          for (const [dateKey, list] of d.weekTasks.entries()) {
            d.weekTasks.set(
              dateKey,
              list.filter((t) => t.id !== id),
            );
          }
          d.todayTasks = d.todayTasks.filter((t) => t.id !== id);
        });
      },

      toggleComplete: async (id, completed) => {
        if (!completed) {
          return get().updateTask(id, { completed: false, completed_at: null });
        }
        const task = findTaskById(get(), id);
        if (!task) {
          return { success: false as const, error: 'Task not found' };
        }
        if (task.completed) {
          return { success: true as const };
        }
        set((d) => {
          d.loading.mutate = true;
          d.error = null;
        });
        try {
          if (!getIsOnline()) {
            const completedAt = new Date().toISOString();
            const optimistic = { ...task, completed: true, completed_at: completedAt } as Task;
            get().applyLocalTaskRow(optimistic);
            useSyncStore.getState().enqueue({
              opId: generateMutationId(),
              kind: 'task_complete',
              taskId: id,
            });
            return { success: true as const };
          }
          const isPremium = useSubscriptionStore.getState().isPremium;
          const result = await completeTaskWithSideEffects(task, { isPremium });
          if (!result.success) {
            set((d) => {
              d.error = result.error;
            });
            return { success: false as const, error: result.error };
          }
          get().applyLocalTaskRow(result.task);
          void useStudyLogStore.getState().fetchLogs(new Date());
          if (result.newAchievements.length) {
            Toast.show({
              type: 'success',
              text1: 'Achievement unlocked',
              text2: result.newAchievements.map((a) => a.name).join(', '),
            });
          }
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not complete task';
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

      deleteTask: async (id) => {
        set((d) => {
          d.loading.mutate = true;
          d.error = null;
        });
        try {
          if (!getIsOnline()) {
            set((d) => {
              for (const [dateKey, list] of d.weekTasks.entries()) {
                d.weekTasks.set(
                  dateKey,
                  list.filter((t) => t.id !== id),
                );
              }
              d.todayTasks = d.todayTasks.filter((t) => t.id !== id);
            });
            useSyncStore.getState().enqueue({
              opId: generateMutationId(),
              kind: 'task_delete',
              id,
            });
            void rescheduleAll();
            return { success: true as const };
          }
          const { error } = await supabase.from('tasks').delete().eq('id', id);
          if (error) throw error;
          set((d) => {
            for (const [dateKey, list] of d.weekTasks.entries()) {
              d.weekTasks.set(
                dateKey,
                list.filter((t) => t.id !== id),
              );
            }
            d.todayTasks = d.todayTasks.filter((t) => t.id !== id);
          });
          void rescheduleAll();
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not delete task';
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

      reorderTasks: async (orderedIds, dateKey) => {
        set((d) => {
          d.loading.mutate = true;
          d.error = null;
        });
        try {
          if (!getIsOnline()) {
            const list = get().weekTasks.get(dateKey) ?? get().todayTasks;
            const map = new Map(list.map((t) => [t.id, t] as const));
            const reordered: Task[] = [];
            for (let i = 0; i < orderedIds.length; i += 1) {
              const t = map.get(orderedIds[i]);
              if (!t) {
                throw new Error('Missing task in reorder');
              }
              reordered.push({ ...t, sort_order: i });
            }
            set((d) => {
              d.weekTasks.set(dateKey, reordered);
              if (dateKey === toDateKey(new Date())) {
                d.todayTasks = reordered;
              }
            });
            useSyncStore.getState().enqueue({
              opId: generateMutationId(),
              kind: 'task_reorder',
              dateKey,
              orderedIds,
            });
            return { success: true as const };
          }
          const updates = orderedIds.map((taskId, index) =>
            supabase.from('tasks').update({ sort_order: index }).eq('id', taskId),
          );
          const results = await Promise.all(updates);
          const failed = results.find((r) => r.error);
          if (failed?.error) throw failed.error;

          const list = get().weekTasks.get(dateKey) ?? get().todayTasks;
          const map = new Map(list.map((t) => [t.id, t] as const));
          const reordered: Task[] = [];
          for (let i = 0; i < orderedIds.length; i += 1) {
            const t = map.get(orderedIds[i]);
            if (!t) {
              throw new Error('Missing task in reorder');
            }
            reordered.push({ ...t, sort_order: i });
          }

          set((d) => {
            d.weekTasks.set(dateKey, reordered);
            if (dateKey === toDateKey(new Date())) {
              d.todayTasks = reordered;
            }
          });
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not reorder tasks';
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

      fetchTasksInRange: async (from, to) => {
        const uid = (await supabase.auth.getUser()).data.user?.id;
        if (!uid) {
          return { success: false as const, error: 'Not signed in' };
        }
        if (!getIsOnline()) {
          return { success: true as const };
        }
        set((d) => {
          d.loading.fetch = true;
          d.error = null;
        });
        try {
          await ensureRecurringTasksForRange(uid, from, to);
          const { data, error } = await supabase
            .from('tasks')
            .select('*')
            .eq('user_id', uid)
            .gte('date', from)
            .lte('date', to)
            .order('date', { ascending: true })
            .order('sort_order', { ascending: true });
          if (error) throw error;
          const byDate = new Map<string, Task[]>();
          for (const t of data ?? []) {
            const arr = byDate.get(t.date) ?? [];
            arr.push(t);
            byDate.set(t.date, arr);
          }
          set((d) => {
            for (const [k, list] of byDate) {
              d.weekTasks.set(k, list);
            }
            const todayKey = toDateKey(new Date());
            if (byDate.has(todayKey)) {
              d.todayTasks = byDate.get(todayKey) ?? [];
            }
          });
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not load tasks';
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

      countTasksOnDate: async (dateKey) => {
        const uid = (await supabase.auth.getUser()).data.user?.id;
        if (!uid) return 0;
        const { count, error } = await supabase
          .from('tasks')
          .select('*', { count: 'exact', head: true })
          .eq('user_id', uid)
          .eq('date', dateKey);
        if (error) return 0;
        return count ?? 0;
      },

      copyPreviousWeekTasks: async (targetWeekMonday) => {
        const uid = (await supabase.auth.getUser()).data.user?.id;
        if (!uid) {
          return { success: false as const, error: 'Not signed in' };
        }
        if (!getIsOnline()) {
          return { success: false as const, error: 'Connect to the internet to copy last week’s tasks.' };
        }
        set((d) => {
          d.loading.mutate = true;
          d.error = null;
        });
        try {
          const targetMonday = parseISO(`${targetWeekMonday}T12:00:00`);
          const sourceMonday = subDays(targetMonday, 7);
          const sourceFrom = format(sourceMonday, 'yyyy-MM-dd');
          const sourceTo = format(addDays(sourceMonday, 6), 'yyyy-MM-dd');

          const { data: sourceTasks, error } = await supabase
            .from('tasks')
            .select('*')
            .eq('user_id', uid)
            .gte('date', sourceFrom)
            .lte('date', sourceTo);
          if (error) throw error;
          if (!sourceTasks?.length) {
            return { success: false as const, error: 'No tasks in the previous week to copy' };
          }

          const inserts = sourceTasks.map((t) => ({
            title: t.title,
            subject: t.subject,
            chapter: t.chapter,
            topic: t.topic,
            date: format(addDays(parseISO(`${t.date}T12:00:00`), 7), 'yyyy-MM-dd'),
            duration_minutes: t.duration_minutes,
            priority: t.priority,
            completed: false,
            completed_at: null,
            sort_order: t.sort_order,
            exam_id: t.exam_id,
            is_recurring: t.is_recurring,
            recurrence_pattern: t.recurrence_pattern,
            notes: t.notes,
            start_minutes: t.start_minutes,
          }));

          const { data: inserted, error: insErr } = await supabase.from('tasks').insert(inserts).select();
          if (insErr) throw insErr;

          set((d) => {
            for (const row of inserted ?? []) {
              const key = row.date;
              const bucket = d.weekTasks.get(key) ?? [];
              d.weekTasks.set(key, [...bucket, row]);
              if (key === toDateKey(new Date())) {
                d.todayTasks = d.weekTasks.get(key) ?? [];
              }
            }
          });
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not copy week';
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

      addTasksBulk: async (rows) => {
        const uid = (await supabase.auth.getUser()).data.user?.id;
        if (!uid) {
          return { success: false as const, error: 'Not signed in' };
        }
        if (!rows.length) {
          return { success: true as const };
        }
        set((d) => {
          d.loading.mutate = true;
          d.error = null;
        });
        try {
          if (!getIsOnline()) {
            const withIds = rows.map((r, i) => {
              const id = generateMutationId();
              const base: TablesInsert<'tasks'> & { id: string } = {
                id,
                title: r.title,
                subject: r.subject ?? null,
                chapter: r.chapter ?? null,
                topic: r.topic ?? null,
                date: r.date,
                duration_minutes: r.duration_minutes ?? null,
                priority: r.priority ?? null,
                completed: r.completed ?? false,
                completed_at: r.completed_at ?? null,
                sort_order: r.sort_order ?? i,
                exam_id: r.exam_id ?? null,
                is_recurring: r.is_recurring ?? null,
                recurrence_pattern: r.recurrence_pattern ?? null,
                notes: r.notes ?? null,
                start_minutes: r.start_minutes ?? null,
              };
              return {
                row: base,
                optimistic: { ...base, user_id: uid, created_at: new Date().toISOString() } as Task,
              };
            });
            set((d) => {
              for (const { row, optimistic } of withIds) {
                const key = optimistic.date;
                const bucket = d.weekTasks.get(key) ?? [];
                d.weekTasks.set(key, [...bucket, optimistic]);
                if (key === toDateKey(new Date())) {
                  d.todayTasks = d.weekTasks.get(key) ?? [];
                }
              }
            });
            useSyncStore.getState().enqueue({
              opId: generateMutationId(),
              kind: 'tasks_bulk_insert',
              rows: withIds.map((x) => x.row),
            });
            void rescheduleAll();
            return { success: true as const };
          }
          const payload = rows.map((r, i) => ({
            ...r,
            user_id: uid,
            sort_order: r.sort_order ?? i,
          }));
          const { data, error } = await supabase.from('tasks').insert(payload).select();
          if (error) throw error;
          set((d) => {
            for (const row of data ?? []) {
              const key = row.date;
              const bucket = d.weekTasks.get(key) ?? [];
              d.weekTasks.set(key, [...bucket, row]);
              if (key === toDateKey(new Date())) {
                d.todayTasks = d.weekTasks.get(key) ?? [];
              }
            }
          });
          void rescheduleAll();
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not add tasks';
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
    })),
    {
      name: 'examready-tasks',
      storage: mmkvPersistStorage,
      partialize: (s) =>
        ({
          todayTasks: s.todayTasks,
          weekTasksObj: weekTasksToRecord(s.weekTasks),
        }) as Pick<TaskState, 'todayTasks'> & { weekTasksObj: WeekTasksSerialized },
      merge: (persisted, current) => {
        const p = persisted as Partial<TaskState> & { weekTasksObj?: WeekTasksSerialized };
        const week = p.weekTasksObj ? recordToWeekTasks(p.weekTasksObj) : current.weekTasks;
        return {
          ...current,
          ...p,
          weekTasks: week,
          loading: current.loading,
          error: current.error,
        };
      },
    },
  ),
);
