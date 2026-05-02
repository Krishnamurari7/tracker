import {
  addDays,
  differenceInCalendarDays,
  eachDayOfInterval,
  endOfDay,
  format,
  isValid,
  parseISO,
  startOfDay,
  startOfMonth,
  subDays,
} from 'date-fns';

import { taskSubjectColor } from '@/components/tasks/taskSubjectColor';
import { supabase } from '@/lib/supabase';
import type { Chapter, Subject } from '@/types/database.types';

import { fetchProgressForExam, fetchSyllabusForExam, statusFromRow } from '@/services/syllabusTrackerService';

const MAX_ROWS = 8000;

function ymd(d: Date): string {
  return format(d, 'yyyy-MM-dd');
}

function sessionLocalHour(iso: string): number {
  const d = parseISO(iso);
  return isValid(d) ? d.getHours() : 12;
}

function sessionLocalDateKey(iso: string): string {
  const d = parseISO(iso);
  return isValid(d) ? ymd(d) : ymd(new Date(iso));
}

export type FocusAnalyticsData = {
  avgSessionMinutesByDay: { label: string; dateKey: string; minutes: number }[];
  focusScoreByDay: { label: string; dateKey: string; score: number | null }[];
  focusScoreByHour: { hour: number; label: string; avgScore: number }[];
  avgPausesPerSession: number;
  deepWorkRatio: number;
  deepWorkMinutes: number;
  totalFocusMinutes: number;
  sessionCount: number;
};

type FocusSessionRow = {
  start_time: string;
  actual_minutes: number | null;
  pause_count: number | null;
  focus_score: number | null;
};

export async function fetchFocusAnalytics(userId: string, lookbackDays = 28): Promise<FocusAnalyticsData> {
  const end = new Date();
  const start = startOfDay(subDays(end, lookbackDays));
  const fromIso = start.toISOString();

  const { data, error } = await supabase
    .from('focus_sessions')
    .select('start_time, actual_minutes, pause_count, focus_score')
    .eq('user_id', userId)
    .eq('completed', true)
    .gte('start_time', fromIso)
    .limit(MAX_ROWS);
  if (error) throw error;

  const rows = (data ?? []) as FocusSessionRow[];
  const byDayDur: Map<string, number[]> = new Map();
  const byDayScore: Map<string, number[]> = new Map();
  const byHourScore: Map<number, number[]> = new Map();
  let pauseSum = 0;
  let deepWorkMin = 0;
  let totalMin = 0;

  for (const r of rows) {
    const dk = sessionLocalDateKey(r.start_time);
    const mins = Math.max(0, r.actual_minutes ?? 0);
    if (mins <= 0) continue;

    const pauses = r.pause_count ?? 0;
    pauseSum += pauses;
    totalMin += mins;
    if (pauses === 0) deepWorkMin += mins;

    if (!byDayDur.has(dk)) byDayDur.set(dk, []);
    byDayDur.get(dk)!.push(mins);

    if (r.focus_score != null && !Number.isNaN(r.focus_score)) {
      if (!byDayScore.has(dk)) byDayScore.set(dk, []);
      byDayScore.get(dk)!.push(r.focus_score);
    }

    const h = sessionLocalHour(r.start_time);
    if (r.focus_score != null && !Number.isNaN(r.focus_score)) {
      if (!byHourScore.has(h)) byHourScore.set(h, []);
      byHourScore.get(h)!.push(r.focus_score);
    }
  }

  const days = eachDayOfInterval({ start, end: startOfDay(end) });
  const avgSessionMinutesByDay = days.map((d) => {
    const key = ymd(d);
    const arr = byDayDur.get(key) ?? [];
    const avg = arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
    return { label: format(d, 'MMM d'), dateKey: key, minutes: Math.round(avg * 10) / 10 };
  });

  const focusScoreByDay = days.map((d) => {
    const key = ymd(d);
    const arr = byDayScore.get(key) ?? [];
    const avg = arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
    return {
      label: format(d, 'MMM d'),
      dateKey: key,
      score: avg == null ? null : Math.round(avg * 10) / 10,
    };
  });

  const focusScoreByHour = Array.from({ length: 24 }, (_, hour) => {
    const arr = byHourScore.get(hour) ?? [];
    const avg = arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
    return {
      hour,
      label: `${hour}:00`,
      avgScore: Math.round(avg * 10) / 10,
    };
  });

  const n = rows.filter((r) => (r.actual_minutes ?? 0) > 0).length;
  const avgPausesPerSession = n ? pauseSum / n : 0;
  const deepWorkRatio = totalMin > 0 ? deepWorkMin / totalMin : 0;

  return {
    avgSessionMinutesByDay,
    focusScoreByDay,
    focusScoreByHour,
    avgPausesPerSession: Math.round(avgPausesPerSession * 100) / 100,
    deepWorkRatio: Math.round(deepWorkRatio * 1000) / 1000,
    deepWorkMinutes: Math.round(deepWorkMin),
    totalFocusMinutes: Math.round(totalMin),
    sessionCount: n,
  };
}

