import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { addDays, format, parseISO, setHours, setMinutes, startOfDay, subDays } from 'date-fns';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

import { NOTIFICATION_APP_KEY, type NotificationCategory } from '@/lib/notificationConstants';
import { supabase } from '@/lib/supabase';
import { parseUserSettingsJson } from '@/lib/userSettingsJson';
import { cancelAllExamReadyScheduledNotifications } from '@/services/notificationCancelUtils';
import { androidChannelForCategory, ensureNotificationChannels } from '@/services/notificationChannels';
import { useAuthStore } from '@/stores/authStore';
import type { Profile, RevisionSchedule, Task, UserExamWithExam } from '@/types/database.types';

const REVISION_PREFIX = 'examready:revision-notif:';
const DAILY_REMINDER_WINDOW_DAYS = 30;

export function shouldSkipLocalNotificationScheduling(): boolean {
  return Constants.appOwnership === 'expo' && Platform.OS === 'android';
}

function parseReminderTime(reminderTime: string): { hour: number; minute: number } {
  const [hourRaw, minuteRaw] = reminderTime.split(':');
  const hour = Number(hourRaw);
  const minute = Number(minuteRaw);
  if (Number.isNaN(hour) || Number.isNaN(minute)) {
    return { hour: 8, minute: 0 };
  }
  return {
    hour: Math.max(0, Math.min(23, Math.trunc(hour))),
    minute: Math.max(0, Math.min(59, Math.trunc(minute))),
  };
}

function dayRotationIndex(d: Date): number {
  return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
}

function buildDailyStudyBodySafe(profile: Profile | null, minExamDays: number | null, forDate: Date): string {
  const streak = profile?.streak_count ?? 0;
  const weak = profile?.weak_subjects?.[0] ?? 'Physics';
  const idx = dayRotationIndex(forDate) % 3;
  if (idx === 0) {
    if (minExamDays != null && minExamDays >= 0) {
      return `Time to study! Your exam is ${minExamDays} days away 📖`;
    }
    return 'Time to study! Open your planner and stay on track 📖';
  }
  if (idx === 1) {
    return `Your streak is at ${streak} days! Keep going 🔥`;
  }
  return `${weak} is waiting for you! Open your planner 📚`;
}

function contentBase(
  category: NotificationCategory,
  title: string,
  body: string,
  data: Record<string, string | undefined>,
): Notifications.NotificationContentInput {
  const androidChannelId = androidChannelForCategory(category);
  return {
    title,
    body,
    sound: true,
    categoryIdentifier: category,
    data: {
      app: NOTIFICATION_APP_KEY,
      category,
      ...data,
    },
    ...(Platform.OS === 'android' ? { android: { channelId: androidChannelId } } : {}),
  };
}

function userExamDateString(row: UserExamWithExam): string | null {
  return row.custom_exam_date ?? row.exam?.exam_date ?? null;
}

function minDaysUntilExams(exams: UserExamWithExam[], from: Date): number | null {
  const start = startOfDay(from).getTime();
  let best: number | null = null;
  for (const ex of exams) {
    const ds = userExamDateString(ex);
    if (!ds) continue;
    try {
      const examDay = startOfDay(parseISO(ds)).getTime();
      const d = Math.round((examDay - start) / 86400000);
      if (d < 0) continue;
      if (best == null || d < best) best = d;
    } catch {
      /* skip */
    }
  }
  return best;
}

export async function cancelAllReminders(): Promise<void> {
  await cancelAllExamReadyScheduledNotifications();
}

async function assertPermission(): Promise<boolean> {
  const cur = await Notifications.getPermissionsAsync();
  if (cur.status === 'granted') return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.status === 'granted';
}

/** All milestone notifications for one enrolled exam. */
export async function scheduleExamReminders(exam: UserExamWithExam): Promise<void> {
  if (shouldSkipLocalNotificationScheduling()) return;
  if (!(await assertPermission())) return;

  const dateStr = userExamDateString(exam);
  if (!dateStr) return;

  let examStart: Date;
  try {
    examStart = startOfDay(parseISO(dateStr));
  } catch {
    return;
  }

  const examName = exam.exam?.name ?? 'your exam';
  const examId = exam.exam_id ?? exam.exam?.id ?? '';
  if (!examId) return;

  const milestones: { daysBefore: number; body: string }[] = [
    { daysBefore: 30, body: `1 month left for ${examName}! Are you on track?` },
    { daysBefore: 15, body: 'Only 15 days to go! Focus mode ON 💪' },
    { daysBefore: 7, body: '1 week left! Revision time 📝' },
    { daysBefore: 3, body: `3 days to ${examName}! You've got this 🌟` },
    { daysBefore: 1, body: 'Tomorrow is the day! Rest well tonight 😴' },
  ];

  const now = Date.now();

  for (const m of milestones) {
    const day = subDays(examStart, m.daysBefore);
    const at = setMinutes(setHours(day, 10), 0);
    if (at.getTime() <= now) continue;
    try {
      await Notifications.scheduleNotificationAsync({
        content: contentBase('exam_countdown', 'Exam countdown', m.body, {
          target: 'exam_detail',
          examId,
          userExamId: exam.id,
        }),
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
      });
    } catch {
      /* best-effort */
    }
  }
}

