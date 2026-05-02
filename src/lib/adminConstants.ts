export const ADMIN_EXAM_CATEGORIES = [
  'Engineering',
  'Medical',
  'Banking',
  'SSC',
  'UPSC',
  'State PSC',
  'School',
  'Other',
] as const;

export type AdminExamCategory = (typeof ADMIN_EXAM_CATEGORIES)[number];

export const ADMIN_QUOTE_CATEGORIES = [
  'motivation',
  'discipline',
  'exam',
  'success',
  'focus',
  'general',
] as const;

export type AdminNotificationSegment = 'all_users' | 'premium' | 'free' | 'pro_only';

export const NOTIFICATION_SEGMENT_LABELS: Record<AdminNotificationSegment, string> = {
  all_users: 'All users (with push token)',
  premium: 'Premium + Pro',
  free: 'Free plan',
  pro_only: 'Pro only',
};
