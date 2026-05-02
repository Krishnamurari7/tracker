import * as Notifications from 'expo-notifications';

import { NOTIFICATION_APP_KEY } from '@/lib/notificationConstants';
import {
  navigateToExamDetail,
  navigateToPlannerTab,
  navigateToProfileStackScreen,
  navigateToStudyLog,
  navigateToTaskDetail,
} from '@/navigation/navigationRef';
import { useNotificationInboxStore } from '@/stores/notificationInboxStore';

export function navigateFromNotificationData(raw: Record<string, unknown> | undefined): void {
  if (!raw || raw.app !== NOTIFICATION_APP_KEY) return;

  const target = typeof raw.target === 'string' ? raw.target : '';

  switch (target) {
    case 'planner': {
      const focusDate = typeof raw.focusDate === 'string' ? raw.focusDate : undefined;
      navigateToPlannerTab(focusDate ? { focusDate } : undefined);
      break;
    }
    case 'revision_schedule':
      navigateToProfileStackScreen('RevisionSchedule');
      break;
    case 'study_log':
      navigateToStudyLog();
      break;
    case 'exam_detail': {
      const examId = typeof raw.examId === 'string' ? raw.examId : '';
      if (examId) navigateToExamDetail(examId);
      break;
    }
    case 'task_detail': {
      const taskId = typeof raw.taskId === 'string' ? raw.taskId : '';
      if (taskId) navigateToTaskDetail(taskId);
      break;
    }
    case 'home':
    default:
      break;
  }
}

export async function refreshNotificationBadgeCount(): Promise<void> {
  try {
    const unread = useNotificationInboxStore.getState().unreadCount;
    await Notifications.setBadgeCountAsync(unread);
  } catch {
    /* ignore */
  }
}

export async function syncPresentedNotificationsToInbox(): Promise<void> {
  try {
    const presented = await Notifications.getPresentedNotificationsAsync();
    for (const n of presented) {
      const data = n.request.content.data as Record<string, unknown> | undefined;
      const target = typeof data?.target === 'string' ? data.target : undefined;
      useNotificationInboxStore.getState().upsertItem({
        id: n.request.identifier,
        title: n.request.content.title ?? 'Notification',
        body: n.request.content.body ?? '',
        createdAt: n.date ? new Date(n.date).toISOString() : new Date().toISOString(),
        unread: true,
        target,
      });
    }
  } catch {
    /* ignore */
  }
}

export async function handleNotificationResponse(
  response: Notifications.NotificationResponse | null | undefined,
): Promise<void> {
  if (!response) return;
  const n = response.notification;
  const id = n.request.identifier;
  const title = n.request.content.title ?? 'Notification';
  const body = n.request.content.body ?? '';
  const data = response.notification.request.content.data as Record<string, unknown> | undefined;
  const target = typeof data?.target === 'string' ? data.target : undefined;
  useNotificationInboxStore.getState().upsertItem({
    id,
    title,
    body,
    createdAt: n.date ? new Date(n.date).toISOString() : new Date().toISOString(),
    unread: false,
    target,
  });
  useNotificationInboxStore.getState().markRead(id);
  navigateFromNotificationData(data);
  await refreshNotificationBadgeCount();
}

export function attachNotificationInteractionListeners(): () => void {
  const received = Notifications.addNotificationReceivedListener((n) => {
    const id = n.request.identifier;
    const title = n.request.content.title ?? 'Notification';
    const body = n.request.content.body ?? '';
    const data = n.request.content.data as Record<string, unknown> | undefined;
    const target = typeof data?.target === 'string' ? data.target : undefined;
    useNotificationInboxStore.getState().upsertItem({
      id,
      title,
      body,
      createdAt: n.date ? new Date(n.date).toISOString() : new Date().toISOString(),
      unread: true,
      target,
    });
    void refreshNotificationBadgeCount();
  });
  const response = Notifications.addNotificationResponseReceivedListener((r) => {
    void handleNotificationResponse(r);
  });
  return () => {
    received.remove();
    response.remove();
  };
}
