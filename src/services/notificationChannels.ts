import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

import type { NotificationCategory } from '@/lib/notificationConstants';

const channelDefs: { id: NotificationCategory; name: string; description: string }[] = [
  { id: 'study_reminder', name: 'Study reminders', description: 'Daily study nudges' },
  { id: 'exam_countdown', name: 'Exam countdown', description: 'Milestones before your exam' },
  { id: 'streak_warning', name: 'Streak', description: 'Streak protection reminders' },
  { id: 'revision', name: 'Revision', description: 'Revision schedule' },
  { id: 'task', name: 'Tasks', description: 'Planner task alerts' },
  { id: 'motivation', name: 'Motivation', description: 'Quotes and encouragement' },
];

let channelsEnsured = false;

export async function ensureNotificationChannels(): Promise<void> {
  if (Platform.OS !== 'android' || channelsEnsured) return;
  for (const c of channelDefs) {
    await Notifications.setNotificationChannelAsync(c.id, {
      name: c.name,
      importance: Notifications.AndroidImportance.DEFAULT,
      description: c.description,
      vibrationPattern: [0, 250, 250, 250],
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    });
  }
  channelsEnsured = true;
}

export function androidChannelForCategory(category: NotificationCategory): string {
  return category;
}
