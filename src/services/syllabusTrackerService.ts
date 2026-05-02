import { addDays, format, startOfDay } from 'date-fns';

import { mergeSyllabusWithPreset } from '@/data/taskSyllabusCatalog';
import { supabase } from '@/lib/supabase';
import {
  cancelRevisionRemindersForIds,
  scheduleRevisionRemindersForRows,
} from '@/services/revisionScheduleNotifications';
import type { Chapter, Subject, SyllabusProgress, TablesInsert } from '@/types/database.types';

export const SYLLABUS_STATUSES = ['not_started', 'in_progress', 'completed', 'needs_revision'] as const;
export type SyllabusStatus = (typeof SYLLABUS_STATUSES)[number];

export const REVISION_OFFSET_DAYS = [1, 3, 7, 15, 30] as const;

/** Chapters at or above this weightage count as "high weightage" for premium filters. */
export const HIGH_WEIGHTAGE_MIN = 5;

export function nextStatus(current: SyllabusStatus): SyllabusStatus {
  const i = SYLLABUS_STATUSES.indexOf(current);
  return SYLLABUS_STATUSES[(i + 1) % SYLLABUS_STATUSES.length];
}

export function statusFromRow(status: string | null | undefined): SyllabusStatus {
  if (status && (SYLLABUS_STATUSES as readonly string[]).includes(status)) {
    return status as SyllabusStatus;
  }
  return 'not_started';
}

export async function fetchSyllabusForExam(examId: string) {
  const { data: subjects, error: sErr } = await supabase
    .from('subjects')
    .select('*')
    .eq('exam_id', examId)
    .order('sort_order', { ascending: true });
  if (sErr) throw sErr;
  const dbSubjects = (subjects ?? []) as Subject[];
  const subjectIds = dbSubjects.map((s) => s.id);

  let dbChapters: Chapter[] = [];
  if (subjectIds.length > 0) {
    const { data: chapters, error: cErr } = await supabase
      .from('chapters')
      .select('*')
      .in('subject_id', subjectIds)
      .order('sort_order', { ascending: true });
    if (cErr) throw cErr;
    dbChapters = (chapters ?? []) as Chapter[];
  }

  return mergeSyllabusWithPreset(examId, dbSubjects, dbChapters);
}

export async function fetchProgressForExam(examId: string, userId: string) {
  const { data, error } = await supabase
    .from('syllabus_progress')
    .select('*')
    .eq('exam_id', examId)
    .eq('user_id', userId);
  if (error) throw error;
  return (data ?? []) as SyllabusProgress[];
}

export async function clearChapterRevisionSchedule(userId: string, chapterId: string) {
  const { data: existing, error: selErr } = await supabase
    .from('revision_schedule')
    .select('id')
    .eq('user_id', userId)
    .eq('chapter_id', chapterId);
  if (selErr) throw selErr;
  await cancelRevisionRemindersForIds((existing ?? []).map((r) => r.id));
  const { error } = await supabase
    .from('revision_schedule')
    .delete()
    .eq('user_id', userId)
    .eq('chapter_id', chapterId);
  if (error) throw error;
}

export async function insertRevisionSchedule(args: {
  userId: string;
  examId: string;
  chapterId: string;
  subjectName: string;
  chapterName: string;
  completedAtIso: string;
}) {
  const { userId, examId, chapterId, subjectName, chapterName, completedAtIso } = args;
  const base = startOfDay(new Date(completedAtIso));
  const rows = REVISION_OFFSET_DAYS.map((offset, idx) => ({
    user_id: userId,
    chapter_id: chapterId,
    exam_id: examId,
    subject: subjectName,
    chapter_name: chapterName,
    scheduled_date: format(addDays(base, offset), 'yyyy-MM-dd'),
    revision_number: idx + 1,
    completed: false,
  }));
  const { data: inserted, error } = await supabase
    .from('revision_schedule')
    .insert(rows)
    .select('id,scheduled_date,chapter_name,subject,revision_number');
  if (error) throw error;
  await scheduleRevisionRemindersForRows(inserted ?? []);
}

export async function syncRevisionOnStatusChange(args: {
  userId: string;
  examId: string;
  chapterId: string;
  subjectName: string;
  chapterName: string;
  nextStatus: SyllabusStatus;
  completedAtIso: string | null;
  isPremium: boolean;
}) {
  const {
    userId,
    examId,
    chapterId,
    subjectName,
    chapterName,
    nextStatus,
    completedAtIso,
    isPremium,
  } = args;

  await clearChapterRevisionSchedule(userId, chapterId);

  if (nextStatus === 'completed' && isPremium && completedAtIso) {
    await insertRevisionSchedule({
      userId,
      examId,
      chapterId,
      subjectName,
      chapterName,
      completedAtIso,
    });
  }
}

export async function upsertSyllabusProgress(row: TablesInsert<'syllabus_progress'>) {
  return supabase.from('syllabus_progress').upsert(row, { onConflict: 'user_id,chapter_id' });
}
