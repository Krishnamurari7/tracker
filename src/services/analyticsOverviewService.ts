import {
  addDays,
  differenceInCalendarDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isValid,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
} from 'date-fns';

import { supabase } from '@/lib/supabase';
import { taskSubjectColor } from '@/components/tasks/taskSubjectColor';

export type AnalyticsTimeRange = 'today' | 'week' | 'month' | 'all';

export type DailyBucket = { dateKey: string; label: string; hours: number };

export type SubjectSlice = {
  subject: string;
  minutes: number;
  hours: number;
  color: string;
};

export type AnalyticsOverviewData = {
  totalMinutes: number;
  prevPeriodMinutes: number;
  dailyAvgHours: number;
  chartBuckets: DailyBucket[];
  /** For line chart: includes a flat target dataset */
  dailyTargetHours: number;
  subjectSlices: SubjectSlice[];
  totalFocusSessions: number;
  avgFocusScore: number | null;
  bestDayLabel: string;
  bestDayHours: number;
  weekOverWeekPct: number | null;
  sparklineHours: number[];
};

const MAX_ROWS = 8000;

function ymd(d: Date): string {
  return format(d, 'yyyy-MM-dd');
}

function sessionLocalDateKey(iso: string): string {
  const d = parseISO(iso);
  return isValid(d) ? ymd(d) : ymd(new Date(iso));
}

export function getSelectedInterval(
  range: AnalyticsTimeRange,
  now: Date = new Date(),
  allTimeStart?: Date | null,
): { start: Date; end: Date; chartStart: Date; chartEnd: Date } {
  const end = startOfDay(now);

  if (range === 'today') {
    return { start: end, end, chartStart: end, chartEnd: end };
  }

  if (range === 'week') {
    const start = startOfWeek(end, { weekStartsOn: 1 });
    const wEnd = endOfWeek(end, { weekStartsOn: 1 });
    return { start, end: wEnd, chartStart: start, chartEnd: wEnd };
  }

  if (range === 'month') {
    const start = startOfMonth(end);
    const mEnd = endOfMonth(end);
    return { start, end: mEnd, chartStart: start, chartEnd: mEnd };
  }

  const chartStart = allTimeStart ? startOfDay(allTimeStart) : startOfDay(subDays(end, 364));
  return { start: chartStart, end, chartStart, chartEnd: end };
}

async function fetchEarliestActivityDate(userId: string): Promise<Date | null> {
  const [lr, fr] = await Promise.all([
    supabase.from('study_logs').select('date').eq('user_id', userId).order('date', { ascending: true }).limit(1).maybeSingle(),
    supabase
      .from('focus_sessions')
      .select('start_time')
      .eq('user_id', userId)
      .order('start_time', { ascending: true })
      .limit(1)
      .maybeSingle(),
  ]);
  const candidates: Date[] = [];
  if (lr.data?.date) {
    const p = parseISO(lr.data.date);
    if (isValid(p)) candidates.push(startOfDay(p));
  }
  if (fr.data?.start_time) {
    const p = parseISO(fr.data.start_time);
    if (isValid(p)) candidates.push(startOfDay(p));
  }
  if (!candidates.length) return null;
  return candidates.reduce((a, b) => (a < b ? a : b));
}

function getPreviousPeriod(start: Date, end: Date): { prevStart: Date; prevEnd: Date } {
  const days = differenceInCalendarDays(end, start) + 1;
  const prevEnd = subDays(start, 1);
  const prevStart = subDays(prevEnd, days - 1);
  return { prevStart, prevEnd };
}

async function fetchSubjectColors(userId: string): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const { data: exams } = await supabase.from('user_exams').select('exam_id').eq('user_id', userId);
  const examIds = [...new Set((exams ?? []).map((r) => r.exam_id).filter(Boolean))] as string[];
  if (examIds.length === 0) return map;

  const { data: subjects } = await supabase
    .from('subjects')
    .select('name, color')
    .in('exam_id', examIds);
  for (const s of subjects ?? []) {
    if (s.name) map.set(s.name, s.color || taskSubjectColor(s.name));
  }
  return map;
}

function colorForSubject(name: string, colorMap: Map<string, string>): string {
  return colorMap.get(name) ?? taskSubjectColor(name);
}

type LogRow = { date: string; subject: string; duration_minutes: number };
type FocusRow = {
  start_time: string;
  actual_minutes: number | null;
  focus_score: number | null;
  subject: string | null;
};

