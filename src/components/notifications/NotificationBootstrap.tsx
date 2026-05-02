import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import * as Notifications from 'expo-notifications';

import { useAuth } from '@/hooks/useAuth';
import {
  attachNotificationInteractionListeners,
  handleNotificationResponse,
  refreshNotificationBadgeCount,
  syncPresentedNotificationsToInbox,
} from '@/services/notificationHandler';
import { ensureNotificationChannels } from '@/services/notificationChannels';
import {
  registerPushTokenWithSupabase,
  configureNotificationPresentation,
  runFirstLaunchNotificationPriming,
} from '@/services/notificationService';
import { rescheduleAll } from '@/services/notificationSchedulingService';

const RESCHEDULE_DEBOUNCE_KEY = 'examready:notif-last-reschedule-ms';

export function NotificationBootstrap() {
  const { isAuthenticated, profile } = useAuth();
  const uid = profile?.id;
  const listenersAttached = useRef(false);
  const appState = useRef(AppState.currentState);

  useEffect(() => {
    configureNotificationPresentation();
    void ensureNotificationChannels();
  }, []);

  useEffect(() => {
    void runFirstLaunchNotificationPriming();
  }, []);

  useEffect(() => {
    if (listenersAttached.current) return;
    listenersAttached.current = true;
    const detach = attachNotificationInteractionListeners();
    void syncPresentedNotificationsToInbox();
    void Notifications.getLastNotificationResponseAsync().then((r) => handleNotificationResponse(r));
    void refreshNotificationBadgeCount();
    return detach;
  }, []);

  useEffect(() => {
    if (!uid) return;
    void registerPushTokenWithSupabase(uid);
  }, [uid]);

  useEffect(() => {
    if (!isAuthenticated || !uid) return;

    const maybeReschedule = async (reason: 'auth' | 'appstate') => {
      if (reason === 'appstate') {
        const now = Date.now();
        const raw = await AsyncStorage.getItem(RESCHEDULE_DEBOUNCE_KEY);
        const last = raw ? Number(raw) : 0;
        if (now - last < 60_000) return;
        await AsyncStorage.setItem(RESCHEDULE_DEBOUNCE_KEY, String(now));
      }
      await rescheduleAll();
      await syncPresentedNotificationsToInbox();
      await refreshNotificationBadgeCount();
    };

    void maybeReschedule('auth');

    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (appState.current.match(/inactive|background/) && next === 'active') {
        void maybeReschedule('appstate');
      }
      appState.current = next;
    });
    return () => sub.remove();
  }, [isAuthenticated, uid]);

  return null;
}