/**
 * Recurring daily study reminder at the given local time (HH:mm).
 * Uses profile + exams from auth / Supabase when invoked from {@link rescheduleAll}.
 */
export async function scheduleDailyReminder(reminderTime: string): Promise<void> {
  if (shouldSkipLocalNotificationScheduling()) return;
  if (!(await assertPermission())) return;

  const { hour, minute } = parseReminderTime(reminderTime);
  const uid = useAuthStore.getState().user?.id;
  let exams: UserExamWithExam[] = [];
  if (uid) {
    const { data } = await supabase.from('user_exams').select('*, exam:exams(*)').eq('user_id', uid);
    exams = (data ?? []) as UserExamWithExam[];
  }
  const profile = useAuthStore.getState().user;
  const now = Date.now();
  const baseDay = startOfDay(new Date());

  for (let i = 0; i < DAILY_REMINDER_WINDOW_DAYS; i += 1) {
    const day = addDays(baseDay, i);
    const fire = setMinutes(setHours(day, hour), minute);
    if (fire.getTime() <= now) continue;

    const minDays = minDaysUntilExams(exams, fire);
    const body = buildDailyStudyBodySafe(profile, minDays, fire);

    try {
      await Notifications.scheduleNotificationAsync({
        content: contentBase('study_reminder', 'ExamReady', body, {
          target: 'planner',
          focusDate: format(day, 'yyyy-MM-dd'),
        }),
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: fire,
        },
      });
    } catch {
      /* best-effort */
    }
  }
}

export type RevisionReminderInput = {
  id: string;
  scheduled_date: string;
  chapter_name: string | null;
  subject: string | null;
  revision_number: number;
};

function revisionReminderAtNine(yyyyMmDd: string): Date {
  const [y, m, d] = yyyyMmDd.split('-').map((n) => Number(n));
  return new Date(y, (m ?? 1) - 1, d ?? 1, 9, 0, 0, 0);
}

export async function scheduleRevisionReminder(revision: RevisionReminderInput): Promise<void> {
  if (shouldSkipLocalNotificationScheduling()) return;
  if (!(await assertPermission())) return;

  const k = `${REVISION_PREFIX}${revision.id}`;
  const existing = await AsyncStorage.getItem(k);
  if (existing) {
    await Notifications.cancelScheduledNotificationAsync(existing).catch(() => {});
    await AsyncStorage.removeItem(k);
  }

  const when = revisionReminderAtNine(revision.scheduled_date);
  if (when.getTime() <= Date.now()) return;

  const chapter = revision.chapter_name ?? 'this chapter';
  const body = `Time to revise ${chapter}! Quick review today 🔄`;

  try {
    const nid = await Notifications.scheduleNotificationAsync({
      content: contentBase('revision', 'Revision due', body, {
        target: 'revision_schedule',
        revisionId: revision.id,
        subject: revision.subject ?? undefined,
        chapter: chapter,
      }),
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: when },
    });
    await AsyncStorage.setItem(k, nid);
  } catch {
    /* best-effort */
  }
}

export async function cancelRevisionReminderById(revisionId: string): Promise<void> {
  const k = `${REVISION_PREFIX}${revisionId}`;
  const id = await AsyncStorage.getItem(k);
  if (id) {
    await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
    await AsyncStorage.removeItem(k);
  }
}

function taskReminderFireDate(task: Task): Date | null {
  if (task.completed || task.start_minutes == null) return null;
  const [y, m, d] = task.date.split('-').map((n) => Number(n));
  if (Number.isNaN(y) || Number.isNaN(m) || Number.isNaN(d)) return null;
  const start = new Date(y, m - 1, d, 0, 0, 0, 0);
  const h = Math.floor(task.start_minutes / 60);
  const min = task.start_minutes % 60;
  start.setHours(h, min, 0, 0);
  return new Date(start.getTime() - 15 * 60 * 1000);
}

function taskStartFireDate(task: Task): Date | null {
  if (task.completed || task.start_minutes == null) return null;
  const [y, m, d] = task.date.split('-').map((n) => Number(n));
  if (Number.isNaN(y) || Number.isNaN(m) || Number.isNaN(d)) return null;
  const start = new Date(y, m - 1, d, 0, 0, 0, 0);
  const h = Math.floor(task.start_minutes / 60);
  const min = task.start_minutes % 60;
  start.setHours(h, min, 0, 0);
  return start;
}

