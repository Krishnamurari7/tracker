import DateTimePicker from '@react-native-community/datetimepicker';
import Slider from '@react-native-community/slider';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Constants from 'expo-constants';
import { Lock } from 'lucide-react-native';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import Toast from 'react-native-toast-message';

import { CONTACT_EMAIL } from '@/lib/constants';
import { isAdRewardActive } from '@/lib/adRewardStorage';
import {
  backupLocalStoresToCloud,
  clearNonAuthLocalCache,
  exportFullUserDataFromSupabase,
  exportUserDataCsv,
  restoreLocalStoresFromCloud,
} from '@/services/dataSyncService';
import enMessages from '@/i18n/en.json';
import hiMessages from '@/i18n/hi.json';
import { getMessages } from '@/i18n';
import type { ProfileStackParamList } from '@/navigation/types';
import { showRewardedForPerk } from '@/services/rewardedAdService';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore, type PreferredStudyPeriod } from '@/stores/settingsStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAppTheme, type ThemePreference } from '@/theme/ThemeProvider';

import appPackage from '../../../package.json';

type Messages = typeof enMessages;

const FOCUS_OPTS = [15, 25, 50] as const;
const BREAK_OPTS = [3, 5, 10] as const;
const STUDY_SLOTS: PreferredStudyPeriod[] = ['morning', 'afternoon', 'evening', 'night'];

const OSS_KEYS = [
  'expo',
  'react',
  'react-native',
  '@supabase/supabase-js',
  '@react-navigation/native',
  'zustand',
  'lucide-react-native',
  'expo-notifications',
  'date-fns',
] as const;

function reminderToDate(reminderTime: string): Date {
  const [h, m] = reminderTime.split(':').map((x) => Number(x.trim()));
  const d = new Date();
  d.setHours(Number.isFinite(h) ? h : 8, Number.isFinite(m) ? m : 0, 0, 0);
  return d;
}

function SectionTitle({ label, colors }: { label: string; colors: { textMuted: string } }) {
  return <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>{label}</Text>;
}

