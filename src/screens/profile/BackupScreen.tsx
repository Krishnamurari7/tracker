import { formatDistanceToNow } from 'date-fns';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Toast from 'react-native-toast-message';

import enMessages from '@/i18n/en.json';
import hiMessages from '@/i18n/hi.json';
import { getMessages } from '@/i18n';
import { getIsOnline, subscribeNetworkStatus } from '@/lib/networkState';
import type { ProfileStackParamList } from '@/navigation/types';
import {
  backupLocalStoresToCloud,
  clearNonAuthLocalCache,
  exportFullUserDataFromSupabase,
  exportUserDataCsv,
  restoreLocalStoresFromCloud,
} from '@/services/dataSyncService';
import { flushOfflineMutationQueue } from '@/services/offlineQueueSyncService';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useSyncStore } from '@/stores/syncStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';

type Messages = typeof enMessages;

export function BackupScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList>>();
  const { colors, typography, spacing } = useAppTheme();
  const language = useSettingsStore((s) => s.language);
  const messages = useMemo(() => getMessages(enMessages, hiMessages, language) as Messages, [language]);

  const user = useAuthStore((s) => s.user);
  const isPremium = useSubscriptionStore((s) => s.isPremium);
  const checkSubscription = useSubscriptionStore((s) => s.checkSubscription);

  const lastSyncedAt = useSyncStore((s) => s.lastSyncedAt);
  const syncStatus = useSyncStore((s) => s.syncStatus);
  const syncError = useSyncStore((s) => s.syncError);
  const queued = useSyncStore((s) => s.mutationQueue.length);

  const [online, setOnline] = useState(() => getIsOnline());
  const [busy, setBusy] = useState<'backup' | 'restore' | 'export' | 'sync' | null>(null);

  useEffect(() => subscribeNetworkStatus(setOnline), []);

  useEffect(() => {
    void checkSubscription();
  }, [checkSubscription]);

  useLayoutEffect(() => {
    navigation.setOptions({ title: messages.backup.title });
  }, [navigation, messages.backup.title]);

  const lastSyncedLabel = useMemo(() => {
    if (!lastSyncedAt) return messages.backup.never;
    try {
      return formatDistanceToNow(lastSyncedAt, { addSuffix: true });
    } catch {
      return messages.backup.never;
    }
  }, [lastSyncedAt, messages.backup.never]);

  const statusLabel = useMemo(() => {
    if (syncStatus === 'syncing') return messages.backup.statusSyncing;
    if (syncStatus === 'error') return messages.backup.statusError;
    if (syncStatus === 'synced') return messages.backup.statusSynced;
    return messages.backup.statusIdle;
  }, [messages.backup, syncStatus]);

  const onSyncNow = useCallback(async () => {
    if (!user?.id) {
      Toast.show({ type: 'info', text1: messages.backup.signInRequired });
      return;
    }
    if (!online) {
      Toast.show({ type: 'info', text1: messages.backup.offlineBanner });
      return;
    }
    setBusy('sync');
    const r = await flushOfflineMutationQueue();
    setBusy(null);
    if (r.success) Toast.show({ type: 'success', text1: messages.backup.statusSynced });
    else Toast.show({ type: 'error', text1: r.error || messages.backup.syncFailed });
  }, [online, user?.id, messages.backup]);

  return (
    <ScrollView
      contentContainerStyle={[styles.scroll, { padding: spacing.lg, paddingBottom: spacing.xl * 2 }]}
      style={{ backgroundColor: colors.background }}
    >
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.labelMuted, { color: colors.textMuted, fontSize: typography.size.sm }]}>
          {messages.backup.lastSynced}
        </Text>
        <Text style={[styles.value, { color: colors.text, fontSize: typography.size.lg, fontWeight: '700' }]}>
          {lastSyncedLabel}
        </Text>

        <View style={styles.rowStatus}>
          <View style={[styles.dot, { backgroundColor: syncStatus === 'error' ? '#ef4444' : colors.primary }]} />
          <Text style={{ color: colors.text, fontWeight: '600' }}>{statusLabel}</Text>
        </View>
        {syncError ? (
          <Text style={{ color: '#ef4444', marginTop: 8, fontSize: typography.size.sm }}>{syncError}</Text>
        ) : null}
        {queued > 0 ? (
          <Text style={{ color: colors.textMuted, marginTop: 8, fontSize: typography.size.sm }}>
            {messages.backup.queued.replace('{{n}}', String(queued))}
          </Text>
        ) : null}

        <Text style={[styles.hint, { color: colors.textMuted, marginTop: spacing.md, fontSize: typography.size.sm }]}>
          {messages.backup.autoSyncHint}
        </Text>

        <Pressable
          onPress={() => void onSyncNow()}
          disabled={busy !== null || !online}
          style={[
            styles.primaryBtn,
            { backgroundColor: colors.primary, opacity: busy !== null || !online ? 0.5 : 1, marginTop: spacing.md },
          ]}
        >
          <Text style={styles.primaryBtnText}>{busy === 'sync' ? messages.common.loading : messages.backup.syncNow}</Text>
        </Pressable>
      </View>

      {isPremium ? (
        <Text style={[styles.hint, { color: colors.textMuted, marginTop: spacing.md, fontSize: typography.size.sm }]}>
          {messages.backup.premiumRealtime}
        </Text>
      ) : null}

      <Text style={[styles.sectionTitle, { color: colors.textMuted, marginTop: spacing.lg }]}>
        {messages.backup.exportFull}
      </Text>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, gap: spacing.sm }]}>
        <Text style={{ color: colors.textMuted, fontSize: typography.size.sm }}>{messages.backup.exportFullHint}</Text>
        <Pressable
          onPress={() => {
            if (!user?.id) {
              Toast.show({ type: 'info', text1: messages.backup.signInRequired });
              return;
            }
            setBusy('export');
            void exportFullUserDataFromSupabase().then((r) => {
              setBusy(null);
              if (!r.success) Toast.show({ type: 'error', text1: r.error });
              else Toast.show({ type: 'success', text1: messages.backup.exportDone });
            });
          }}
          disabled={busy !== null}
          style={[styles.secondaryBtn, { borderColor: colors.primary, opacity: busy !== null ? 0.5 : 1 }]}
        >
          <Text style={{ color: colors.primary, fontWeight: '700' }}>{messages.backup.exportFull}</Text>
        </Pressable>
      </View>

      <Text style={[styles.sectionTitle, { color: colors.textMuted, marginTop: spacing.lg }]}>
        {messages.backup.advancedTitle}
      </Text>
      <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginBottom: spacing.sm }}>
        {messages.backup.advancedHint}
      </Text>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, gap: spacing.sm }]}>
        <Pressable
          onPress={() => {
            if (!user?.id) {
              Toast.show({ type: 'info', text1: messages.settings.notSignedIn });
              return;
            }
            setBusy('backup');
            void backupLocalStoresToCloud().then((r) => {
              setBusy(null);
              if (r.success) Toast.show({ type: 'success', text1: messages.settings.backupDone });
              else Toast.show({ type: 'error', text1: r.error });
            });
          }}
          disabled={busy !== null}
          style={[styles.secondaryBtn, { borderColor: colors.border, opacity: busy !== null ? 0.5 : 1 }]}
        >
          <Text style={{ color: colors.text, fontWeight: '600' }}>
            {busy === 'backup' ? messages.common.loading : messages.settings.backupCloud}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => {
            if (!user?.id) {
              Toast.show({ type: 'info', text1: messages.settings.notSignedIn });
              return;
            }
            setBusy('restore');
            void restoreLocalStoresFromCloud().then((r) => {
              setBusy(null);
              if (r.success) Toast.show({ type: 'success', text1: messages.settings.restoreDone });
              else Toast.show({ type: 'error', text1: r.error });
            });
          }}
          disabled={busy !== null}
          style={[styles.secondaryBtn, { borderColor: colors.border, opacity: busy !== null ? 0.5 : 1 }]}
        >
          <Text style={{ color: colors.text, fontWeight: '600' }}>
            {busy === 'restore' ? messages.common.loading : messages.settings.restoreData}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => {
            void exportUserDataCsv().then((r) => {
              if (!r.success) Toast.show({ type: 'error', text1: r.error });
            });
          }}
          style={[styles.secondaryBtn, { borderColor: colors.border }]}
        >
          <Text style={{ color: colors.text, fontWeight: '600' }}>{messages.settings.exportCsv}</Text>
        </Pressable>
        <Pressable
          onPress={() => {
            Alert.alert(messages.settings.clearCache, messages.settings.clearCacheConfirm, [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Clear',
                style: 'destructive',
                onPress: () => {
                  void clearNonAuthLocalCache().then((r) => {
                    if (r.success) Toast.show({ type: 'success', text1: messages.settings.cacheCleared });
                    else Toast.show({ type: 'error', text1: r.error });
                  });
                },
              },
            ]);
          }}
          style={[styles.secondaryBtn, { borderColor: '#ef444433' }]}
        >
          <Text style={{ color: '#ef4444', fontWeight: '600' }}>{messages.settings.clearCache}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { flexGrow: 1 },
  card: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
  },
  labelMuted: { marginBottom: 4 },
  value: {},
  rowStatus: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  hint: { lineHeight: 20 },
  sectionTitle: { fontWeight: '700', fontSize: 13, textTransform: 'uppercase', letterSpacing: 0.6 },
  primaryBtn: {
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  secondaryBtn: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
});
