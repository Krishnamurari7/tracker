import { differenceInCalendarDays, parseISO } from 'date-fns';

import { supabase } from '@/lib/supabase';
import { useAchievementCelebrationStore } from '@/stores/achievementCelebrationStore';
import type { Achievement } from '@/types/database.types';

function longestConsecutiveStudyDays(dates: string[]): number {
  const sorted = [...new Set(dates)].sort();
  if (!sorted.length) return 0;
  let best = 1;
  let cur = 1;
  for (let i = 1; i < sorted.length; i++) {
    const a = parseISO(sorted[i - 1]!);
    const b = parseISO(sorted[i]!);
    if (differenceInCalendarDays(b, a) === 1) {
      cur += 1;
      best = Math.max(best, cur);
    } else {
      cur = 1;
    }
  }
  return best;
}

export type AchievementMetrics = {
  streakDays: number;
  focusSessionsCompleted: number;
  tasksCompleted: number;
  syllabusPercent: number;
  earlyBirdLogs: number;
  nightOwlLogs: number;
  shareCount: number;
  consecutiveStudyDays: number;
};

export async function fetchAchievementMetrics(userId: string): Promise<AchievementMetrics> {
  const [
    profileRes,
    focusRes,
    tasksRes,
    userExamsRes,
    studyDatesRes,
    timeBucketsRes,
  ] = await Promise.all([
    supabase.from('profiles').select('streak_count, share_count').eq('id', userId).maybeSingle(),
    supabase
      .from('focus_sessions')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('completed', true),
    supabase
      .from('tasks')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('completed', true),
    supabase.from('user_exams').select('exam_id').eq('user_id', userId),
    supabase.from('study_logs').select('date').eq('user_id', userId),
    supabase.rpc('achievement_study_time_counts', { p_user_id: userId }),
  ]);

  if (profileRes.error) throw profileRes.error;
  if (focusRes.error) throw focusRes.error;
  if (tasksRes.error) throw tasksRes.error;
  if (userExamsRes.error) throw userExamsRes.error;
  if (studyDatesRes.error) throw studyDatesRes.error;
  if (timeBucketsRes.error) throw timeBucketsRes.error;

  const examIds = [...new Set((userExamsRes.data ?? []).map((r) => r.exam_id).filter(Boolean))] as string[];

  let syllabusPercent = 0;
  if (examIds.length) {
    const { data: subjects, error: sErr } = await supabase.from('subjects').select('id').in('exam_id', examIds);
    if (sErr) throw sErr;
    const subjectIds = (subjects ?? []).map((s) => s.id).filter(Boolean);
    if (subjectIds.length) {
      const [{ count: chTotal, error: cErr }, { count: done, error: dErr }] = await Promise.all([
        supabase.from('chapters').select('id', { count: 'exact', head: true }).in('subject_id', subjectIds),
        supabase
          .from('syllabus_progress')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', userId)
          .eq('status', 'completed')
          .in('exam_id', examIds),
      ]);
      if (cErr) throw cErr;
      if (dErr) throw dErr;
      const t = chTotal ?? 0;
      const dc = done ?? 0;
      syllabusPercent = t > 0 ? Math.min(100, Math.floor((dc / t) * 100)) : 0;
    }
  }

  const dates = (studyDatesRes.data ?? []).map((r) => r.date).filter(Boolean) as string[];
  const buckets = (timeBucketsRes.data ?? { early_bird: 0, night_owl: 0 }) as {
    early_bird: number;
    night_owl: number;
  };

  return {
    streakDays: profileRes.data?.streak_count ?? 0,
    focusSessionsCompleted: focusRes.count ?? 0,
    tasksCompleted: tasksRes.count ?? 0,
    syllabusPercent,
    earlyBirdLogs: buckets.early_bird ?? 0,
    nightOwlLogs: buckets.night_owl ?? 0,
    shareCount: profileRes.data?.share_count ?? 0,
    consecutiveStudyDays: longestConsecutiveStudyDays(dates),
  };
}

function metricMeetsRequirement(
  type: string | null,
  need: number | null,
  m: AchievementMetrics,
): { met: boolean; current: number; target: number } {
  const target = need ?? 0;
  if (!type || target <= 0) return { met: false, current: 0, target };

  switch (type) {
    case 'streak_days':
      return { met: m.streakDays >= target, current: m.streakDays, target };
    case 'focus_sessions_count':
      return { met: m.focusSessionsCompleted >= target, current: m.focusSessionsCompleted, target };
    case 'task_count':
    case 'tasks_completed':
      return { met: m.tasksCompleted >= target, current: m.tasksCompleted, target };
    case 'syllabus_percent_complete':
      return { met: m.syllabusPercent >= target, current: m.syllabusPercent, target };
    case 'early_bird_logs':
      return { met: m.earlyBirdLogs >= target, current: m.earlyBirdLogs, target };
    case 'night_owl_logs':
      return { met: m.nightOwlLogs >= target, current: m.nightOwlLogs, target };
    case 'share_count':
      return { met: m.shareCount >= target, current: m.shareCount, target };
    case 'consecutive_calendar_days':
      return { met: m.consecutiveStudyDays >= target, current: m.consecutiveStudyDays, target };
    default:
      return { met: false, current: 0, target };
  }
}

export function celebrateAchievements(achievements: Achievement[]) {
  if (!achievements.length) return;
  useAchievementCelebrationStore.getState().enqueue(
    achievements.map((a) => ({
      title: a.name,
      description: a.description,
      icon: a.icon,
    })),
  );
}

export async function evaluateAchievements(): Promise<Achievement[]> {
  const uid = (await supabase.auth.getUser()).data.user?.id;
  if (!uid) return [];

  const [{ data: achievements, error: aErr }, { data: earnedRows, error: eErr }, metrics] = await Promise.all([
    supabase.from('achievements').select('*').order('sort_order', { ascending: true }),
    supabase.from('user_achievements').select('achievement_id, earned_at').eq('user_id', uid),
    fetchAchievementMetrics(uid),
  ]);

  if (aErr) throw aErr;
  if (eErr) throw eErr;

  const earnedMap = new Map<string, string | null>();
  for (const r of earnedRows ?? []) {
    if (r.achievement_id) earnedMap.set(r.achievement_id, r.earned_at ?? null);
  }

  const newly: Achievement[] = [];
  for (const a of achievements ?? []) {
    if (!a.id || earnedMap.has(a.id)) continue;
    const { met } = metricMeetsRequirement(a.requirement_type ?? null, a.requirement_value ?? null, metrics);
    if (!met) continue;
    const { error: insErr } = await supabase.from('user_achievements').insert({
      user_id: uid,
      achievement_id: a.id,
    });
    if (!insErr) {
      newly.push(a as Achievement);
      earnedMap.set(a.id, new Date().toISOString());
    }
  }

  return newly;
}

export async function evaluateAchievementsAndCelebrate(): Promise<void> {
  try {
    const n = await evaluateAchievements();
    celebrateAchievements(n);
  } catch {
    /* non-blocking */
  }
}

export function achievementProgressLabel(
  a: Achievement,
  m: AchievementMetrics,
): { current: number; target: number; unit: string } | null {
  const t = a.requirement_type ?? null;
  const need = a.requirement_value ?? null;
  if (!t || need == null || need <= 0) return null;
  const r = metricMeetsRequirement(t, need, m);
  if (t === 'syllabus_percent_complete') return { current: r.current, target: r.target, unit: '%' };
  return { current: r.current, target: r.target, unit: '' };
}
