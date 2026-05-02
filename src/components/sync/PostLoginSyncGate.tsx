import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/hooks/useAuth';
import { markInitialCloudPullDone, needsInitialCloudPull } from '@/lib/initialSyncFlag';
import enMessages from '@/i18n/en.json';
import hiMessages from '@/i18n/hi.json';
import { getMessages } from '@/i18n';
import { runFullSync } from '@/services/offlineQueueSyncService';
import { useSettingsStore } from '@/stores/settingsStore';
import { useAppTheme } from '@/theme/ThemeProvider';

type Phase = 'idle' | 'syncing';
const POST_LOGIN_SYNC_TIMEOUT_MS = 20_000;

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const id = setTimeout(() => reject(new Error('Post-login sync timed out')), timeoutMs);
    promise
      .then((value) => {
        clearTimeout(id);
        resolve(value);
      })
      .catch((err) => {
        clearTimeout(id);
        reject(err);
      });
  });
}

export function PostLoginSyncGate({ children }: { children: React.ReactNode }) {
  const { profile, isAuthenticated, isLoading } = useAuth();
  const { colors, typography } = useAppTheme();
  const language = useSettingsStore((s) => s.language);
  const messages = getMessages(enMessages, hiMessages, language);
  const [phase, setPhase] = useState<Phase>('idle');
  const attemptedUserRef = useRef<string | null>(null);
  const inFlightRef = useRef(false);

  useEffect(() => {
    if (!isAuthenticated || isLoading || !profile?.id || profile.is_banned) {
      return;
    }
    if (attemptedUserRef.current === profile.id || inFlightRef.current) {
      return;
    }

    attemptedUserRef.current = profile.id;
    inFlightRef.current = true;
    let cancelled = false;

    void (async () => {
      try {
        const need = await needsInitialCloudPull(profile.id);
        if (!need || cancelled) return;
        setPhase('syncing');

        const result = await withTimeout(runFullSync(), POST_LOGIN_SYNC_TIMEOUT_MS);
        if (result.success) {
          await markInitialCloudPullDone(profile.id);
        }
      } catch (error) {
        console.warn('[PostLoginSyncGate] initial sync failed', error);
      } finally {
        inFlightRef.current = false;
        if (!cancelled) setPhase('idle');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, isLoading, profile?.id, profile?.is_banned]);

  if (phase === 'syncing') {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={[styles.title, { color: colors.text, fontSize: typography.size.lg }]}>{messages.backup.postLoginTitle}</Text>
      </View>
    );
  }

  return <>{children}</>;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 16,
  },
  title: {
    fontWeight: '600',
    textAlign: 'center',
  },
});