function NumberChipRow({
  options,
  value,
  onChange,
  formatLabel,
  colors,
}: {
  options: readonly number[];
  value: number;
  onChange: (n: number) => void;
  formatLabel: (n: number) => string;
  colors: { card: string; border: string; text: string; primary: string };
}) {
  return (
    <View style={styles.chipRow}>
      {options.map((n) => {
        const active = value === n;
        return (
          <Pressable
            key={n}
            onPress={() => onChange(n)}
            style={[
              styles.chip,
              {
                borderColor: active ? colors.primary : colors.border,
                backgroundColor: active ? `${colors.primary}22` : colors.card,
              },
            ]}
          >
            <Text style={[styles.chipLabel, { color: colors.text }]}>{formatLabel(n)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function ChipRow<T extends string>({
  options,
  value,
  onChange,
  labelOf,
  colors,
  disabled,
  lockedKey,
  onLockedPress,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  labelOf: (v: T) => string;
  colors: { card: string; border: string; text: string; primary: string };
  disabled?: boolean;
  lockedKey?: T;
  onLockedPress?: (v: T) => void;
}) {
  return (
    <View style={styles.chipRow}>
      {options.map((opt) => {
        const active = value === opt;
        const locked = lockedKey === opt;
        return (
          <Pressable
            key={opt}
            disabled={disabled && !locked}
            onPress={() => {
              if (locked && onLockedPress) {
                onLockedPress(opt);
                return;
              }
              if (!disabled) onChange(opt);
            }}
            style={[
              styles.chip,
              {
                borderColor: active ? colors.primary : colors.border,
                backgroundColor: active ? `${colors.primary}22` : colors.card,
                opacity: disabled && !active ? 0.45 : 1,
              },
            ]}
          >
            {locked ? <Lock size={12} color={colors.text} style={{ marginRight: 4 }} /> : null}
            <Text style={[styles.chipLabel, { color: colors.text }]}>{labelOf(opt)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SettingsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList>>();
  const { colors, typography, spacing, setPreference } = useAppTheme();
  const language = useSettingsStore((s) => s.language);
  const themePreference = useSettingsStore((s) => s.themePreference);
  const notificationsEnabled = useSettingsStore((s) => s.notificationsEnabled);
  const studyRemindersEnabled = useSettingsStore((s) => s.studyRemindersEnabled);
  const reminderTime = useSettingsStore((s) => s.reminderTime);
  const examRemindersEnabled = useSettingsStore((s) => s.examRemindersEnabled);
  const examReminderDays = useSettingsStore((s) => s.examReminderDays);
  const streakRemindersEnabled = useSettingsStore((s) => s.streakRemindersEnabled);
  const motivationalQuotesEnabled = useSettingsStore((s) => s.motivationalQuotesEnabled);
  const newFeaturesNotificationsEnabled = useSettingsStore((s) => s.newFeaturesNotificationsEnabled);
  const dailyGoalHours = useSettingsStore((s) => s.dailyGoalHours);
  const preferredStudyTime = useSettingsStore((s) => s.preferredStudyTime);
  const defaultFocusMinutes = useSettingsStore((s) => s.defaultFocusMinutes);
  const defaultBreakMinutes = useSettingsStore((s) => s.defaultBreakMinutes);
  const saving = useSettingsStore((s) => s.loading.saving);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const hydrateFromProfile = useSettingsStore((s) => s.hydrateFromProfile);

  const user = useAuthStore((s) => s.user);
  const currentPlan = useSubscriptionStore((s) => s.currentPlan);
  const isPremium = useSubscriptionStore((s) => s.isPremium);
  const checkSubscription = useSubscriptionStore((s) => s.checkSubscription);

  const messages = useMemo(() => getMessages(enMessages, hiMessages, language) as Messages, [language]);

  const [showTimePicker, setShowTimePicker] = useState(false);
  const [licensesOpen, setLicensesOpen] = useState(false);
  const [darkUnlockActive, setDarkUnlockActive] = useState(false);
  const [dataActionBusy, setDataActionBusy] = useState<
    'backup' | 'restore' | 'export_json' | 'export_csv' | 'clear_cache' | null
  >(null);

  useLayoutEffect(() => {
    navigation.setOptions({ title: messages.settings.title });
  }, [navigation, messages.settings.title]);

  useEffect(() => {
    void checkSubscription();
    hydrateFromProfile();
  }, [checkSubscription, hydrateFromProfile]);

  useFocusEffect(
    useCallback(() => {
      void isAdRewardActive('dark_theme').then(setDarkUnlockActive);
    }, []),
  );

  const planLabel = useMemo(() => {
    if (currentPlan === 'premium') return messages.settings.planPremium;
    if (currentPlan === 'pro') return messages.settings.planPro;
    return messages.settings.planFree;
  }, [currentPlan, messages.settings]);

  const expiryLabel = useMemo(() => {
    if (!user?.plan_expiry) return '—';
    try {
      return new Date(user.plan_expiry).toLocaleDateString(language === 'hi' ? 'hi-IN' : 'en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return user.plan_expiry;
    }
  }, [language, user?.plan_expiry]);

  const slotLabel = useCallback(
    (s: PreferredStudyPeriod) => {
      const m = messages.settings;
      if (s === 'morning') return m.slotMorning;
      if (s === 'afternoon') return m.slotAfternoon;
      if (s === 'evening') return m.slotEvening;
      return m.slotNight;
    },
    [messages.settings],
  );

  const themeLabel = useCallback(
    (t: ThemePreference) => {
      const m = messages.settings;
      if (t === 'light') return m.themeLight;
      if (t === 'dark') return m.themeDark;
      return m.themeSystem;
    },
    [messages.settings],
  );

  const onThemeSelect = useCallback(
    (t: ThemePreference) => {
      if (t === 'dark' && !isPremium && !darkUnlockActive) {
        Alert.alert(
          messages.settings.theme,
          'Watch a short video to unlock dark mode for 24 hours, or upgrade for full access.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Watch ad',
              onPress: () =>
                void (async () => {
                  const ok = await showRewardedForPerk('dark_theme');
                  if (ok) {
                    setDarkUnlockActive(true);
                    setPreference('dark');
                    const r = await updateSettings({ themePreference: 'dark' });
                    if (!r.success) {
                      Toast.show({ type: 'error', text1: messages.settings.saveFailed, text2: r.error });
                    }
                    return;
                  }
                  Toast.show({ type: 'error', text1: 'Ad not available', text2: 'Try again in a moment.' });
                })(),
            },
            {
              text: messages.settings.planPremium,
              onPress: () => navigation.navigate('Subscription'),
            },
          ],
        );
        return;
      }
      setPreference(t);
      void updateSettings({ themePreference: t }).then((r) => {
        if (!r.success) Toast.show({ type: 'error', text1: messages.settings.saveFailed, text2: r.error });
      });
    },
    [darkUnlockActive, isPremium, messages.settings, navigation, setPreference, updateSettings],
  );

  const ossBody = useMemo(() => {
    const deps = appPackage.dependencies as Record<string, string>;
    return OSS_KEYS.map((k) => `${k} — ${deps[k] ?? '—'}`).join('\n');
  }, []);

  const appVersion = Constants.expoConfig?.version ?? appPackage.version ?? '1.0.0';

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: spacing.md,
          paddingBottom: spacing.xxl,
          paddingTop: spacing.sm,
          gap: spacing.md,
        }}
      >
        {saving ? (
          <View style={styles.savingRow}>
            <ActivityIndicator color={colors.primary} />
            <Text style={{ color: colors.textMuted, marginLeft: 8 }}>{messages.common.loading}</Text>
          </View>
        ) : null}

        <View>
          <SectionTitle label={messages.settings.general} colors={colors} />
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>{messages.settings.language}</Text>
            <ChipRow
              options={['en', 'hi'] as const}
              value={language}
              onChange={(v) => {
                void updateSettings({ language: v }).then((r) => {
                  if (!r.success) Toast.show({ type: 'error', text1: messages.settings.saveFailed, text2: r.error });
                });
              }}
              labelOf={(v) => (v === 'en' ? messages.settings.english : messages.settings.hindi)}
              colors={colors}
            />
            <Text style={[styles.rowLabel, { color: colors.text, marginTop: spacing.md }]}>{messages.settings.theme}</Text>
            <ChipRow
              options={['light', 'dark', 'system'] as const}
              value={themePreference}
              onChange={onThemeSelect}
              labelOf={themeLabel}
              colors={colors}
              lockedKey={!isPremium && !darkUnlockActive ? 'dark' : undefined}
              onLockedPress={() => onThemeSelect('dark')}
            />
          </View>
        </View>

        <View>
          <SectionTitle label={messages.settings.notifications} colors={colors} />
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.switchRow}>
              <Text style={[styles.rowLabel, { color: colors.text, flex: 1 }]}>{messages.settings.notificationsMaster}</Text>
              <Switch
                value={notificationsEnabled}
                onValueChange={(v) => {
                  void updateSettings({ notificationsEnabled: v });
                }}
                trackColor={{ false: colors.border, true: `${colors.primary}88` }}
                thumbColor={notificationsEnabled ? colors.primary : '#f4f3f4'}
              />
            </View>
            <View style={[styles.switchRow, { marginTop: spacing.sm, opacity: notificationsEnabled ? 1 : 0.45 }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowLabel, { color: colors.text }]}>{messages.settings.studyReminders}</Text>
                <Pressable
                  onPress={() => notificationsEnabled && studyRemindersEnabled && setShowTimePicker(true)}
                  disabled={!notificationsEnabled || !studyRemindersEnabled}
                >
                  <Text style={{ color: colors.primary, fontWeight: '600', marginTop: 4 }}>
                    {messages.settings.reminderTime}: {reminderTime}
                  </Text>
                </Pressable>
              </View>
              <Switch
                value={studyRemindersEnabled}
                disabled={!notificationsEnabled}
                onValueChange={(v) => {
                  void updateSettings({ studyRemindersEnabled: v });
                }}
                trackColor={{ false: colors.border, true: `${colors.primary}88` }}
                thumbColor={studyRemindersEnabled ? colors.primary : '#f4f3f4'}
              />
            </View>
            {showTimePicker ? (
              <View>
                <DateTimePicker
                  value={reminderToDate(reminderTime)}
                  mode="time"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  onChange={(e, date) => {
                    if (Platform.OS === 'android') setShowTimePicker(false);
                    if (e.type === 'dismissed' || !date) return;
                    const hh = String(date.getHours()).padStart(2, '0');
                    const mm = String(date.getMinutes()).padStart(2, '0');
                    void updateSettings({ reminderTime: `${hh}:${mm}` });
                  }}
                />
                {Platform.OS === 'ios' ? (
                  <Pressable onPress={() => setShowTimePicker(false)} style={{ marginTop: 8 }}>
                    <Text style={{ color: colors.primary, fontWeight: '700' }}>Done</Text>
                  </Pressable>
                ) : null}
              </View>
            ) : null}
            <View style={[styles.switchRow, { marginTop: spacing.sm, opacity: notificationsEnabled ? 1 : 0.45 }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowLabel, { color: colors.text }]}>{messages.settings.examReminders}</Text>
                <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: 4 }}>
                  {messages.settings.examRemindersHint} ({examReminderDays.join(', ')}d)
                </Text>
              </View>
              <Switch
                value={examRemindersEnabled}
                disabled={!notificationsEnabled}
                onValueChange={(v) => {
                  void updateSettings({ examRemindersEnabled: v });
                }}
                trackColor={{ false: colors.border, true: `${colors.primary}88` }}
                thumbColor={examRemindersEnabled ? colors.primary : '#f4f3f4'}
              />
            </View>
            <View style={[styles.switchRow, { marginTop: spacing.sm, opacity: notificationsEnabled ? 1 : 0.45 }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowLabel, { color: colors.text }]}>{messages.settings.streakReminders}</Text>
                <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: 4 }}>
                  {messages.settings.streakRemindersHint}
                </Text>
              </View>
              <Switch
                value={streakRemindersEnabled}
                disabled={!notificationsEnabled}
                onValueChange={(v) => {
                  void updateSettings({ streakRemindersEnabled: v });
                }}
                trackColor={{ false: colors.border, true: `${colors.primary}88` }}
                thumbColor={streakRemindersEnabled ? colors.primary : '#f4f3f4'}
              />
            </View>
            <View style={[styles.switchRow, { marginTop: spacing.sm, opacity: notificationsEnabled ? 1 : 0.45 }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.rowLabel, { color: colors.text }]}>{messages.settings.motivationalQuotes}</Text>
                <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: 4 }}>
                  {messages.settings.motivationalQuotesHint}
                </Text>
              </View>
              <Switch
                value={motivationalQuotesEnabled}
                disabled={!notificationsEnabled}
                onValueChange={(v) => {
                  void updateSettings({ motivationalQuotesEnabled: v });
                }}
                trackColor={{ false: colors.border, true: `${colors.primary}88` }}
                thumbColor={motivationalQuotesEnabled ? colors.primary : '#f4f3f4'}
              />
            </View>
            <View style={[styles.switchRow, { marginTop: spacing.sm, opacity: notificationsEnabled ? 1 : 0.45 }]}>
              <Text style={[styles.rowLabel, { color: colors.text, flex: 1 }]}>{messages.settings.newFeatures}</Text>
              <Switch
                value={newFeaturesNotificationsEnabled}
                disabled={!notificationsEnabled}
                onValueChange={(v) => {
                  void updateSettings({ newFeaturesNotificationsEnabled: v });
                }}
                trackColor={{ false: colors.border, true: `${colors.primary}88` }}
                thumbColor={newFeaturesNotificationsEnabled ? colors.primary : '#f4f3f4'}
              />
            </View>
          </View>
        </View>

        <View>
          <SectionTitle label={messages.settings.studyPrefs} colors={colors} />
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.rowLabel, { color: colors.text }]}>{messages.settings.dailyGoal}</Text>
            <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 22 }}>{dailyGoalHours}h</Text>
            <Slider
              style={{ width: '100%', height: 44, marginTop: 4 }}
              minimumValue={1}
              maximumValue={12}
              step={1}
              value={dailyGoalHours}
              onSlidingComplete={(v) => {
                void updateSettings({ dailyGoalHours: Math.round(v) });
              }}
              minimumTrackTintColor={colors.primary}
              maximumTrackTintColor={colors.border}
              thumbTintColor={colors.primary}
            />
            <Text style={[styles.rowLabel, { color: colors.text, marginTop: spacing.md }]}>{messages.settings.preferredTime}</Text>
            <ChipRow
              options={STUDY_SLOTS}
              value={preferredStudyTime}
              onChange={(v) => {
                void updateSettings({ preferredStudyTime: v });
              }}
              labelOf={slotLabel}
              colors={colors}
            />
            <Text style={[styles.rowLabel, { color: colors.text, marginTop: spacing.md }]}>{messages.settings.focusDuration}</Text>
            <NumberChipRow
              options={FOCUS_OPTS}
              value={defaultFocusMinutes}
              onChange={(n) => {
                void updateSettings({ defaultFocusMinutes: n });
              }}
              formatLabel={(n) => messages.settings.minutes.replace('{{n}}', String(n))}
              colors={colors}
            />
            <Text style={[styles.rowLabel, { color: colors.text, marginTop: spacing.md }]}>{messages.settings.breakDuration}</Text>
            <NumberChipRow
              options={BREAK_OPTS}
              value={defaultBreakMinutes}
              onChange={(n) => {
                void updateSettings({ defaultBreakMinutes: n });
              }}
              formatLabel={(n) => messages.settings.minutes.replace('{{n}}', String(n))}
              colors={colors}
            />
          </View>
        </View>

        <View>
          <SectionTitle label={messages.settings.dataBackup} colors={colors} />
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, gap: spacing.sm }]}>
            <ActionButton
              label={dataActionBusy === 'backup' ? messages.common.loading : messages.settings.backupCloud}
              colors={colors}
              disabled={dataActionBusy != null}
              onPress={() => {
                if (!user?.id) {
                  Toast.show({ type: 'info', text1: messages.settings.notSignedIn });
                  return;
                }
                setDataActionBusy('backup');
                void backupLocalStoresToCloud().then((r) => {
                  setDataActionBusy(null);
                  if (r.success) {
                    Toast.show({ type: 'success', text1: messages.settings.backupDone });
                  } else {
                    Toast.show({ type: 'error', text1: r.error });
                  }
                });
              }}
            />
            <ActionButton
              label={dataActionBusy === 'restore' ? messages.common.loading : messages.settings.restoreData}
              colors={colors}
              disabled={dataActionBusy != null}
              onPress={() => {
                if (!user?.id) {
                  Toast.show({ type: 'info', text1: messages.settings.notSignedIn });
                  return;
                }
                setDataActionBusy('restore');
                void restoreLocalStoresFromCloud().then((r) => {
                  setDataActionBusy(null);
                  if (r.success) {
                    Toast.show({ type: 'success', text1: messages.settings.restoreDone });
                  } else {
                    Toast.show({ type: 'error', text1: r.error });
                  }
                });
              }}
            />
            <ActionButton
              label={dataActionBusy === 'export_json' ? messages.common.loading : messages.backup.exportFull}
              colors={colors}
              disabled={dataActionBusy != null}
              onPress={() => {
                if (!user?.id) {
                  Toast.show({ type: 'info', text1: messages.settings.notSignedIn });
                  return;
                }
                setDataActionBusy('export_json');
                void exportFullUserDataFromSupabase().then((r) => {
                  setDataActionBusy(null);
                  if (r.success) {
                    Toast.show({ type: 'success', text1: messages.backup.exportDone });
                  } else {
                    Toast.show({ type: 'error', text1: r.error });
                  }
                });
              }}
            />
            <ActionButton
              label={dataActionBusy === 'export_csv' ? messages.common.loading : messages.settings.exportCsv}
              colors={colors}
              disabled={dataActionBusy != null}
              onPress={() => {
                setDataActionBusy('export_csv');
                void exportUserDataCsv().then((r) => {
                  setDataActionBusy(null);
                  if (r.success) {
                    Toast.show({ type: 'success', text1: messages.settings.exportCsv });
                  } else {
                    Toast.show({ type: 'error', text1: r.error });
                  }
                });
              }}
            />
            <ActionButton
              label={messages.settings.clearCache}
              colors={colors}
              disabled={dataActionBusy != null}
              danger
              onPress={() => {
                Alert.alert(messages.settings.clearCache, messages.settings.clearCacheConfirm, [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Clear',
                    style: 'destructive',
                    onPress: () => {
                      setDataActionBusy('clear_cache');
                      void clearNonAuthLocalCache().then((r) => {
                        setDataActionBusy(null);
                        if (r.success) {
                          Toast.show({ type: 'success', text1: messages.settings.cacheCleared });
                        } else {
                          Toast.show({ type: 'error', text1: r.error });
                        }
                      });
                    },
                  },
                ]);
              }}
            />
            <ActionButton
              label={messages.settings.backupSyncScreen}
              colors={colors}
              disabled={dataActionBusy != null}
              onPress={() => navigation.navigate('Backup')}
            />
            <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, lineHeight: 20 }}>
              {messages.backup.autoSyncHint}
            </Text>
          </View>
        </View>

        <View>
          <SectionTitle label={messages.settings.subscription} colors={colors} />
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={{ color: colors.textMuted, fontSize: typography.size.sm }}>{messages.settings.currentPlan}</Text>
            <Text style={[styles.rowLabel, { color: colors.text, marginTop: 4 }]}>{planLabel}</Text>
            {isPremium ? (
              <>
                <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.sm }}>
                  {messages.settings.expiry}
                </Text>
                <Text style={{ color: colors.text, fontWeight: '600' }}>{expiryLabel}</Text>
              </>
            ) : null}
            <ActionButton
              label={messages.settings.manageSub}
              colors={colors}
              onPress={() => navigation.navigate('Subscription')}
            />
          </View>
        </View>

        <View>
          <SectionTitle label={messages.settings.about} colors={colors} />
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border, gap: spacing.sm }]}>
            <Text style={{ color: colors.text }}>
              {messages.settings.version}: {appVersion}
            </Text>
            <ActionButton label={messages.settings.licenses} colors={colors} onPress={() => setLicensesOpen(true)} />
            <ActionButton
              label={messages.settings.contact}
              colors={colors}
              onPress={() => {
                void Linking.openURL(`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('ExamReady')}`);
              }}
            />
          </View>
        </View>
      </ScrollView>

      <Modal visible={licensesOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>{messages.settings.licenses}</Text>
            <ScrollView style={{ maxHeight: 360 }}>
              <Text style={{ color: colors.textMuted, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', fontSize: 12 }}>
                {ossBody}
              </Text>
            </ScrollView>
            <Pressable
              onPress={() => setLicensesOpen(false)}
              style={[styles.modalClose, { backgroundColor: colors.primary }]}
            >
              <Text style={{ color: '#fff', fontWeight: '700' }}>OK</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function ActionButton({
  label,
  colors,
  onPress,
  disabled,
  danger,
}: {
  label: string;
  colors: { card: string; border: string; text: string; danger: string; primary: string };
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.actionBtn,
        {
          borderColor: danger ? colors.danger : colors.border,
          backgroundColor: colors.card,
          opacity: pressed || disabled ? 0.75 : 1,
        },
      ]}
    >
      <Text style={{ color: danger ? colors.danger : colors.primary, fontWeight: '700', textAlign: 'center' }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
 },
  rowLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  savingRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionBtn: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: '#000000aa',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  modalClose: {
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
});
