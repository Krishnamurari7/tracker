import AsyncStorage from '@react-native-async-storage/async-storage';
import { format } from 'date-fns';

import { supabase } from '@/lib/supabase';
import { applyLeaderboardDelta } from '@/services/leaderboardService';
import { evaluateAchievementsAndCelebrate } from '@/services/achievementService';
import type { FocusSession } from '@/types/database.types';

function leaderboardFlagKey(sessionId: string) {
  return `examready_lb_focus_${sessionId}`;
}

export type SessionSummarySyncResult =
  | { success: true; focusScore: number; studyLogId: string }
  | { success: false; error: string };

const FOCUS_LOG_NOTE_PREFIX = 'focus_session:';

export function computeFocusScore(session: FocusSession): number {
  const pauses = session.pause_count ?? 0;
  const planned = session.planned_minutes ?? 0;
  const actual = session.actual_minutes ?? 0;
  let earlyEndPenalty = 0;
  if (planned > 0 && actual < planned) {
    earlyEndPenalty = Math.min(25, Math.round(((planned - actual) / planned) * 25));
  }
  if (session.completed === false) {
    earlyEndPenalty = Math.max(earlyEndPenalty, 20);
  }
  const raw = 100 - pauses * 5 - earlyEndPenalty;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

export async function syncFocusSessionSummary(session: FocusSession): Promise<SessionSummarySyncResult> {
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) {
    return { success: false, error: 'Not signed in' };
  }

  const focusScore = computeFocusScore(session);

  const { error: focusErr } = await supabase
    .from('focus_sessions')
    .update({
      focus_score: focusScore,
      end_time: session.end_time ?? new Date().toISOString(),
      actual_minutes: session.actual_minutes ?? 0,
      completed: session.completed ?? true,
    })
    .eq('id', session.id)
    .eq('user_id', uid);

  if (focusErr) {
    return { success: false, error: focusErr.message };
  }

  const note = `${FOCUS_LOG_NOTE_PREFIX}${session.id}`;
  const { data: existingLog } = await supabase
    .from('study_logs')
    .select('id')
    .eq('user_id', uid)
    .eq('notes', note)
    .maybeSingle();

  let studyLogId = existingLog?.id;

  if (!studyLogId) {
    const logDate = format(new Date(), 'yyyy-MM-dd');
    const duration = Math.max(1, session.actual_minutes ?? 1);
    const { data: inserted, error: logErr } = await supabase
      .from('study_logs')
      .insert({
        user_id: uid,
        date: logDate,
        subject: session.subject?.trim() ? session.subject : 'General',
        chapter: session.chapter,
        topic: session.chapter,
        duration_minutes: duration,
        log_type: 'focus',
        notes: note,
      })
      .select('id')
      .single();

    if (logErr || !inserted) {
      return { success: false, error: logErr?.message ?? 'Could not create study log' };
    }
    studyLogId = inserted.id;
  }

  const lbDone = await AsyncStorage.getItem(leaderboardFlagKey(session.id));
  if (!lbDone) {
    const lb = await applyLeaderboardDelta(
      uid,
      new Date(),
      {
        focusSessions: 1,
        studyMinutes: session.actual_minutes ?? 0,
      },
      null,
    );
    if (!lb.success) {
      return { success: false, error: lb.error };
    }
    await AsyncStorage.setItem(leaderboardFlagKey(session.id), '1');
  }

  void evaluateAchievementsAndCelebrate();

  return { success: true, focusScore, studyLogId };
}

export async function updateFocusStudyLogRating(studyLogId: string, qualityRating: number): Promise<{ success: true } | { success: false; error: string }> {
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) {
    return { success: false, error: 'Not signed in' };
  }
  const { error } = await supabase
    .from('study_logs')
    .update({ quality_rating: qualityRating })
    .eq('id', studyLogId)
    .eq('user_id', uid);
  if (error) {
    return { success: false, error: error.message };
  }
  return { success: true };
}
