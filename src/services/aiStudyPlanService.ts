import {
  addDays,
  differenceInCalendarDays,
  format,
  getISODay,
  parseISO,
  startOfDay,
} from 'date-fns';

export type StudySlotKind = 'study' | 'break' | 'revision';

export type StudyPlanSlot = {
  localId: string;
  dateKey: string;
  startMinutes: number;
  durationMinutes: number;
  subject: string;
  kind: StudySlotKind;
  title: string;
};

export type PreferredSlot = 'morning' | 'afternoon' | 'evening' | 'night';

export type AIStudyPlanInput = {
  examId: string;
  weekdayHours: number;
  weekendHours: number;
  strongSubjects: string[];
  weakSubjects: string[];
  preferredSlots: PreferredSlot[];
  shortBreakMinutes: 5 | 10 | 15;
  longBreakEveryNSessions: 2 | 3 | 4;
  includeRevisionDays: boolean;
  /** yyyy-MM-dd, first day of plan (usually today) */
  startDateKey: string;
  /** yyyy-MM-dd, exam date */
  examDateKey: string;
  /** Subject display names for the exam (syllabus) */
  subjectNames: string[];
  /** Average chapter weightage per subject (0+); missing subjects default to 1 */
  subjectWeightByName: Record<string, number>;
};

const SLOT_WINDOWS: Record<PreferredSlot, { start: number; end: number }> = {
  morning: { start: 7 * 60, end: 12 * 60 },
  afternoon: { start: 12 * 60, end: 17 * 60 },
  evening: { start: 17 * 60, end: 21 * 60 },
  night: { start: 21 * 60, end: 23 * 60 + 30 },
};

const LONG_BREAK_MIN = 30;
const MAX_PLAN_DAYS = 120;
const REVISION_INTERVAL = 6;
const BUFFER_TAIL_DAYS = 2;

