import { parseISO } from 'date-fns';

import { useAuthStore } from '@/stores/authStore';
import { incrementTaskCompletionCount } from '@/services/taskAdCounter';
import { showTaskCompletionInterstitial } from '@/services/interstitialAdService';
import { supabase } from '@/lib/supabase';
import { applyLeaderboardDelta } from '@/services/leaderboardService';
import { evaluateAchievements, celebrateAchievements } from '@/services/achievementService';
import type { Achievement, Task } from '@/types/database.types';

export type CompleteTaskOptions = {
  isPremium: boolean;
  /** When true, do not increment/show the every-5th interstitial (e.g. bulk complete). */
  skipInterstitial?: boolean;
  /** When true, skip completion counter increment (caller batches increments). */
  skipCounterIncrement?: boolean;
  /** When true, skip profile refresh (caller refreshes once after a batch). */
  skipProfileRefresh?: boolean;
};

export type CompleteTaskResult =
  | {
      success: true;
      task: Task;
      newAchievements: Achievement[];
      showInterstitial: boolean;
    }
  | { success: false; error: string };

function studyMinutesForTask(task: Task): number {
  const raw = task.duration_minutes ?? 0;
  return raw > 0 ? raw : 1;
}

export async function completeTaskWithSideEffects(
  task: Task,
  options: CompleteTaskOptions,
): Promise<CompleteTaskResult> {
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) {
    return { success: false, error: 'Not signed in' };
  }
  if (task.completed) {
    return { success: false, error: 'Task already completed' };
  }

  const completedAt = new Date().toISOString();
  const mins = studyMinutesForTask(task);
  const logDate = task.date;

  const { data: updatedTask, error: taskErr } = await supabase
    .from('tasks')
    .update({ completed: true, completed_at: completedAt })
    .eq('id', task.id)
    .select()
    .single();
  if (taskErr || !updatedTask) {
    return { success: false, error: taskErr?.message ?? 'Could not update task' };
  }
  // DB trigger `trg_tasks_completed_study_log` inserts a planned study_log and
  // handles profile/streak side-effects. Avoid duplicating those writes here.

  const lb = await applyLeaderboardDelta(
    uid,
    parseISO(logDate),
    { studyMinutes: mins, tasks: 1 },
    task.exam_id ?? null,
  );
  if (!lb.success) {
    // Leaderboard is a secondary side-effect; do not block task completion.
    // This avoids false-negative UX when task + planned log already succeeded.
    console.warn('Leaderboard update skipped:', lb.error);
  }

  let newAchievements: Achievement[] = [];
  try {
    newAchievements = await evaluateAchievements();
    celebrateAchievements(newAchievements);
  } catch {
    newAchievements = [];
  }

  let showInterstitial = false;
  if (!options.isPremium && !options.skipInterstitial && !options.skipCounterIncrement) {
    const n = await incrementTaskCompletionCount();
    if (n > 0 && n % 5 === 0) {
      showInterstitial = true;
      await showTaskCompletionInterstitial();
    }
  }

  if (!options.skipProfileRefresh) {
    void useAuthStore.getState().refreshSession();
  }

  return { success: true, task: updatedTask, newAchievements, showInterstitial };
}

/** After bulk completes with skipCounterIncrement, bump counter once per task and maybe show ad. */
export async function applyBulkCompletionAdCounter(
  isPremium: boolean,
  completedCount: number,
): Promise<void> {
  if (isPremium || completedCount <= 0) return;
  for (let i = 0; i < completedCount; i++) {
    const n = await incrementTaskCompletionCount();
    if (n % 5 === 0) {
      await showTaskCompletionInterstitial();
    }
  }
}
