import { addYears, format, subYears } from 'date-fns';

import { getIsOnline } from '@/lib/networkState';
import { supabase } from '@/lib/supabase';
import { rescheduleAll } from '@/services/notificationSchedulingService';
import { completeTaskWithSideEffects } from '@/services/taskCompletionService';
import { useAuthStore } from '@/stores/authStore';
import { useStudyLogStore } from '@/stores/studyLogStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useSyncStore, type QueuedMutation } from '@/stores/syncStore';
import { useTaskStore } from '@/stores/taskStore';
import type { Task } from '@/types/database.types';

export type SyncRunResult = { success: true } | { success: false; error: string };

function isUniqueViolation(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return err.code === '23505' || (err.message?.includes('duplicate') ?? false);
}

async function processMutation(op: QueuedMutation, uid: string): Promise<void> {
  const isPremium = useSubscriptionStore.getState().isPremium;

  switch (op.kind) {
    case 'task_insert': {
      const { error } = await supabase.from('tasks').insert({ ...op.insert, user_id: uid });
      if (error && !isUniqueViolation(error)) throw error;
      return;
    }
    case 'tasks_bulk_insert': {
      const rows = op.rows.map((r) => ({ ...r, user_id: uid }));
      const { error } = await supabase.from('tasks').insert(rows);
      if (error && !isUniqueViolation(error)) throw error;
      return;
    }
    case 'task_update': {
      const { error } = await supabase.from('tasks').update(op.patch).eq('id', op.id).eq('user_id', uid);
      if (error) throw error;
      return;
    }
    case 'task_delete': {
      const { error } = await supabase.from('tasks').delete().eq('id', op.id).eq('user_id', uid);
      if (error) throw error;
      return;
    }
    case 'task_reorder': {
      const updates = op.orderedIds.map((taskId, index) =>
        supabase.from('tasks').update({ sort_order: index }).eq('id', taskId).eq('user_id', uid),
      );
      const results = await Promise.all(updates);
      const failed = results.find((r) => r.error);
      if (failed?.error) throw failed.error;
      return;
    }
    case 'task_complete': {
      const { data: fresh } = await supabase
        .from('tasks')
        .select('*')
        .eq('id', op.taskId)
        .eq('user_id', uid)
        .maybeSingle();
      if (!fresh) return;
      if (fresh.completed) return;
      const result = await completeTaskWithSideEffects(fresh as Task, {
        isPremium,
        skipInterstitial: true,
        skipCounterIncrement: false,
        skipProfileRefresh: true,
      });
      if (!result.success) throw new Error(result.error);
      useTaskStore.getState().applyLocalTaskRow(result.task);
      return;
    }
    case 'study_log_insert': {
      const { error } = await supabase.from('study_logs').insert({ ...op.insert, user_id: uid });
      if (error && !isUniqueViolation(error)) throw error;
      return;
    }
    case 'study_log_update': {
      const { error } = await supabase.from('study_logs').update(op.patch).eq('id', op.id).eq('user_id', uid);
      if (error) throw error;
      return;
    }
    case 'study_log_delete': {
      const { error } = await supabase.from('study_logs').delete().eq('id', op.id).eq('user_id', uid);
      if (error) throw error;
      return;
    }
    default: {
      const _: never = op;
      return _;
    }
  }
}

/** Pull remote rows into persisted stores (server wins over optimistic local). */
export async function pullRemoteIntoLocalStores(): Promise<void> {
  const uid = useAuthStore.getState().user?.id ?? useAuthStore.getState().session?.user?.id;
  if (!uid) return;

  const from = format(subYears(new Date(), 2), 'yyyy-MM-dd');
  const to = format(addYears(new Date(), 1), 'yyyy-MM-dd');

  await useTaskStore.getState().fetchTasksInRange(from, to);
  await useStudyLogStore.getState().fetchLogs(new Date());
  await useAuthStore.getState().refreshSession();
}

export async function flushOfflineMutationQueue(): Promise<SyncRunResult> {
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) {
    return { success: true };
  }

  if (!getIsOnline()) {
    return { success: false, error: 'Offline' };
  }

  const sync = useSyncStore.getState();
  if (!sync.mutationQueue.length) {
    sync.setSyncStatus('syncing');
    try {
      await pullRemoteIntoLocalStores();
      void rescheduleAll();
      sync.setLastSyncedAt(Date.now());
      sync.setSyncStatus('synced');
      return { success: true };
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Sync failed';
      sync.setSyncStatus('error');
      sync.setSyncError(message);
      return { success: false, error: message };
    }
  }

  sync.setSyncStatus('syncing');
  sync.setSyncError(null);

  const queue = [...useSyncStore.getState().mutationQueue];
  for (const op of queue) {
    try {
      await processMutation(op, uid);
      useSyncStore.getState().removeFirstMutation();
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Sync failed';
      sync.setSyncStatus('error');
      sync.setSyncError(message);
      return { success: false, error: message };
    }
  }

  await pullRemoteIntoLocalStores();
  void rescheduleAll();
  const after = useSyncStore.getState();
  after.setLastSyncedAt(Date.now());
  after.setSyncStatus('synced');
  return { success: true };
}

export async function runFullSync(): Promise<SyncRunResult> {
  if (!getIsOnline()) {
    return { success: false, error: 'Offline' };
  }
  return flushOfflineMutationQueue();
}
