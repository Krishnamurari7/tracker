import {
  addDays,
  endOfMonth,
  format,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns';

import { supabase } from '@/lib/supabase';
import type { LeaderboardEntry } from '@/types/database.types';

export type LeaderboardPeriod = 'week' | 'month' | 'all';

export type LeaderboardRow = {
  userId: string;
  rank: number;
  score: number;
  studyMinutes: number;
  tasksCompleted: number;
  focusSessions: number;
  streakDays: number;
  name: string;
  avatarUrl: string | null;
};

export function computeLeaderboardScore(parts: {
  studyMinutes: number;
  tasksCompleted: number;
  streakDays: number;
  focusSessions: number;
}): number {
  return (
    parts.studyMinutes +
    parts.tasksCompleted * 10 +
    parts.streakDays * 5 +
    parts.focusSessions * 15
  );
}

function currentWeekStartStr(anchor: Date): string {
  return format(startOfWeek(anchor, { weekStartsOn: 1 }), 'yyyy-MM-dd');
}

type LeaderboardScope = { forAllExams: true } | { forAllExams: false; examId: string };

async function fetchLeaderboardEntryRow(
  userId: string,
  weekStart: string,
  scope: LeaderboardScope,
): Promise<LeaderboardEntry | null> {
  let q = supabase
    .from('leaderboard_entries')
    .select('*')
    .eq('user_id', userId)
    .eq('week_start', weekStart);
  if (scope.forAllExams) {
    q = q.eq('for_all_exams', true);
  } else {
    q = q.eq('for_all_exams', false).eq('exam_id', scope.examId);
  }
  const { data, error } = await q.maybeSingle();
  if (error) throw error;
  return data;
}

type Delta = { studyMinutes?: number; tasks?: number; focusSessions?: number };

export async function applyLeaderboardDelta(
  userId: string,
  anchorDate: Date,
  delta: Delta,
  examId: string | null,
): Promise<{ success: true } | { success: false; error: string }> {
  const weekStart = currentWeekStartStr(anchorDate);
  try {
    const { data: profile, error: pErr } = await supabase
      .from('profiles')
      .select('streak_count')
      .eq('id', userId)
      .maybeSingle();
    if (pErr) throw pErr;
    const streakDays = profile?.streak_count ?? 0;

    const scopes: LeaderboardScope[] = [{ forAllExams: true }];
    if (examId) {
      scopes.push({ forAllExams: false, examId });
    }

    for (const scope of scopes) {
      const existing = await fetchLeaderboardEntryRow(userId, weekStart, scope);
      const studyMinutes = (existing?.study_minutes ?? 0) + (delta.studyMinutes ?? 0);
      const tasksCompleted = (existing?.tasks_completed ?? 0) + (delta.tasks ?? 0);
      const focusSessions = (existing?.focus_sessions ?? 0) + (delta.focusSessions ?? 0);
      const score = computeLeaderboardScore({
        studyMinutes,
        tasksCompleted,
        streakDays,
        focusSessions,
      });

      const payload = {
        user_id: userId,
        week_start: weekStart,
        for_all_exams: scope.forAllExams,
        exam_id: scope.forAllExams ? null : scope.examId,
        study_minutes: studyMinutes,
        tasks_completed: tasksCompleted,
        streak_days: streakDays,
        focus_sessions: focusSessions,
        score,
      };

      if (existing?.id) {
        const { error: uErr } = await supabase.from('leaderboard_entries').update(payload).eq('id', existing.id);
        if (uErr) throw uErr;
      } else {
        const { error: iErr } = await supabase.from('leaderboard_entries').insert(payload);
        if (iErr) throw iErr;
      }
    }
    return { success: true };
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Leaderboard update failed';
    return { success: false, error: message };
  }
}

function rowMatchesPeriod(row: LeaderboardEntry, period: LeaderboardPeriod, anchor: Date): boolean {
  const ws = row.week_start;
  if (period === 'week') {
    return ws === currentWeekStartStr(anchor);
  }
  if (period === 'month') {
    const wStart = parseISO(ws);
    const wEnd = addDays(wStart, 6);
    return wStart <= endOfMonth(anchor) && wEnd >= startOfMonth(anchor);
  }
  return true;
}

function rowMatchesExamFilter(row: LeaderboardEntry, examId: string | null): boolean {
  if (!examId) {
    return row.for_all_exams === true;
  }
  return row.for_all_exams === false && row.exam_id === examId;
}

type Agg = {
  score: number;
  studyMinutes: number;
  tasksCompleted: number;
  focusSessions: number;
  streakDays: number;
};

function aggregateEntries(
  entries: LeaderboardEntry[],
  period: LeaderboardPeriod,
  examId: string | null,
  anchor: Date,
): Map<string, Agg> {
  const map = new Map<string, Agg>();
  for (const row of entries) {
    if (!row.user_id) continue;
    if (!rowMatchesExamFilter(row, examId)) continue;
    if (!rowMatchesPeriod(row, period, anchor)) continue;
    const cur = map.get(row.user_id) ?? {
      score: 0,
      studyMinutes: 0,
      tasksCompleted: 0,
      focusSessions: 0,
      streakDays: 0,
    };
    cur.score += row.score ?? 0;
    cur.studyMinutes += row.study_minutes ?? 0;
    cur.tasksCompleted += row.tasks_completed ?? 0;
    cur.focusSessions += row.focus_sessions ?? 0;
    cur.streakDays = Math.max(cur.streakDays, row.streak_days ?? 0);
    map.set(row.user_id, cur);
  }
  return map;
}

export async function fetchLeaderboard(
  period: LeaderboardPeriod,
  examId: string | null,
): Promise<{ success: true; rows: LeaderboardRow[] } | { success: false; error: string }> {
  const anchor = new Date();
  try {
    let entryQuery = supabase.from('leaderboard_entries').select('*');
    if (period === 'week') {
      entryQuery = entryQuery.eq('week_start', currentWeekStartStr(anchor));
    } else if (period === 'month') {
      const from = format(addDays(startOfMonth(anchor), -7), 'yyyy-MM-dd');
      const to = format(endOfMonth(anchor), 'yyyy-MM-dd');
      entryQuery = entryQuery.gte('week_start', from).lte('week_start', to);
    }

    const { data: entries, error: eErr } = await entryQuery;
    if (eErr) throw eErr;

    let map = aggregateEntries((entries ?? []) as LeaderboardEntry[], period, examId, anchor);

    if (examId) {
      const { data: trackers, error: tErr } = await supabase
        .from('user_exams')
        .select('user_id')
        .eq('exam_id', examId);
      if (tErr) throw tErr;
      for (const t of trackers ?? []) {
        const uid = t.user_id;
        if (!uid) continue;
        if (!map.has(uid)) {
          map.set(uid, {
            score: 0,
            studyMinutes: 0,
            tasksCompleted: 0,
            focusSessions: 0,
            streakDays: 0,
          });
        }
      }
    }

    const sorted = [...map.entries()].sort((a, b) => {
      const ds = (b[1].score ?? 0) - (a[1].score ?? 0);
      if (ds !== 0) return ds;
      return (b[1].studyMinutes ?? 0) - (a[1].studyMinutes ?? 0);
    });

    const userIds = sorted.map(([uid]) => uid);
    if (!userIds.length) {
      return { success: true, rows: [] };
    }

    const { data: profiles, error: pErr } = await supabase.rpc('leaderboard_public_profiles', {
      p_user_ids: userIds,
    });
    if (pErr) throw pErr;

    const profMap = new Map<string, { name: string; avatar_url: string | null }>();
    for (const p of (profiles ?? []) as { id: string; name: string; avatar_url: string | null }[]) {
      profMap.set(p.id, { name: p.name, avatar_url: p.avatar_url });
    }

    const rows: LeaderboardRow[] = sorted.map(([userId, agg], index) => {
      const prof = profMap.get(userId);
      return {
        userId,
        rank: index + 1,
        score: agg.score,
        studyMinutes: agg.studyMinutes,
        tasksCompleted: agg.tasksCompleted,
        focusSessions: agg.focusSessions,
        streakDays: agg.streakDays,
        name: prof?.name ?? 'Learner',
        avatarUrl: prof?.avatar_url ?? null,
      };
    });

    return { success: true, rows };
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Could not load leaderboard';
    return { success: false, error: message };
  }
}

export function findUserRank(rows: LeaderboardRow[], userId: string | null | undefined): LeaderboardRow | null {
  if (!userId) return null;
  return rows.find((r) => r.userId === userId) ?? null;
}