function uid(): string {
  return `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function mergeWindows(slots: PreferredSlot[]): { start: number; end: number }[] {
  const prefs = slots.length ? slots : (Object.keys(SLOT_WINDOWS) as PreferredSlot[]);
  const raw = [...new Set(prefs)]
    .map((p) => SLOT_WINDOWS[p])
    .sort((a, b) => a.start - b.start);
  const merged: { start: number; end: number }[] = [];
  for (const w of raw) {
    const last = merged[merged.length - 1];
    if (!last || w.start > last.end) merged.push({ ...w });
    else last.end = Math.max(last.end, w.end);
  }
  return merged;
}

function isWeekendDate(d: Date): boolean {
  const iso = getISODay(d);
  return iso === 6 || iso === 7;
}

function subjectEffectiveWeight(
  name: string,
  input: AIStudyPlanInput,
): number {
  const base = input.subjectWeightByName[name] ?? 1;
  const weak = input.weakSubjects.some((s) => s.toLowerCase() === name.toLowerCase());
  const strong = input.strongSubjects.some((s) => s.toLowerCase() === name.toLowerCase());
  let w = base;
  if (weak) w *= 1.45;
  if (strong) w *= 0.65;
  return Math.max(0.15, w);
}

function pickSubject(
  subjects: string[],
  input: AIStudyPlanInput,
  lastSubject: string | null,
  revisionFocus: boolean,
): string {
  if (!subjects.length) return 'Study';
  const scored = subjects.map((name) => {
    let score = subjectEffectiveWeight(name, input);
    if (revisionFocus && input.weakSubjects.length) {
      const weakHit = input.weakSubjects.some((s) => s.toLowerCase() === name.toLowerCase());
      score *= weakHit ? 1.8 : 0.85;
    }
    return { name, score };
  });
  const avoid = lastSubject?.toLowerCase() ?? '';
  const candidates = scored.filter((s) => s.name.toLowerCase() !== avoid);
  const pool = candidates.length ? candidates : scored;
  const total = pool.reduce((a, s) => a + s.score, 0);
  let r = Math.random() * total;
  for (const s of pool) {
    r -= s.score;
    if (r <= 0) return s.name;
  }
  return pool[pool.length - 1].name;
}

function sessionDurationMinutes(intensity: number, remaining: number): number {
  const target = Math.round(50 * intensity);
  const snapped = Math.min(90, Math.max(35, Math.round(target / 5) * 5));
  return Math.min(snapped, Math.max(25, remaining));
}

function progressiveIntensity(dayIndex: number, totalDays: number, isBufferDay: boolean): number {
  if (totalDays <= 1) return isBufferDay ? 0.75 : 1;
  const t = dayIndex / Math.max(1, totalDays - 1);
  const base = 0.88 + t * 0.26;
  return isBufferDay ? base * 0.62 : base;
}

function planDayIndices(examDate: Date, start: Date): string[] {
  const lastStudy = addDays(examDate, -1);
  const n = differenceInCalendarDays(startOfDay(lastStudy), startOfDay(start)) + 1;
  const capped = Math.max(0, Math.min(n, MAX_PLAN_DAYS));
  const keys: string[] = [];
  for (let i = 0; i < capped; i += 1) {
    keys.push(format(addDays(startOfDay(start), i), 'yyyy-MM-dd'));
  }
  return keys;
}

/**
 * Deterministic-ish local planner: weight-aware rotation, progressive load, revision and buffer days.
 */
export function generateLocalStudyPlan(input: AIStudyPlanInput): StudyPlanSlot[] {
  const start = parseISO(`${input.startDateKey}T12:00:00`);
  const exam = parseISO(`${input.examDateKey}T12:00:00`);
  const dateKeys = planDayIndices(exam, start);
  if (!dateKeys.length) return [];

  const subjects =
    input.subjectNames.length > 0 ? [...new Set(input.subjectNames.map((s) => s.trim()).filter(Boolean))] : ['Study'];

  const windows = mergeWindows(input.preferredSlots);
  const out: StudyPlanSlot[] = [];
  const totalDays = dateKeys.length;

  for (let di = 0; di < dateKeys.length; di += 1) {
    const dateKey = dateKeys[di];
    const d = parseISO(`${dateKey}T12:00:00`);
    const weekend = isWeekendDate(d);
    const capH = weekend ? input.weekendHours : input.weekdayHours;
    const tailBuffer = di >= totalDays - BUFFER_TAIL_DAYS;
    const isRevisionDay =
      input.includeRevisionDays &&
      !tailBuffer &&
      di > 0 &&
      (di + 1) % REVISION_INTERVAL === 0;

    const intensity = progressiveIntensity(di, totalDays, tailBuffer);
    let budgetMinutes = Math.round(capH * 60 * intensity);

    let lastSubject: string | null = null;
    let sessionsSinceLong = 0;
    let wi = 0;
    let cursor = windows[0]?.start ?? 7 * 60;

    const pushSlot = (slot: Omit<StudyPlanSlot, 'localId'>) => {
      out.push({ ...slot, localId: uid() });
    };

    while (budgetMinutes >= 30 && wi < windows.length) {
      const win = windows[wi];
      if (cursor < win.start) cursor = win.start;
      if (cursor >= win.end - 25) {
        wi += 1;
        if (wi < windows.length) cursor = windows[wi].start;
        continue;
      }

      const room = win.end - cursor;
      if (room < 30) {
        wi += 1;
        if (wi < windows.length) cursor = windows[wi].start;
        continue;
      }

      const dur = sessionDurationMinutes(intensity, Math.min(budgetMinutes, room));
      if (dur > room) {
        wi += 1;
        if (wi < windows.length) cursor = windows[wi].start;
        continue;
      }

      const subj = pickSubject(subjects, input, lastSubject, isRevisionDay);
      lastSubject = subj;

      if (isRevisionDay) {
        pushSlot({
          dateKey,
          startMinutes: cursor,
          durationMinutes: dur,
          subject: subj,
          kind: 'revision',
          title: `Revision · ${subj}`,
        });
      } else {
        pushSlot({
          dateKey,
          startMinutes: cursor,
          durationMinutes: dur,
          subject: subj,
          kind: 'study',
          title: `${subj} — focused study`,
        });
      }

      cursor += dur;
      budgetMinutes -= dur;
      sessionsSinceLong += 1;

      const needLong = sessionsSinceLong >= input.longBreakEveryNSessions;
      const brk = needLong ? LONG_BREAK_MIN : input.shortBreakMinutes;
      if (budgetMinutes >= brk && cursor + brk <= win.end) {
        pushSlot({
          dateKey,
          startMinutes: cursor,
          durationMinutes: brk,
          subject: 'Break',
          kind: 'break',
          title: needLong ? 'Long break' : 'Short break',
        });
        cursor += brk;
        budgetMinutes -= brk;
        if (needLong) sessionsSinceLong = 0;
      } else if (needLong) {
        sessionsSinceLong = 0;
      }
    }
  }

  return out;
}

export function averageChapterWeightBySubject(
  chapters: { subject_id: string | null; weightage: number | null }[],
  subjects: { id: string; name: string }[],
): Record<string, number> {
  const bySubj: Record<string, number[]> = {};
  for (const ch of chapters) {
    if (!ch.subject_id) continue;
    const w = ch.weightage;
    if (w == null || Number.isNaN(w)) continue;
    const arr = bySubj[ch.subject_id] ?? [];
    arr.push(w);
    bySubj[ch.subject_id] = arr;
  }
  const out: Record<string, number> = {};
  for (const s of subjects) {
    const arr = bySubj[s.id];
    if (!arr?.length) {
      out[s.name] = 1;
      continue;
    }
    out[s.name] = arr.reduce((a, b) => a + b, 0) / arr.length;
  }
  return out;
}