export type SubjectHealthGrade = 'A' | 'B' | 'C' | 'D' | 'F';

export type SubjectHealthRow = {
  subject: string;
  color: string;
  hoursInvested: number;
  syllabusPct: number;
  avgQuality: number | null;
  revisionSessionsPerWeek: number;
  grade: SubjectHealthGrade;
  recommendation: string;
  warning: string | null;
};

function letterFromScore(score: number): SubjectHealthGrade {
  if (score >= 88) return 'A';
  if (score >= 75) return 'B';
  if (score >= 62) return 'C';
  if (score >= 45) return 'D';
  return 'F';
}

async function fetchSubjectColors(userId: string): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const { data: exams } = await supabase.from('user_exams').select('exam_id').eq('user_id', userId);
  const examIds = [...new Set((exams ?? []).map((r) => r.exam_id).filter(Boolean))] as string[];
  if (examIds.length === 0) return map;
  const { data: subjects } = await supabase.from('subjects').select('name, color').in('exam_id', examIds);
  for (const s of subjects ?? []) {
    if (s.name) map.set(s.name, s.color || taskSubjectColor(s.name));
  }
  return map;
}

async function getPrimaryExamId(userId: string): Promise<string | null> {
  const { data, error } = await supabase
    .from('user_exams')
    .select('exam_id, priority')
    .eq('user_id', userId)
    .order('priority', { ascending: true, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data?.exam_id ?? null;
}

export async function fetchSubjectHealth(userId: string): Promise<SubjectHealthRow[]> {
  const examId = await getPrimaryExamId(userId);
  const colorMap = await fetchSubjectColors(userId);
  const now = new Date();
  const weekAgo = subDays(now, 7);
  const weekAgoStr = ymd(weekAgo);
  const todayStr = ymd(now);

  const { data: logRows, error: logErr } = await supabase
    .from('study_logs')
    .select('date, subject, duration_minutes, quality_rating')
    .eq('user_id', userId)
    .gte('date', ymd(subDays(now, 90)))
    .limit(MAX_ROWS);
  if (logErr) throw logErr;

  type LogAgg = {
    minutes: number;
    qualities: number[];
    /** distinct study days */
    days: Set<string>;
    weekMinutes: number;
    lastDate: string | null;
  };
  const bySubject = new Map<string, LogAgg>();

  for (const r of logRows ?? []) {
    const sub = (r.subject || 'General').trim() || 'General';
    if (!bySubject.has(sub)) {
      bySubject.set(sub, { minutes: 0, qualities: [], days: new Set(), weekMinutes: 0, lastDate: null });
    }
    const a = bySubject.get(sub)!;
    const m = r.duration_minutes ?? 0;
    a.minutes += m;
    a.days.add(r.date);
    if (r.quality_rating != null) a.qualities.push(r.quality_rating);
    if (r.date >= weekAgoStr && r.date <= todayStr) a.weekMinutes += m;
    if (!a.lastDate || r.date > a.lastDate) a.lastDate = r.date;
  }

  if (!examId) {
    return Array.from(bySubject.entries()).map(([subject, a]) => {
      const hours = a.minutes / 60;
      const avgQ = a.qualities.length ? a.qualities.reduce((x, y) => x + y, 0) / a.qualities.length : null;
      const weeks = Math.max(1, differenceInCalendarDays(now, subDays(now, 28)) / 7);
      const revPerWeek = a.days.size / weeks;
      const score = Math.min(
        100,
        (avgQ != null ? (avgQ / 5) * 35 : 20) + Math.min(40, hours * 4) + Math.min(25, revPerWeek * 8),
      );
      const daysSince = a.lastDate ? differenceInCalendarDays(now, parseISO(a.lastDate)) : 999;
      const warning =
        daysSince >= 5
          ? `${subject} hasn't been studied in ${daysSince} days!`
          : null;
      const targetWeekly = 5;
      const need = Math.max(0, targetWeekly - a.weekMinutes / 60);
      const recommendation =
        need > 0.25
          ? `${subject} needs ${need.toFixed(1)} more hours this week`
          : `${subject} is on track this week`;
      return {
        subject,
        color: colorMap.get(subject) ?? taskSubjectColor(subject),
        hoursInvested: Math.round(hours * 10) / 10,
        syllabusPct: 0,
        avgQuality: avgQ == null ? null : Math.round(avgQ * 10) / 10,
        revisionSessionsPerWeek: Math.round(revPerWeek * 10) / 10,
        grade: letterFromScore(score),
        recommendation,
        warning,
      };
    });
  }

  const { subjects, chapters } = await fetchSyllabusForExam(examId);
  const progress = await fetchProgressForExam(examId, userId);
  const progressByChapter = new Map(progress.map((p) => [p.chapter_id, p]));

  const chaptersBySubject = new Map<string, Chapter[]>();
  for (const ch of chapters) {
    const sid = ch.subject_id ?? '';
    if (!chaptersBySubject.has(sid)) chaptersBySubject.set(sid, []);
    chaptersBySubject.get(sid)!.push(ch);
  }

  const rows: SubjectHealthRow[] = [];

  for (const subj of subjects as Subject[]) {
    const subjectName = subj.name;
    const subsCh = chaptersBySubject.get(subj.id) ?? [];
    const totalCh = subsCh.length || subj.total_chapters || 0;
    let completed = 0;
    for (const ch of subsCh) {
      const st = statusFromRow(progressByChapter.get(ch.id)?.status);
      if (st === 'completed') completed += 1;
    }
    const syllabusPct = totalCh > 0 ? Math.round((completed / totalCh) * 1000) / 10 : 0;

    const a = bySubject.get(subjectName) ?? {
      minutes: 0,
      qualities: [],
      days: new Set<string>(),
      weekMinutes: 0,
      lastDate: null as string | null,
    };
    const hours = a.minutes / 60;
    const avgQ = a.qualities.length ? a.qualities.reduce((x, y) => x + y, 0) / a.qualities.length : null;
    const weeks = Math.max(1, 28 / 7);
    const revPerWeek = a.days.size / weeks;

    const completionScore = syllabusPct * 0.42;
    const qualityScore = avgQ != null ? (avgQ / 5) * 28 : 12;
    const timeScore = Math.min(18, hours * 1.8);
    const revisionScore = Math.min(12, revPerWeek * 3);
    let score = completionScore + qualityScore + timeScore + revisionScore;

    const daysSince = a.lastDate ? differenceInCalendarDays(now, startOfDay(parseISO(a.lastDate))) : 999;
    if (daysSince >= 10) score -= 15;
    else if (daysSince >= 5) score -= 8;

    score = Math.max(0, Math.min(100, score));

    const targetWeekly = 5;
    const need = Math.max(0, targetWeekly - a.weekMinutes / 60);
    const recommendation =
      need > 0.25
        ? `${subjectName} needs ${need.toFixed(1)} more hours this week`
        : `${subjectName} is on track this week`;

    const warning =
      daysSince >= 5
        ? `${subjectName} hasn't been studied in ${daysSince} days!`
        : syllabusPct < 30 && hours < 2
          ? `Low syllabus progress (${syllabusPct}%) — add focused study blocks.`
          : null;

    rows.push({
      subject: subjectName,
      color: subj.color || colorMap.get(subjectName) || taskSubjectColor(subjectName),
      hoursInvested: Math.round(hours * 10) / 10,
      syllabusPct,
      avgQuality: avgQ == null ? null : Math.round(avgQ * 10) / 10,
      revisionSessionsPerWeek: Math.round(revPerWeek * 10) / 10,
      grade: letterFromScore(score),
      recommendation,
      warning,
    });
  }

  for (const [subjectName, a] of bySubject) {
    if (rows.some((r) => r.subject === subjectName)) continue;
    const hours = a.minutes / 60;
    const avgQ = a.qualities.length ? a.qualities.reduce((x, y) => x + y, 0) / a.qualities.length : null;
    const weeks = Math.max(1, 28 / 7);
    const revPerWeek = a.days.size / weeks;
    let score = (avgQ != null ? (avgQ / 5) * 40 : 15) + Math.min(35, hours * 3) + Math.min(25, revPerWeek * 6);
    const daysSince = a.lastDate ? differenceInCalendarDays(now, startOfDay(parseISO(a.lastDate))) : 999;
    if (daysSince >= 5) score -= 20;
    score = Math.max(0, Math.min(100, score));
    const need = Math.max(0, 5 - a.weekMinutes / 60);
    rows.push({
      subject: subjectName,
      color: colorMap.get(subjectName) ?? taskSubjectColor(subjectName),
      hoursInvested: Math.round(hours * 10) / 10,
      syllabusPct: 0,
      avgQuality: avgQ == null ? null : Math.round(avgQ * 10) / 10,
      revisionSessionsPerWeek: Math.round(revPerWeek * 10) / 10,
      grade: letterFromScore(score),
      recommendation:
        need > 0.25 ? `${subjectName} needs ${need.toFixed(1)} more hours this week` : `${subjectName} is on track`,
      warning: daysSince >= 5 ? `${subjectName} hasn't been studied in ${daysSince} days!` : null,
    });
  }

  rows.sort((a, b) => b.hoursInvested - a.hoursInvested);
  return rows;
}

export type PredictionRisk = 'low' | 'medium' | 'high';

export type PredictionsData = {
  examName: string;
  examDate: string | null;
  daysToExam: number | null;
  currentCompletionPct: number;
  predictedCompletionDate: Date | null;
  requiredDailyHours: number | null;
  currentDailyHours: number;
  risk: PredictionRisk;
  paceMessage: string;
  trajectoryLabels: string[];
  actualTrajectory: number[];
  idealTrajectory: number[];
  idealStartDate: string;
};

async function fetchExamMeta(examId: string) {
  const { data, error } = await supabase.from('exams').select('name, exam_date').eq('id', examId).maybeSingle();
  if (error) throw error;
  return data;
}

export async function fetchPredictions(userId: string): Promise<PredictionsData> {
  const now = new Date();
  const today = startOfDay(now);

  const { data: ue, error } = await supabase
    .from('user_exams')
    .select('exam_id, custom_exam_date')
    .eq('user_id', userId)
    .order('priority', { ascending: true, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;

  const examId = ue?.exam_id ?? null;
  if (!examId) {
    return {
      examName: 'Your exam',
      examDate: null,
      daysToExam: null,
      currentCompletionPct: 0,
      predictedCompletionDate: null,
      requiredDailyHours: null,
      currentDailyHours: 0,
      risk: 'medium',
      paceMessage: 'Add an exam in your profile to unlock syllabus-based predictions.',
      trajectoryLabels: [],
      actualTrajectory: [],
      idealTrajectory: [],
      idealStartDate: ymd(subDays(today, 13)),
    };
  }

  const examMeta = await fetchExamMeta(examId);
  const examName = examMeta?.name ?? 'Exam';
  const examDateStr = ue?.custom_exam_date || examMeta?.exam_date || null;
  const examDate = examDateStr ? parseISO(examDateStr) : null;
  const examDay = examDate && isValid(examDate) ? startOfDay(examDate) : null;
  const daysToExam = examDay ? Math.max(0, differenceInCalendarDays(examDay, today)) : null;

  const { subjects, chapters } = await fetchSyllabusForExam(examId);
  const progress = await fetchProgressForExam(examId, userId);
  const progressByChapter = new Map(progress.map((p) => [p.chapter_id, p]));

  const totalCh = chapters.length;
  let completed = 0;
  for (const ch of chapters) {
    if (statusFromRow(progressByChapter.get(ch.id)?.status) === 'completed') completed += 1;
  }
  const currentCompletionPct = totalCh > 0 ? Math.round((completed / totalCh) * 1000) / 10 : 0;

  const fourteenAgo = subDays(today, 14);
  let completedLast14 = 0;
  for (const ch of chapters) {
    const row = progressByChapter.get(ch.id);
    if (statusFromRow(row?.status) !== 'completed' || !row?.completed_at) continue;
    const ca = parseISO(row.completed_at);
    if (isValid(ca) && startOfDay(ca) >= fourteenAgo) completedLast14 += 1;
  }

  const velocity = completedLast14 / 14;
  const remaining = Math.max(0, totalCh - completed);
  let predictedCompletionDate: Date | null = null;
  if (velocity > 0.01 && remaining > 0) {
    predictedCompletionDate = addDays(today, Math.ceil(remaining / velocity));
  } else if (remaining === 0) {
    predictedCompletionDate = today;
  }

  let incompleteHours = 0;
  for (const ch of chapters) {
    if (statusFromRow(progressByChapter.get(ch.id)?.status) === 'completed') continue;
    incompleteHours += ch.recommended_hours ?? 1;
  }

  const requiredDailyHours =
    daysToExam != null && daysToExam > 0 ? Math.round((incompleteHours / daysToExam) * 10) / 10 : null;

  const { data: recentLogs } = await supabase
    .from('study_logs')
    .select('date, duration_minutes')
    .eq('user_id', userId)
    .gte('date', ymd(subDays(today, 13)))
    .lte('date', ymd(today))
    .limit(MAX_ROWS);

  const minutesByDay = new Map<string, number>();
  for (const r of recentLogs ?? []) {
    minutesByDay.set(r.date, (minutesByDay.get(r.date) ?? 0) + (r.duration_minutes ?? 0));
  }
  const totalRecentMin = [...minutesByDay.values()].reduce((a, b) => a + b, 0);
  const currentDailyHours = minutesByDay.size > 0 ? totalRecentMin / 60 / minutesByDay.size : 0;

  let risk: PredictionRisk = 'low';
  let paceMessage = 'Keep logging study time to refine your forecast.';

  if (examDay && predictedCompletionDate && isValid(predictedCompletionDate)) {
    const slip = differenceInCalendarDays(predictedCompletionDate, examDay);
    if (slip > 7) {
      risk = 'high';
      const extra = requiredDailyHours != null ? Math.max(0, requiredDailyHours - currentDailyHours) : 1.5;
      paceMessage = `You need to increase daily study by ${extra.toFixed(1)} hours to finish before the exam.`;
    } else if (slip > 0) {
      risk = 'medium';
      paceMessage = 'Slightly behind — add a little more daily depth to be safe.';
    } else {
      risk = 'low';
      const early = Math.abs(slip);
      if (early >= 3) {
        paceMessage = `Great pace! You'll finish about ${early} days early.`;
      } else {
        paceMessage = 'Great pace! You are aligned with your exam timeline.';
      }
    }
  } else if (daysToExam != null && requiredDailyHours != null && currentDailyHours + 0.25 < requiredDailyHours) {
    risk = 'medium';
    paceMessage = `You need to increase daily study by ${(requiredDailyHours - currentDailyHours).toFixed(1)} hours.`;
  }

  const trajectoryLabels: string[] = [];
  const actualTrajectory: number[] = [];
  const idealTrajectory: number[] = [];

  const startTraj = subDays(today, 13);
  const idealStartDate = ymd(startTraj);
  const span = 14;

  for (let i = 0; i < span; i += 1) {
    const d = addDays(startTraj, i);
    const label = format(d, 'MMM d');
    trajectoryLabels.push(label);

    let cum = 0;
    for (const ch of chapters) {
      const row = progressByChapter.get(ch.id);
      if (statusFromRow(row?.status) !== 'completed' || !row?.completed_at) continue;
      const ca = parseISO(row.completed_at);
      if (isValid(ca) && endOfDay(ca) <= endOfDay(d)) cum += 1;
    }
    const pct = totalCh > 0 ? (cum / totalCh) * 100 : 0;
    actualTrajectory.push(Math.round(pct * 10) / 10);

    let idealPct = 0;
    if (examDay && totalCh > 0) {
      const totalSpan = Math.max(1, differenceInCalendarDays(examDay, startTraj));
      const elapsed = Math.min(totalSpan, Math.max(0, differenceInCalendarDays(d, startTraj)));
      idealPct = (elapsed / totalSpan) * 100;
    }
    idealTrajectory.push(Math.round(idealPct * 10) / 10);
  }

  return {
    examName,
    examDate: examDateStr,
    daysToExam,
    currentCompletionPct,
    predictedCompletionDate,
    requiredDailyHours,
    currentDailyHours: Math.round(currentDailyHours * 10) / 10,
    risk,
    paceMessage,
    trajectoryLabels,
    actualTrajectory,
    idealTrajectory,
    idealStartDate,
  };
}

export type ExportReportRange = 'week' | 'month';

export type ExportReportPayload = {
  range: ExportReportRange;
  generatedAt: string;
  streakDays: number;
  totalStudyHours: number;
  subjectLines: { subject: string; hours: number }[];
  recommendations: string[];
};

export async function buildExportReportPayload(
  userId: string,
  range: ExportReportRange,
  streakDays: number,
): Promise<ExportReportPayload> {
  const end = startOfDay(new Date());
  const start = range === 'week' ? subDays(end, 6) : startOfMonth(end);
  const from = ymd(start);
  const to = ymd(end);

  const { data: logs, error } = await supabase
    .from('study_logs')
    .select('subject, duration_minutes')
    .eq('user_id', userId)
    .gte('date', from)
    .lte('date', to)
    .limit(MAX_ROWS);
  if (error) throw error;

  const bySub = new Map<string, number>();
  let totalMin = 0;
  for (const r of logs ?? []) {
    const m = r.duration_minutes ?? 0;
    totalMin += m;
    const s = r.subject || 'General';
    bySub.set(s, (bySub.get(s) ?? 0) + m);
  }

  const subjectLines = [...bySub.entries()]
    .map(([subject, minutes]) => ({ subject, hours: Math.round((minutes / 60) * 10) / 10 }))
    .sort((a, b) => b.hours - a.hours);

  const health = await fetchSubjectHealth(userId);
  const recommendations = health.slice(0, 5).map((h) => h.recommendation);

  return {
    range,
    generatedAt: new Date().toISOString(),
    streakDays,
    totalStudyHours: Math.round((totalMin / 60) * 10) / 10,
    subjectLines,
    recommendations,
  };
}
