import { useEffect, useRef } from 'react';

import { getIsOnline, subscribeNetworkStatus } from '@/lib/networkState';
import { supabase } from '@/lib/supabase';
import { flushOfflineMutationQueue } from '@/services/offlineQueueSyncService';
import { useAuthStore } from '@/stores/authStore';
import { useStudyLogStore } from '@/stores/studyLogStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useTaskStore } from '@/stores/taskStore';
import type { Task } from '@/types/database.types';

const AUTO_SYNC_MS = 5 * 60 * 1000;

export function SyncBootstrap() {
  const uid = useAuthStore((s) => s.session?.user?.id);
  const isPremium = useSubscriptionStore((s) => s.isPremium);
  const realtimeRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  useEffect(() => {
    const unsub = subscribeNetworkStatus((online) => {
      if (online && useAuthStore.getState().session?.user) {
        void flushOfflineMutationQueue();
      }
    });
    return unsub;
  }, []);

  useEffect(() => {
    const t = setInterval(() => {
      if (getIsOnline() && useAuthStore.getState().session?.user) {
        void flushOfflineMutationQueue();
      }
    }, AUTO_SYNC_MS);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (realtimeRef.current) {
      void supabase.removeChannel(realtimeRef.current);
      realtimeRef.current = null;
    }

    if (!uid || !isPremium) return;

    const channel = supabase
      .channel(`examready-realtime-${uid}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tasks', filter: `user_id=eq.${uid}` },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const oldRow = payload.old as { id?: string } | null;
            if (oldRow?.id) useTaskStore.getState().removeLocalTaskById(oldRow.id);
            return;
          }
          const row = payload.new as Task | null;
          if (row) useTaskStore.getState().applyLocalTaskRow(row);
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'study_logs', filter: `user_id=eq.${uid}` },
        () => {
          if (getIsOnline()) void useStudyLogStore.getState().fetchLogs(new Date());
        },
      )
      .subscribe();

    realtimeRef.current = channel;

    return () => {
      void supabase.removeChannel(channel);
      realtimeRef.current = null;
    };
  }, [uid, isPremium]);

  return null;
}
