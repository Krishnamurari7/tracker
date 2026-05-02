import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';

import { mmkvPersistStorage } from '@/lib/zustandStorage';
import { getDeviceLanguage } from '@/i18n';
import {
  DEFAULT_EXAM_DAYS,
  type AppLanguageCode,
  type PreferredStudyPeriod,
  type UserSettingsJson,
  parsePreferredStudyTime,
  parseUserSettingsJson,
} from '@/lib/userSettingsJson';
import { supabase } from '@/lib/supabase';
import { cancelAllScheduledExamReadyNotifications } from '@/services/notificationService';
import { rescheduleAll } from '@/services/notificationSchedulingService';
import type { ThemePreference } from '@/theme/ThemeProvider';
import { useAuthStore } from '@/stores/authStore';
import type { Json } from '@/types/database.types';

export type SettingsAsyncResult = { success: true } | { success: false; error: string };

export type AppLanguage = AppLanguageCode;
export type { PreferredStudyPeriod };

type SettingsLoading = {
  saving: boolean;
};

export type SettingsPatch = Partial<{
  language: AppLanguage;
  themePreference: ThemePreference;
  notificationsEnabled: boolean;
  studyRemindersEnabled: boolean;
  reminderTime: string;
  examRemindersEnabled: boolean;
  examReminderDays: number[];
  streakRemindersEnabled: boolean;
  motivationalQuotesEnabled: boolean;
  newFeaturesNotificationsEnabled: boolean;
  dailyGoalHours: number;
  preferredStudyTime: PreferredStudyPeriod;
  defaultFocusMinutes: number;
  defaultBreakMinutes: number;
}>;

type SettingsState = {
  language: AppLanguage;
  themePreference: ThemePreference;
  notificationsEnabled: boolean;
  studyRemindersEnabled: boolean;
  reminderTime: string;
  examRemindersEnabled: boolean;
  examReminderDays: number[];
  streakRemindersEnabled: boolean;
  motivationalQuotesEnabled: boolean;
  newFeaturesNotificationsEnabled: boolean;
  dailyGoalHours: number;
  preferredStudyTime: PreferredStudyPeriod;
  defaultFocusMinutes: number;
  defaultBreakMinutes: number;
  loading: SettingsLoading;
  error: string | null;
  setLanguage: (language: AppLanguage) => Promise<SettingsAsyncResult>;
  updateSettings: (patch: SettingsPatch) => Promise<SettingsAsyncResult>;
  hydrateFromProfile: () => void;
};

function profileReminderToDisplay(reminder: string | null | undefined): string {
  if (!reminder) return '08:00';
  const parts = reminder.split(':');
  if (parts.length >= 2) {
    return `${parts[0].padStart(2, '0')}:${parts[1].padStart(2, '0')}`;
  }
  return '08:00';
}

function displayReminderToPgTime(display: string): string {
  const [h, m] = display.split(':').map((x) => x.trim());
  if (h == null || m == null) return '08:00:00';
  return `${h.padStart(2, '0')}:${m.padStart(2, '0')}:00`;
}

function buildSettingsJson(state: SettingsState, prevCloud: UserSettingsJson['cloud_backup']): UserSettingsJson {
  return {
    theme_preference: state.themePreference,
    notifications: {
      study_reminders_enabled: state.studyRemindersEnabled,
      exam_reminders_enabled: state.examRemindersEnabled,
      exam_reminder_days: state.examReminderDays,
      streak_reminders_enabled: state.streakRemindersEnabled,
      motivational_quotes_enabled: state.motivationalQuotesEnabled,
      new_features_enabled: state.newFeaturesNotificationsEnabled,
    },
    study: {
      default_focus_minutes: state.defaultFocusMinutes,
      default_break_minutes: state.defaultBreakMinutes,
    },
    cloud_backup: prevCloud,
  };
}

