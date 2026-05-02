export const NOTIFICATION_APP_KEY = 'examready' as const;

export const NOTIFICATION_CATEGORIES = [
  'study_reminder',
  'exam_countdown',
  'streak_warning',
  'revision',
  'task',
  'motivation',
] as const;

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export type NotificationDeepTarget =
  | 'planner'
  | 'revision_schedule'
  | 'study_log'
  | 'exam_detail'
  | 'task_detail'
  | 'home';
