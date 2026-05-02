import type { ThemePreference } from '@/theme/ThemeProvider';
import type { Profile } from '@/types/database.types';

export type AppLanguageCode = 'en' | 'hi';

export type PreferredStudyPeriod = 'morning' | 'afternoon' | 'evening' | 'night';

export type UserSettingsJson = {
  theme_preference?: ThemePreference;
  notifications?: {
    study_reminders_enabled?: boolean;
    exam_reminders_enabled?: boolean;
    exam_reminder_days?: number[];
    streak_reminders_enabled?: boolean;
    motivational_quotes_enabled?: boolean;
    new_features_enabled?: boolean;
  };
  study?: {
    default_focus_minutes?: number;
    default_break_minutes?: number;
  };
  cloud_backup?: {
    version: number;
    updated_at: string;
    entries: Record<string, string>;
  };
};

const DEFAULT_EXAM_DAYS = [30, 15, 7, 3, 1];

export function defaultUserSettingsJson(): UserSettingsJson {
  return {
    theme_preference: 'system',
    notifications: {
      study_reminders_enabled: true,
      exam_reminders_enabled: true,
      exam_reminder_days: [...DEFAULT_EXAM_DAYS],
      streak_reminders_enabled: true,
      motivational_quotes_enabled: false,
      new_features_enabled: true,
    },
    study: {
      default_focus_minutes: 25,
      default_break_minutes: 5,
    },
  };
}

export function parseUserSettingsJson(raw: unknown): UserSettingsJson {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return defaultUserSettingsJson();
  }
  const o = raw as Record<string, unknown>;
  const base = defaultUserSettingsJson();
  const notif = (o.notifications as Record<string, unknown>) || {};
  const study = (o.study as Record<string, unknown>) || {};
  const cloud = o.cloud_backup as UserSettingsJson['cloud_backup'] | undefined;

  const themePref = o.theme_preference;
  const theme_preference: ThemePreference =
    themePref === 'light' || themePref === 'dark' || themePref === 'system' ? themePref : base.theme_preference!;

  return {
    theme_preference,
    notifications: {
      study_reminders_enabled:
        typeof notif.study_reminders_enabled === 'boolean'
          ? notif.study_reminders_enabled
          : base.notifications!.study_reminders_enabled,
      exam_reminders_enabled:
        typeof notif.exam_reminders_enabled === 'boolean'
          ? notif.exam_reminders_enabled
          : base.notifications!.exam_reminders_enabled,
      exam_reminder_days: Array.isArray(notif.exam_reminder_days)
        ? (notif.exam_reminder_days as number[]).filter((n) => typeof n === 'number')
        : base.notifications!.exam_reminder_days,
      streak_reminders_enabled:
        typeof notif.streak_reminders_enabled === 'boolean'
          ? notif.streak_reminders_enabled
          : base.notifications!.streak_reminders_enabled,
      motivational_quotes_enabled:
        typeof notif.motivational_quotes_enabled === 'boolean'
          ? notif.motivational_quotes_enabled
          : base.notifications!.motivational_quotes_enabled,
      new_features_enabled:
        typeof notif.new_features_enabled === 'boolean'
          ? notif.new_features_enabled
          : base.notifications!.new_features_enabled,
    },
    study: {
      default_focus_minutes:
        typeof study.default_focus_minutes === 'number' ? study.default_focus_minutes : base.study!.default_focus_minutes,
      default_break_minutes:
        typeof study.default_break_minutes === 'number' ? study.default_break_minutes : base.study!.default_break_minutes,
    },
    cloud_backup: cloud?.entries && typeof cloud.entries === 'object' ? cloud : undefined,
  };
}

export function readThemePreferenceFromProfile(profile: Profile): ThemePreference {
  const parsed = parseUserSettingsJson(profile.settings_json);
  if (parsed.theme_preference) return parsed.theme_preference;
  if (profile.theme === 'dark') return 'dark';
  if (profile.theme === 'light') return 'light';
  return 'system';
}

export function parsePreferredStudyTime(val: string | null | undefined): PreferredStudyPeriod {
  const first = val?.split(',')[0]?.trim().toLowerCase();
  if (first === 'afternoon' || first === 'evening' || first === 'night' || first === 'morning') return first;
  return 'morning';
}

export { DEFAULT_EXAM_DAYS };
