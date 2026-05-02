import { addDays, format, parseISO, startOfDay, subDays } from 'date-fns';

import { supabase } from '@/lib/supabase';
import {
  REVISION_DAY_OFFSETS,
  getRevisionTypeLabel,
} from '@/services/revisionScheduleConstants';
import {
  cancelRevisionReminder,
  scheduleRevisionRemindersForRows,
} from '@/services/revisionScheduleNotifications';
import type { RevisionSchedule } from '@/types/database.types';

export { getRevisionTypeLabel, REVISION_DAY_OFFSETS };

export function formatScheduleDate(d: Date): string {
  return format(startOfDay(d), 'yyyy-MM-dd');
}

export function isRevisionOverdue(row: RevisionSchedule, today: Date): boolean {
  const todayStr = formatScheduleDate(today);
  return !row.completed && row.scheduled_date < todayStr;
}

/** Today's panel: all items due today, plus incomplete overdue. */
export function filterTodaysRevisionPanel(rows: RevisionSchedule[], today: Date): RevisionSchedule[] {
  const todayStr = formatScheduleDate(today);
  return rows.filter((r) => {
    if (!r.completed && r.scheduled_date <= todayStr) return true;
    if (r.completed && r.scheduled_date === todayStr) return true;
    return false;
  });
}

export function sortTodaysPanel(a: RevisionSchedule, b: RevisionSchedule, today: Date): number {
  const todayStr = formatScheduleDate(today);
  const aOver = !a.completed && a.scheduled_date < todayStr;
  const bOver = !b.completed && b.scheduled_date < todayStr;
  if (aOver !== bOver) return aOver ? -1 : 1;
  if (a.scheduled_date !== b.scheduled_date) return a.scheduled_date.localeCompare(b.scheduled_date);
  if (a.completed !== b.completed) return a.completed ? 1 : -1;
  return (a.chapter_name ?? '').localeCompare(b.chapter_name ?? '');
}

export function computeRevisionStats(rows: RevisionSchedule[], today: Date) {
  const todayStr = formatScheduleDate(today);
  const completedTotal = rows.filter((r) => r.completed).length;
  const overdueCount = rows.filter((r) => !r.completed && r.scheduled_date < todayStr).length;
  const streak = computeRevisionStreak(rows, today);
  return { completedTotal, overdueCount, streak };
}

function computeRevisionStreak(rows: RevisionSchedule[], today: Date): number {
  const todayStart = startOfDay(today);
  let streak = 0;
  for (let i = 0; i < 400; i++) {
    const d = subDays(todayStart, i);
    const key = format(d, 'yyyy-MM-dd');
    const due = rows.filter((r) => r.scheduled_date === key);
    if (due.length === 0) continue;
    const allDone = due.every((r) => r.completed);
    if (allDone) streak += 1;
    else break;
  }
  return streak;
}

export async function fetchRevisionScheduleForUser(userId: string): Promise<RevisionSchedule[]> {
  const { data, error } = await supabase
    .from('revision_schedule')
    .select('*')
    .eq('user_id', userId)
    .order('scheduled_date', { ascending: true })
    .order('revision_number', { ascending: true });
  if (error) throw error;
  return (data ?? []) as RevisionSchedule[];
}

export async function setRevisionCompleted(args: {
  userId: string;
  row: RevisionSchedule;
  completed: boolean;
}): Promise<void> {
  const { userId, row, completed } = args;
  const { error } = await supabase
    .from('revision_schedule')
    .update({
      completed,
      completed_at: completed ? new Date().toISOString() : null,
    })
    .eq('id', row.id)
    .eq('user_id', userId);
  if (error) throw error;
  if (completed) await cancelRevisionReminder(row.id);
  else {
    await scheduleRevisionRemindersForRows([
      {
        id: row.id,
        scheduled_date: row.scheduled_date,
        chapter_name: row.chapter_name,
        subject: row.subject,
        revision_number: row.revision_number,
      },
    ]);
  }
}

export async function postponeRevisionToTomorrow(args: {
  userId: string;
  row: RevisionSchedule;
}): Promise<void> {
  const { userId, row } = args;
  const tomorrow = formatScheduleDate(addDays(startOfDay(new Date()), 1));
  const { error } = await supabase
    .from('revision_schedule')
    .update({ scheduled_date: tomorrow })
    .eq('id', row.id)
    .eq('user_id', userId);
  if (error) throw error;
  await cancelRevisionReminder(row.id);
  if (!row.completed) {
    await scheduleRevisionRemindersForRows([
      {
        id: row.id,
        scheduled_date: tomorrow,
        chapter_name: row.chapter_name,
        subject: row.subject,
        revision_number: row.revision_number,
      },
    ]);
  }
}

export type UpcomingDayGroup = { date: string; count: number };

export function groupUpcomingByDay(
  rows: RevisionSchedule[],
  today: Date,
  numDays: number,
): UpcomingDayGroup[] {
  const todayStart = startOfDay(today);
  const out: UpcomingDayGroup[] = [];
  for (let i = 1; i <= numDays; i++) {
    const d = addDays(todayStart, i);
    const key = format(d, 'yyyy-MM-dd');
    const count = rows.filter((r) => !r.completed && r.scheduled_date === key).length;
    out.push({ date: key, count });
  }
  return out;
}

export function revisionsOnDate(rows: RevisionSchedule[], isoDate: string): RevisionSchedule[] {
  return rows.filter((r) => r.scheduled_date === isoDate);
}

export function revisionSubtitle(revisionNumber: number): string {
  const day = REVISION_DAY_OFFSETS[revisionNumber];
  const label = getRevisionTypeLabel(revisionNumber);
  if (day == null) return `Revision ${revisionNumber} · ${label}`;
  return `Rev ${revisionNumber} (Day ${day}): ${label}`;
}

export function formatFriendlyDate(iso: string): string {
  try {
    return format(parseISO(`${iso}T12:00:00`), 'EEE, MMM d');
  } catch {
    return iso;
  }
}