async function fetchStudyLogs(userId: string, from: string, to: string): Promise<LogRow[]> {
  const { data, error } = await supabase
    .from('study_logs')
    .select('date, subject, duration_minutes')
    .eq('user_id', userId)
    .gte('date', from)
    .lte('date', to)
    .limit(MAX_ROWS);
  if (error) throw error;
  return (data ?? []) as LogRow[];
}

async function fetchFocusSessions(userId: string, fromIso: string, toIso: string): Promise<FocusRow[]> {
  const { data, error } = await supabase
    .from('focus_sessions')
    .select('start_time, actual_minutes, focus_score, subject')
    .eq('user_id', userId)
    .eq('completed', true)
    .gte('start_time', fromIso)
    .lte('start_time', toIso)
    .limit(MAX_ROWS);
  if (error) throw error;
  return (data ?? []) as FocusRow[];
}

function addMinutes(map: Map<string, number>, key: string, minutes: number) {
  map.set(key, (map.get(key) ?? 0) + minutes);
}

function aggregateFromRows(
  logs: LogRow[],
  focus: FocusRow[],
  fromStr: string,
  toStr: string,
): {
  totalMinutes: number;
  byDay: Map<string, number>;
  bySubject: Map<string, number>;
  totalFocusSessions: number;
  focusScores: number[];
} {
  const byDay = new Map<string, number>();
  const bySubject = new Map<string, number>();
  const focusScores: number[] = [];
  let totalMinutes = 0;

  for (const row of logs) {
    if (row.date < fromStr || row.date > toStr) continue;
    const m = row.duration_minutes ?? 0;
    totalMinutes += m;
    addMinutes(byDay, row.date, m);
    addMinutes(bySubject, row.subject || 'General', m);
  }

  let totalFocusSessions = 0;
  for (const row of focus) {
    const dk = sessionLocalDateKey(row.start_time);
    if (dk < fromStr || dk > toStr) continue;
    // Time-by-day/subject comes from study_logs. Focus sessions are aggregated separately
    // for quick stats (session count + focus score) to avoid double-counting minutes.
    totalFocusSessions += 1;
    if (row.focus_score != null && !Number.isNaN(row.focus_score)) {
      focusScores.push(row.focus_score);
    }
  }

  return { totalMinutes, byDay, bySubject, totalFocusSessions, focusScores };
}

function buildChartBuckets(
  range: AnalyticsTimeRange,
  chartStart: Date,
  chartEnd: Date,
  byDay: Map<string, number>,
): DailyBucket[] {
  const days = eachDayOfInterval({ start: chartStart, end: chartEnd });
  const span = days.length;

  if (range === 'all' && span > 90) {
    const weeks: DailyBucket[] = [];
    let wStart = chartStart;
    while (wStart <= chartEnd) {
      const wEnd = endOfWeek(wStart, { weekStartsOn: 1 });
      const sliceEnd = wEnd > chartEnd ? chartEnd : wEnd;
      const inWeek = eachDayOfInterval({ start: wStart, end: sliceEnd });
      let mins = 0;
      for (const d of inWeek) {
        mins += byDay.get(ymd(d)) ?? 0;
      }
      weeks.push({
        dateKey: ymd(wStart),
        label: format(wStart, 'MMM d'),
        hours: mins / 60,
      });
      wStart = addDays(sliceEnd, 1);
    }
    return weeks;
  }

  return days.map((d) => {
    const key = ymd(d);
    const mins = byDay.get(key) ?? 0;
    let label: string;
    if (range === 'week' || range === 'today') {
      label = format(d, 'EEE');
    } else if (range === 'month') {
      label = format(d, 'd');
    } else {
      label = format(d, 'MMM d');
    }
    return { dateKey: key, label, hours: mins / 60 };
  });
}

function subjectSlicesFromMap(bySubject: Map<string, number>, colorMap: Map<string, string>): SubjectSlice[] {
  const arr: SubjectSlice[] = [];
  for (const [subject, minutes] of bySubject) {
    if (minutes <= 0) continue;
    arr.push({
      subject,
      minutes,
      hours: minutes / 60,
      color: colorForSubject(subject, colorMap),
    });
  }
  return arr.sort((a, b) => b.minutes - a.minutes);
}

function bestDayFromBuckets(buckets: DailyBucket[]): { label: string; hours: number } {
  if (!buckets.length) return { label: '—', hours: 0 };
  let max = buckets[0];
  for (const b of buckets) {
    if (b.hours > max.hours) max = b;
  }
  if (max.hours <= 0) return { label: '—', hours: 0 };
  const d = parseISO(max.dateKey);
  const label = isValid(d) ? format(d, 'EEEE') : max.label;
  return { label, hours: max.hours };
}

