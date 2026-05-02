import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';

import { mmkvPersistStorage } from '@/lib/zustandStorage';
import type { TablesInsert, TablesUpdate } from '@/types/database.types';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

export type QueuedMutation =
  | { opId: string; kind: 'task_insert'; insert: TablesInsert<'tasks'> & { id: string } }
  | { opId: string; kind: 'tasks_bulk_insert'; rows: (TablesInsert<'tasks'> & { id: string })[] }
  | { opId: string; kind: 'task_update'; id: string; patch: TablesUpdate<'tasks'> }
  | { opId: string; kind: 'task_delete'; id: string }
  | { opId: string; kind: 'task_complete'; taskId: string }
  | { opId: string; kind: 'task_reorder'; dateKey: string; orderedIds: string[] }
  | { opId: string; kind: 'study_log_insert'; insert: TablesInsert<'study_logs'> & { id: string } }
  | { opId: string; kind: 'study_log_update'; id: string; patch: TablesUpdate<'study_logs'> }
  | { opId: string; kind: 'study_log_delete'; id: string };

type SyncState = {
  mutationQueue: QueuedMutation[];
  lastSyncedAt: number | null;
  syncStatus: SyncStatus;
  syncError: string | null;
  enqueue: (op: QueuedMutation) => void;
  removeFirstMutation: () => void;
  setSyncStatus: (s: SyncStatus) => void;
  setSyncError: (msg: string | null) => void;
  setLastSyncedAt: (t: number) => void;
  clearQueue: () => void;
  resetForLogout: () => void;
};

export function generateMutationId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `m-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export const useSyncStore = create<SyncState>()(
  persist(
    immer((set) => ({
      mutationQueue: [],
      lastSyncedAt: null,
      syncStatus: 'idle',
      syncError: null,

      enqueue: (op) => {
        set((d) => {
          d.mutationQueue.push(op);
          d.syncError = null;
        });
      },

      removeFirstMutation: () => {
        set((d) => {
          d.mutationQueue.shift();
        });
      },

      setSyncStatus: (s) => {
        set((d) => {
          d.syncStatus = s;
        });
      },

      setSyncError: (msg) => {
        set((d) => {
          d.syncError = msg;
        });
      },

      setLastSyncedAt: (t) => {
        set((d) => {
          d.lastSyncedAt = t;
        });
      },

      clearQueue: () => {
        set((d) => {
          d.mutationQueue = [];
        });
      },

      resetForLogout: () => {
        set((d) => {
          d.mutationQueue = [];
          d.lastSyncedAt = null;
          d.syncStatus = 'idle';
          d.syncError = null;
        });
      },
    })),
    {
      name: 'examready-sync-queue',
      storage: mmkvPersistStorage,
      partialize: (s) => ({
        mutationQueue: s.mutationQueue,
        lastSyncedAt: s.lastSyncedAt,
      }),
      merge: (persisted, current) => {
        const p = persisted as Partial<SyncState>;
        return {
          ...current,
          ...p,
          syncStatus: 'idle',
          syncError: null,
        };
      },
    },
  ),
);
