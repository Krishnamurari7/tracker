import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';

import { supabase } from '@/lib/supabase';
import { ensureNotificationChannels } from '@/services/notificationChannels';
import { cancelAllExamReadyScheduledNotifications } from '@/services/notificationCancelUtils';
import { rescheduleAll, shouldSkipLocalNotificationScheduling } from '@/services/notificationSchedulingService';
import { useAuthStore } from '@/stores/authStore';

const FIRST_PRIMING_KEY = 'examready:notif-first-priming-v1';

function isExpoGoAndroid(): boolean {
  if (Platform.OS !== 'android') return false;
  if (Constants.appOwnership === 'expo') return true;
  if (Constants.executionEnvironment === 'storeClient') return true;
  return Constants.expoGoConfig != null;
}

export type NotificationScheduleResult =
  | { success: true; notificationId: string }
  | { success: false; reason: 'permission_denied' | 'schedule_failed'; error?: string };

/** Foreground presentation (banner / sound / badge). */
export function configureNotificationPresentation(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: true,
    }),
  });
}

/**
 * One-time contextual prompt before the OS permission sheet.
 * Message: daily study reminders context.
 */
export async function runFirstLaunchNotificationPriming(): Promise<void> {
  const done = await AsyncStorage.getItem(FIRST_PRIMING_KEY);
  if (done === 'true') return;

  await new Promise<void>((resolve) => {
    Alert.alert(
      'Stay on track',
      "We'll remind you to study daily.",
      [
        { text: 'Not now', style: 'cancel', onPress: () => resolve() },
        { text: 'Allow reminders', onPress: () => resolve() },
      ],
      { cancelable: true, onDismiss: () => resolve() },
    );
  });

  await AsyncStorage.setItem(FIRST_PRIMING_KEY, 'true');
  const cur = await Notifications.getPermissionsAsync();
  if (cur.status !== 'granted') {
    await Notifications.requestPermissionsAsync();
  }
}

/** Registers for Expo push and persists token on `profiles.fcm_token`. */
export async function registerPushTokenWithSupabase(userId: string): Promise<void> {
  try {
    // Expo Go Android (SDK 53+) does not support remote push tokens.
    if (isExpoGoAndroid()) return;
    const perm = await Notifications.getPermissionsAsync();
    if (perm.status !== 'granted') return;

    const projectId =
      (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ??
      Constants.easConfig?.projectId;

    const tokenRes =
      projectId != null && String(projectId).length > 0
        ? await Notifications.getExpoPushTokenAsync({ projectId: String(projectId) })
        : await Notifications.getExpoPushTokenAsync();

    const token = tokenRes.data;
    if (!token) return;

    const { error } = await supabase.from('profiles').update({ fcm_token: token }).eq('id', userId);
    if (error) return;
    await useAuthStore.getState().refreshSession();
  } catch {
    /* Simulator, missing EAS project, or push unavailable */
  }
}

export async function cancelDailyStudyReminder(): Promise<void> {
  await rescheduleAll();
}

export async function cancelAllScheduledExamReadyNotifications(): Promise<void> {
  await cancelAllExamReadyScheduledNotifications();
}

export async function scheduleMotivationalQuote(_enabled: boolean): Promise<void> {
  void _enabled;
  await rescheduleAll();
}

export async function scheduleStreakRiskReminder(_enabled: boolean): Promise<void> {
  void _enabled;
  await rescheduleAll();
}

/**
 * Ensures OS permission then rebuilds all local notifications from settings + Supabase.
 * Call after `useSettingsStore` already reflects the latest `reminderTime`.
 */
export async function scheduleFirstDailyReminder(
  reminderTime: string,
  _preferredSlots: string[],
): Promise<NotificationScheduleResult> {
  void _preferredSlots;
  void reminderTime;

  if (shouldSkipLocalNotificationScheduling()) {
    return {
      success: false,
      reason: 'schedule_failed',
      error: 'Local reminders need a development build on Android (Expo Go does not support them).',
    };
  }

  await ensureNotificationChannels();

  const perm = await Notifications.getPermissionsAsync();
  if (perm.status !== 'granted') {
    const req = await Notifications.requestPermissionsAsync();
    if (req.status !== 'granted') {
      return { success: false, reason: 'permission_denied' };
    }
  }

  try {
    await rescheduleAll();
    return { success: true, notificationId: 'reschedule' };
  } catch (e) {
    return {
      success: false,
      reason: 'schedule_failed',
      error: e instanceof Error ? e.message : 'Failed to schedule',
    };
  }
}