export async function scheduleTaskReminder(task: Task): Promise<void> {
  if (shouldSkipLocalNotificationScheduling()) return;
  if (!(await assertPermission())) return;

  const reminderFire = taskReminderFireDate(task);
  const startFire = taskStartFireDate(task);
  if (
    (!reminderFire || reminderFire.getTime() <= Date.now()) &&
    (!startFire || startFire.getTime() <= Date.now())
  ) {
    return;
  }

  const subject = task.subject ?? task.title;

  try {
    if (reminderFire && reminderFire.getTime() > Date.now()) {
      await Notifications.scheduleNotificationAsync({
        content: contentBase('task', 'Upcoming task', `Starting ${subject} in 15 minutes!`, {
          target: 'task_detail',
          taskId: task.id,
          focusDate: task.date,
        }),
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminderFire },
      });
    }
    if (startFire && startFire.getTime() > Date.now()) {
      await Notifications.scheduleNotificationAsync({
        content: contentBase('task', 'Study time', `Now study: ${subject}`, {
          target: 'task_detail',
          taskId: task.id,
          focusDate: task.date,
        }),
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: startFire },
      });
    }
  } catch {
    /* best-effort */
  }
}

async function scheduleStreakRiskForUser(userId: string, profile: Profile | null): Promise<void> {
  if (shouldSkipLocalNotificationScheduling()) return;
  if (!(await assertPermission())) return;

  const streak = profile?.streak_count ?? 0;
  if (streak < 1) return;

  const today = format(new Date(), 'yyyy-MM-dd');
  const { count, error } = await supabase
    .from('study_logs')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('date', today);
  if (error) return;
  if ((count ?? 0) > 0) return;

  const todayStart = startOfDay(new Date());
  const at = setMinutes(setHours(todayStart, 20), 0);
  if (at.getTime() <= Date.now()) return;

  const body = `Your ${streak}-day streak is at risk! Log some study time 🔥`;

  try {
    await Notifications.scheduleNotificationAsync({
      content: contentBase('streak_warning', 'Streak alert', body, { target: 'study_log' }),
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at },
    });
  } catch {
    /* ignore */
  }
}

async function scheduleMotivationalQuoteInternal(): Promise<void> {
  if (shouldSkipLocalNotificationScheduling()) return;
  if (!(await assertPermission())) return;

  try {
    await Notifications.scheduleNotificationAsync({
      content: contentBase('motivation', 'ExamReady', 'Your daily dose of motivation — you are closer than you think.', {
        target: 'home',
      }),
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: 6,
        minute: 0,
      },
    });
  } catch {
    /* ignore */
  }
}

/**
 * Cancels all app-scheduled notifications and rebuilds them from Supabase + local settings.
 */
export async function rescheduleAll(): Promise<void> {
  await ensureNotificationChannels();

  const { data: auth } = await supabase.auth.getUser();
  const uid = auth.user?.id;
  if (!uid) return;

  const profile =
    useAuthStore.getState().user ??
    ((await supabase.from('profiles').select('*').eq('id', uid).maybeSingle()).data as Profile | null);
  if (!profile) return;

  const parsed = parseUserSettingsJson(profile.settings_json);
  const notif = parsed.notifications ?? {};

  if (profile.notifications_enabled === false) {
    await cancelAllReminders();
    return;
  }

  await cancelAllReminders();

  if (shouldSkipLocalNotificationScheduling()) return;

  const permission = await Notifications.getPermissionsAsync();
  if (permission.status !== 'granted') return;

  const reminderDisplay = (profile.reminder_time ?? '08:00:00').slice(0, 5);

  if (notif.study_reminders_enabled !== false) {
    await scheduleDailyReminder(reminderDisplay);
  }

  if (notif.exam_reminders_enabled !== false) {
    const { data: exams } = await supabase.from('user_exams').select('*, exam:exams(*)').eq('user_id', uid);
    for (const row of (exams ?? []) as UserExamWithExam[]) {
      await scheduleExamReminders(row);
    }
  }

  if (notif.streak_reminders_enabled !== false) {
    await scheduleStreakRiskForUser(uid, profile);
  }

  const { data: revs } = await supabase.from('revision_schedule').select('*').eq('user_id', uid);
  for (const r of (revs ?? []) as RevisionSchedule[]) {
    if (!r.completed) {
      await scheduleRevisionReminder({
        id: r.id,
        scheduled_date: r.scheduled_date,
        chapter_name: r.chapter_name,
        subject: r.subject,
        revision_number: r.revision_number,
      });
    }
  }

  const from = format(new Date(), 'yyyy-MM-dd');
  const to = format(addDays(new Date(), 14), 'yyyy-MM-dd');
  const { data: tasks } = await supabase
    .from('tasks')
    .select('*')
    .eq('user_id', uid)
    .eq('completed', false)
    .gte('date', from)
    .lte('date', to);

  for (const t of (tasks ?? []) as Task[]) {
    await scheduleTaskReminder(t);
  }

  if (notif.motivational_quotes_enabled === true) {
    await scheduleMotivationalQuoteInternal();
  }
}
