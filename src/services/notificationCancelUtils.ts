import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';

import { NOTIFICATION_APP_KEY } from '@/lib/notificationConstants';

const LEGACY_ASYNC_KEYS = [
  'examready:daily-reminder-notification-id',
  'examready:motivational-quote-notification-id',
  'examready:streak-risk-notification-id',
] as const;

export async function cancelAllExamReadyScheduledNotifications(): Promise<void> {
  const pending = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    pending.map(async (p) => {
      const data = p.content.data as Record<string, unknown> | undefined;
      if (data?.app === NOTIFICATION_APP_KEY) {
        await Notifications.cancelScheduledNotificationAsync(p.identifier);
      }
    }),
  );
  await Promise.all(
    LEGACY_ASYNC_KEYS.map(async (k) => {
      const id = await AsyncStorage.getItem(k);
      if (id) {
        await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
        await AsyncStorage.removeItem(k);
      }
    }),
  );
}