async function applyNotificationSideEffects(state: SettingsState): Promise<void> {
  if (!state.notificationsEnabled) {
    await cancelAllScheduledExamReadyNotifications();
    return;
  }
  await rescheduleAll();
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    immer((set, get) => ({
      language: getDeviceLanguage(),
      themePreference: 'system',
      notificationsEnabled: true,
      studyRemindersEnabled: true,
      reminderTime: '08:00',
      examRemindersEnabled: true,
      examReminderDays: [...DEFAULT_EXAM_DAYS],
      streakRemindersEnabled: true,
      motivationalQuotesEnabled: false,
      newFeaturesNotificationsEnabled: true,
      dailyGoalHours: 2,
      preferredStudyTime: 'morning',
      defaultFocusMinutes: 25,
      defaultBreakMinutes: 5,
      loading: { saving: false },
      error: null,

      hydrateFromProfile: () => {
        const profile = useAuthStore.getState().user;
        if (!profile) return;
        const sj = parseUserSettingsJson(profile.settings_json);
        const n = sj.notifications ?? {};
        const st = sj.study ?? {};
        set((d) => {
          if (profile.language === 'en' || profile.language === 'hi') {
            d.language = profile.language;
          }
          d.themePreference = sj.theme_preference ?? d.themePreference;
          if (typeof profile.notifications_enabled === 'boolean') {
            d.notificationsEnabled = profile.notifications_enabled;
          }
          d.reminderTime = profileReminderToDisplay(profile.reminder_time);
          if (typeof n.study_reminders_enabled === 'boolean') {
            d.studyRemindersEnabled = n.study_reminders_enabled;
          }
          if (typeof n.exam_reminders_enabled === 'boolean') {
            d.examRemindersEnabled = n.exam_reminders_enabled;
          }
          if (Array.isArray(n.exam_reminder_days) && n.exam_reminder_days.length) {
            d.examReminderDays = n.exam_reminder_days;
          }
          if (typeof n.streak_reminders_enabled === 'boolean') {
            d.streakRemindersEnabled = n.streak_reminders_enabled;
          }
          if (typeof n.motivational_quotes_enabled === 'boolean') {
            d.motivationalQuotesEnabled = n.motivational_quotes_enabled;
          }
          if (typeof n.new_features_enabled === 'boolean') {
            d.newFeaturesNotificationsEnabled = n.new_features_enabled;
          }
          if (typeof profile.daily_goal_hours === 'number' && profile.daily_goal_hours >= 1) {
            d.dailyGoalHours = Math.min(12, profile.daily_goal_hours);
          }
          d.preferredStudyTime = parsePreferredStudyTime(profile.preferred_study_time);
          if (typeof st.default_focus_minutes === 'number') {
            d.defaultFocusMinutes = st.default_focus_minutes;
          }
          if (typeof st.default_break_minutes === 'number') {
            d.defaultBreakMinutes = st.default_break_minutes;
          }
        });
      },

      setLanguage: async (language) => {
        return get().updateSettings({ language });
      },

      updateSettings: async (patch) => {
        set((d) => {
          d.loading.saving = true;
          d.error = null;
          if (patch.language != null) d.language = patch.language;
          if (patch.themePreference != null) d.themePreference = patch.themePreference;
          if (patch.notificationsEnabled != null) d.notificationsEnabled = patch.notificationsEnabled;
          if (patch.studyRemindersEnabled != null) d.studyRemindersEnabled = patch.studyRemindersEnabled;
          if (patch.reminderTime != null) d.reminderTime = patch.reminderTime;
          if (patch.examRemindersEnabled != null) d.examRemindersEnabled = patch.examRemindersEnabled;
          if (patch.examReminderDays != null) d.examReminderDays = patch.examReminderDays;
          if (patch.streakRemindersEnabled != null) d.streakRemindersEnabled = patch.streakRemindersEnabled;
          if (patch.motivationalQuotesEnabled != null) d.motivationalQuotesEnabled = patch.motivationalQuotesEnabled;
          if (patch.newFeaturesNotificationsEnabled != null) {
            d.newFeaturesNotificationsEnabled = patch.newFeaturesNotificationsEnabled;
          }
          if (patch.dailyGoalHours != null) {
            d.dailyGoalHours = Math.max(1, Math.min(12, patch.dailyGoalHours));
          }
          if (patch.preferredStudyTime != null) d.preferredStudyTime = patch.preferredStudyTime;
          if (patch.defaultFocusMinutes != null) d.defaultFocusMinutes = patch.defaultFocusMinutes;
          if (patch.defaultBreakMinutes != null) d.defaultBreakMinutes = patch.defaultBreakMinutes;
        });

        const uid = useAuthStore.getState().user?.id ?? useAuthStore.getState().session?.user?.id;
        const s = get();

        void applyNotificationSideEffects(s);

        if (!uid) {
          set((d) => {
            d.loading.saving = false;
          });
          return { success: true as const };
        }

        try {
          const profileRow = useAuthStore.getState().user;
          const prevParsed = parseUserSettingsJson(profileRow?.settings_json);
          const settingsJson = buildSettingsJson(s, prevParsed.cloud_backup);

          const themeColumn =
            s.themePreference === 'system' ? 'system' : s.themePreference === 'dark' ? 'dark' : 'light';

          const { error } = await supabase
            .from('profiles')
            .update({
              language: s.language,
              theme: themeColumn,
              notifications_enabled: s.notificationsEnabled,
              reminder_time: displayReminderToPgTime(s.reminderTime),
              daily_goal_hours: s.dailyGoalHours,
              preferred_study_time: s.preferredStudyTime,
              settings_json: settingsJson as Json,
            })
            .eq('id', uid);
          if (error) throw error;
          await useAuthStore.getState().refreshSession();
          return { success: true as const };
        } catch (e) {
          const message = e instanceof Error ? e.message : 'Could not save settings';
          set((d) => {
            d.error = message;
          });
          return { success: false as const, error: message };
        } finally {
          set((d) => {
            d.loading.saving = false;
          });
        }
      },
    })),
    {
      name: 'examready-settings',
      storage: mmkvPersistStorage,
      partialize: (s) => ({
        language: s.language,
        themePreference: s.themePreference,
        notificationsEnabled: s.notificationsEnabled,
        studyRemindersEnabled: s.studyRemindersEnabled,
        reminderTime: s.reminderTime,
        examRemindersEnabled: s.examRemindersEnabled,
        examReminderDays: s.examReminderDays,
        streakRemindersEnabled: s.streakRemindersEnabled,
        motivationalQuotesEnabled: s.motivationalQuotesEnabled,
        newFeaturesNotificationsEnabled: s.newFeaturesNotificationsEnabled,
        dailyGoalHours: s.dailyGoalHours,
        preferredStudyTime: s.preferredStudyTime,
        defaultFocusMinutes: s.defaultFocusMinutes,
        defaultBreakMinutes: s.defaultBreakMinutes,
      }),
    },
  ),
);
