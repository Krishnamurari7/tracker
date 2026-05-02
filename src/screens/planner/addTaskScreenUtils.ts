import { addDays, format, getISODay } from 'date-fns';

import type { Chapter, Subject } from '@/types/database.types';

export const FREE_TASKS_PER_DAY = 7;
export const TITLE_MAX = 100;
export const TIMELINE_START_MIN = 6 * 60;

export const OTHER_SUBJECT_ID = '__other__';
export const OTHER_CHAPTER_ID = '__other_chapter__';

export type Priority = 'high' | 'medium' | 'low';
export type RecurrenceKind = 'daily' | 'weekdays' | 'weekly' | 'custom';

export const DURATION_PRESETS: { label: string; minutes: number | null }[] = [
  { label: '15m', minutes: 15 },
  { label: '30m', minutes: 30 },
  { label: '45m', minutes: 45 },
  { label: '1h', minutes: 60 },
  { label: '1.5h', minutes: 90 },
  { label: '2h', minutes: 120 },
  { label: '2.5h', minutes: 150 },
  { label: '3h', minutes: 180 },
  { label: 'Custom', minutes: null },
];

export const WEEKDAY_SHORT = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;
/** ISO: Monday = 1 … Sunday = 7 */
export const ISO_DAYS = [1, 2, 3, 4, 5, 6, 7] as const;

export function toDateKey(d: Date): string {
  return format(d, 'yyyy-MM-dd');
}

export function minutesFromMidnight(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

export function dateFromMinutes(minutes: number, base: Date): Date {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, m, 0, 0);
}

export function roundToNearest5Minutes(totalMin: number): number {
  const rounded = Math.round(totalMin / 5) * 5;
  const dayMax = 24 * 60;
  return Math.max(TIMELINE_START_MIN, Math.min(rounded, dayMax - 5));
}

export function defaultStartMinutesForDate(dateKey: string): number {
  const todayKey = toDateKey(new Date());
  if (dateKey !== todayKey) {
    return TIMELINE_START_MIN;
  }
  const now = new Date();
  const m = minutesFromMidnight(now);
  return roundToNearest5Minutes(Math.max(m, TIMELINE_START_MIN));
}

export function normalizePriority(p: string | null | undefined): Priority {
  const v = (p ?? 'medium').toLowerCase();
  if (v === 'high' || v === 'low') return v;
  return 'medium';
}

export function encodeRecurrence(kind: RecurrenceKind, customIsoDays: number[]): string | null {
  if (kind === 'daily') return 'daily';
  if (kind === 'weekdays') return 'weekdays';
  if (kind === 'weekly') return 'weekly';
  if (kind === 'custom') {
    const sorted = [...new Set(customIsoDays)].filter((d) => d >= 1 && d <= 7).sort((a, b) => a - b);
    if (!sorted.length) return 'custom:1,2,3,4,5';
    return `custom:${sorted.join(',')}`;
  }
  return null;
}

export function decodeRecurrence(pattern: string | null | undefined): { kind: RecurrenceKind; days: number[] } {
  if (!pattern) return { kind: 'daily', days: [1, 2, 3, 4, 5, 6, 7] };
  if (pattern === 'daily') return { kind: 'daily', days: [] };
  if (pattern === 'weekdays') return { kind: 'weekdays', days: [1, 2, 3, 4, 5] };
  if (pattern === 'weekly') return { kind: 'weekly', days: [getISODay(new Date())] };
  if (pattern.startsWith('custom:')) {
    const rest = pattern.slice('custom:'.length);
    const days = rest
      .split(',')
      .map((s) => parseInt(s.trim(), 10))
      .filter((n) => !Number.isNaN(n) && n >= 1 && n <= 7);
    return { kind: 'custom', days: days.length ? days : [1, 2, 3, 4, 5] };
  }
  return { kind: 'daily', days: [] };
}

export function subjectDotColor(subject: Subject): string {
  return subject.color ?? '#6C63FF';
}

export type SheetKey = 'subject' | 'chapter' | 'topic' | 'exam' | null;
export type WeeklyPlanSlot = {
  id: string;
  isoDay: number;
  title: string;
  examId: string | null;
  subject: string;
  chapter: string | null;
  topic: string | null;
  startMinutes: number;
  durationMinutes: number;
  priority: Priority;
  notes: string | null;
};
export type WeeklyPlanPreviewSlot = {
  id: string;
  date: string;
  title: string;
  examId: string | null;
  subject: string;
  topic: string | null;
  startMinutes: number;
  durationMinutes: number;
};

export const WEEKDAY_LABELS: Record<number, string> = {
  1: 'Mon',
  2: 'Tue',
  3: 'Wed',
  4: 'Thu',
  5: 'Fri',
  6: 'Sat',
  7: 'Sun',
};

export function nextDateForIsoDay(isoDay: number): string {
  const today = new Date();
  const todayIso = getISODay(today);
  const offset = (isoDay - todayIso + 7) % 7;
  return toDateKey(addDays(today, offset));
}

export function formatMinutesAsTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return format(new Date(2000, 0, 1, h, m, 0, 0), 'h:mm a');
}

export function emptyWeeklyPreview(): Record<number, WeeklyPlanPreviewSlot[]> {
  return { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] };
}

export function chapterNameOrNull(chapter: Chapter | null | undefined): string | null {
  return chapter?.name?.trim() || null;
}