/** This calendar week vs previous calendar week (Mon–Sun), local. */
export async function computeWeekOverWeekPct(userId: string, now: Date = new Date()): Promise<number | null> {
  const end = startOfDay(now);
  const thisStart = startOfWeek(end, { weekStartsOn: 1 });
  const thisEnd = endOfWeek(end, { weekStartsOn: 1 });
  const prevEnd = subDays(thisStart, 1);
  const prevStart = startOfWeek(prevEnd, { weekStartsOn: 1 });

  const logs = await fetchStudyLogs(userId, ymd(prevStart), ymd(thisEnd));
  const focus = await fetchFocusSessions(
    userId,
    prevStart.toISOString(),
    `${ymd(thisEnd)}T23:59:59.999Z`,
  );

  const cur = aggregateFromRows(logs, focus, ymd(thisStart), ymd(thisEnd)).totalMinutes;
  const prev = aggregateFromRows(logs, focus, ymd(prevStart), ymd(prevEnd)).totalMinutes;

  if (prev === 0 && cur === 0) return null;
  if (prev === 0) return 100;
  return Math.round(((cur - prev) / prev) * 100);
}

function sparklineLast7Days(userId: string): Promise<number[]> {
  const end = startOfDay(new Date());
  const start = subDays(end, 6);
  return (async () => {
    const fromStr = ymd(start);
    const toStr = ymd(end);
    const logs = await fetchStudyLogs(userId, fromStr, toStr);
    const focus = await fetchFocusSessions(userId, start.toISOString(), `${toStr}T23:59:59.999Z`);
    const keys = eachDayOfInterval({ start, end }).map(ymd);
    const { byDay } = aggregateFromRows(logs, focus, fromStr, toStr);
    return keys.map((k) => (byDay.get(k) ?? 0) / 60);
  })();
}

export async function fetchAnalyticsOverview(
  userId: string,
  range: AnalyticsTimeRange,
  dailyGoalHours: number,
  now: Date = new Date(),
): Promise<AnalyticsOverviewData> {
  const colorMap = await fetchSubjectColors(userId);
  const earliest = range === 'all' ? await fetchEarliestActivityDate(userId) : null;
  const { start, end, chartStart, chartEnd } = getSelectedInterval(range, now, earliest);

  const fromStr = ymd(start);
  const toStr = ymd(end);
  const logs = await fetchStudyLogs(userId, fromStr, toStr);
  const focus = await fetchFocusSessions(
    userId,
    startOfDay(chartStart).toISOString(),
    `${ymd(chartEnd)}T23:59:59.999Z`,
  );

  const { prevStart, prevEnd } = getPreviousPeriod(start, end);
  const prevFromStr = ymd(prevStart);
  const prevToStr = ymd(prevEnd);
  const prevLogs = await fetchStudyLogs(userId, prevFromStr, prevToStr);
  const prevFocus = await fetchFocusSessions(
    userId,
    startOfDay(prevStart).toISOString(),
    `${prevToStr}T23:59:59.999Z`,
  );

  const mainAgg = aggregateFromRows(logs, focus, fromStr, toStr);
  const prevAgg = aggregateFromRows(prevLogs, prevFocus, prevFromStr, prevToStr);

  const chartBuckets = buildChartBuckets(range, chartStart, chartEnd, mainAgg.byDay);
  const subjectSlices = subjectSlicesFromMap(mainAgg.bySubject, colorMap);
  const numDays = Math.max(1, differenceInCalendarDays(end, start) + 1);
  const dailyAvgHours = mainAgg.totalMinutes / 60 / numDays;

  const { label: bestDayLabel, hours: bestDayHours } = bestDayFromBuckets(chartBuckets);

  const avgFocusScore =
    mainAgg.focusScores.length > 0
      ? mainAgg.focusScores.reduce((a, b) => a + b, 0) / mainAgg.focusScores.length
      : null;

  const [weekOverWeekPct, sparklineHours] = await Promise.all([
    computeWeekOverWeekPct(userId, now),
    sparklineLast7Days(userId),
  ]);

  return {
    totalMinutes: mainAgg.totalMinutes,
    prevPeriodMinutes: prevAgg.totalMinutes,
    dailyAvgHours,
    chartBuckets,
    dailyTargetHours: dailyGoalHours,
    subjectSlices,
    totalFocusSessions: mainAgg.totalFocusSessions,
    avgFocusScore,
    bestDayLabel,
    bestDayHours,
    weekOverWeekPct,
    sparklineHours,
  };
}
