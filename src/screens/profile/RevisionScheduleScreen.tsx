import { useFocusEffect } from '@react-navigation/native';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isToday,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { Check, ChevronLeft, ChevronRight, Crown, Lock } from 'lucide-react-native';
import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import { taskSubjectColor } from '@/components/tasks/taskSubjectColor';
import { supabase } from '@/lib/supabase';
import { navigateToPremiumUpgrade } from '@/navigation/navigationRef';
import {
  computeRevisionStats,
  fetchRevisionScheduleForUser,
  filterTodaysRevisionPanel,
  formatFriendlyDate,
  formatScheduleDate,
  groupUpcomingByDay,
  isRevisionOverdue,
  postponeRevisionToTomorrow,
  revisionSubtitle,
  revisionsOnDate,
  setRevisionCompleted,
  sortTodaysPanel,
} from '@/services/revisionScheduleService';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { RevisionSchedule } from '@/types/database.types';

function StatChip({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  const { colors, typography, spacing } = useAppTheme();
  return (
    <View
      style={[
        styles.statChip,
        {
          borderColor: highlight ? '#DC2626' : colors.border,
          backgroundColor: colors.card,
          padding: spacing.sm,
        },
      ]}
    >
      <Text style={[styles.statValue, { color: highlight ? '#DC2626' : colors.text }]}>{value}</Text>
      <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, marginTop: 4 }}>{label}</Text>
    </View>
  );
}

function PremiumLocked() {
  const { colors, typography, spacing } = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.lockedRoot, { paddingTop: insets.top + spacing.lg, backgroundColor: colors.background }]}>
      <View style={[styles.lockedCard, { backgroundColor: colors.card, borderColor: colors.border, padding: spacing.lg }]}>
        <Crown size={40} color="#F59E0B" />
        <Lock size={22} color={colors.textMuted} style={{ position: 'absolute', top: spacing.md, right: spacing.md }} />
        <Text style={[styles.lockedTitle, { color: colors.text, fontSize: typography.size.xl, marginTop: spacing.md }]}>
          Smart Revision Schedule
        </Text>
        <Text
          style={{
            color: colors.textMuted,
            fontSize: typography.size.sm,
            textAlign: 'center',
            marginTop: spacing.sm,
          }}
        >
          Spaced repetition based on the Ebbinghaus curve — unlock with Premium.
        </Text>
        <View style={{ marginTop: spacing.lg, width: '100%' }}>
          <Button title="Upgrade to unlock" onPress={navigateToPremiumUpgrade} />
        </View>
      </View>
    </View>
  );
}

export function RevisionScheduleScreen() {
  const { colors, typography, spacing } = useAppTheme();
  const insets = useSafeAreaInsets();
  const isPremium = useSubscriptionStore((s) => s.isPremium);
  const checkSubscription = useSubscriptionStore((s) => s.checkSubscription);

  const [userId, setUserId] = useState<string | null>(null);
  const [rows, setRows] = useState<RevisionSchedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [viewMonth, setViewMonth] = useState(() => startOfMonth(new Date()));
  const [selectedDate, setSelectedDate] = useState(() => formatScheduleDate(new Date()));
  const [busyIds, setBusyIds] = useState<Set<string>>(() => new Set());

  const load = useCallback(async () => {
    if (!userId) return;
    const data = await fetchRevisionScheduleForUser(userId);
    setRows(data);
  }, [userId]);

  useFocusEffect(
    useCallback(() => {
      void checkSubscription();
    }, [checkSubscription]),
  );

  React.useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, []);

  React.useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    setLoading(true);
    void (async () => {
      try {
        const data = await fetchRevisionScheduleForUser(userId);
        if (!cancelled) setRows(data);
      } catch (e) {
        if (!cancelled) {
          Toast.show({
            type: 'error',
            text1: 'Could not load revisions',
            text2: e instanceof Error ? e.message : 'Try again',
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await load();
    } catch (e) {
      Toast.show({
        type: 'error',
        text1: 'Refresh failed',
        text2: e instanceof Error ? e.message : 'Try again',
      });
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  const stats = useMemo(() => computeRevisionStats(rows, startOfDay(new Date())), [rows]);

  const todaysPanel = useMemo(() => {
    const t = startOfDay(new Date());
    const list = filterTodaysRevisionPanel(rows, t);
    return [...list].sort((a, b) => sortTodaysPanel(a, b, t));
  }, [rows]);

  const upcoming = useMemo(() => groupUpcomingByDay(rows, startOfDay(new Date()), 7), [rows]);

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(viewMonth);
    const monthEnd = endOfMonth(viewMonth);
    const start = startOfWeek(monthStart, { weekStartsOn: 0 });
    const end = endOfWeek(monthEnd, { weekStartsOn: 0 });
    return eachDayOfInterval({ start, end });
  }, [viewMonth]);

  const selectedDayRows = useMemo(() => revisionsOnDate(rows, selectedDate), [rows, selectedDate]);

  const subjectDotsForDay = useCallback(
    (iso: string) => {
      const dayRows = revisionsOnDate(rows, iso).filter((r) => !r.completed);
      const subjects = [...new Set(dayRows.map((r) => r.subject))].slice(0, 4);
      return subjects;
    },
    [rows],
  );

  const setBusy = (id: string, on: boolean) => {
    setBusyIds((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const onToggleDone = async (row: RevisionSchedule) => {
    if (!userId) return;
    setBusy(row.id, true);
    try {
      await setRevisionCompleted({ userId, row, completed: !row.completed });
      await load();
    } catch (e) {
      Toast.show({
        type: 'error',
        text1: 'Could not update',
        text2: e instanceof Error ? e.message : 'Try again',
      });
    } finally {
      setBusy(row.id, false);
    }
  };

  const onPostpone = async (row: RevisionSchedule) => {
    if (!userId || row.completed) return;
    setBusy(row.id, true);
    try {
      await postponeRevisionToTomorrow({ userId, row });
      await load();
      Toast.show({ type: 'success', text1: 'Moved to tomorrow' });
    } catch (e) {
      Toast.show({
        type: 'error',
        text1: 'Could not postpone',
        text2: e instanceof Error ? e.message : 'Try again',
      });
    } finally {
      setBusy(row.id, false);
    }
  };

  if (!isPremium) {
    return <PremiumLocked />;
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: insets.bottom + spacing.xl,
        }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        <Text style={{ color: colors.text, fontSize: typography.size.xl, fontWeight: '800' }}>
          Smart Revision Schedule 🔄
        </Text>
        <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.xs }}>
          Based on the Ebbinghaus Forgetting Curve
        </Text>

        <View style={[styles.statsRow, { marginTop: spacing.lg, gap: spacing.sm }]}>
          <StatChip label="Done (all time)" value={String(stats.completedTotal)} />
          <StatChip label="Day streak" value={String(stats.streak)} />
          <StatChip label="Overdue" value={String(stats.overdueCount)} highlight={stats.overdueCount > 0} />
        </View>

        {loading ? (
          <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.primary} />
        ) : (
          <>
            <Text style={[styles.sectionTitle, { color: colors.text, marginTop: spacing.lg }]}>
              Today&apos;s Revisions
            </Text>
            {todaysPanel.length === 0 ? (
              <Text style={{ color: colors.textMuted, marginTop: spacing.sm }}>Nothing due today. Great work.</Text>
            ) : (
              <View style={{ marginTop: spacing.sm, gap: spacing.sm }}>
                {todaysPanel.map((row) => {
                  const dot = taskSubjectColor(row.subject);
                  const overdue = isRevisionOverdue(row, startOfDay(new Date()));
                  const busy = busyIds.has(row.id);
                  return (
                    <View
                      key={row.id}
                      style={[
                        styles.card,
                        {
                          borderColor: overdue ? '#FCA5A5' : colors.border,
                          backgroundColor: colors.card,
                          padding: spacing.md,
                        },
                      ]}
                    >
                      <View style={styles.cardTop}>
                        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <View style={[styles.subjectDot, { backgroundColor: dot }]} />
                          <View style={{ flex: 1 }}>
                            <Text style={{ color: colors.text, fontWeight: '700' }}>{row.chapter_name}</Text>
                            <Text style={{ color: colors.textMuted, fontSize: typography.size.sm }}>{row.subject}</Text>
                          </View>
                        </View>
                        {overdue ? (
                          <View style={styles.overdueBadge}>
                            <Text style={styles.overdueBadgeText}>OVERDUE</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: 6 }}>
                        Revision {row.revision_number} of 5
                      </Text>
                      <Text style={{ color: colors.primary, fontSize: typography.size.sm, marginTop: 4, fontWeight: '600' }}>
                        {revisionSubtitle(row.revision_number)}
                      </Text>
                      <View style={[styles.actionsRow, { marginTop: spacing.md }]}>
                        <Pressable
                          onPress={() => void onToggleDone(row)}
                          disabled={busy}
                          style={[
                            styles.checkbox,
                            {
                              borderColor: row.completed ? '#10B981' : colors.border,
                              backgroundColor: row.completed ? '#10B98122' : 'transparent',
                            },
                          ]}
                        >
                          {row.completed ? <Check size={18} color="#10B981" /> : null}
                        </Pressable>
                        <Text style={{ flex: 1, color: colors.textMuted, fontSize: typography.size.sm }}>
                          {row.completed ? 'Completed' : 'Mark done'}
                        </Text>
                        {!row.completed ? (
                          <Pressable
                            onPress={() => void onPostpone(row)}
                            disabled={busy}
                            style={[styles.postponeBtn, { borderColor: colors.border }]}
                          >
                            <Text style={{ color: colors.text, fontWeight: '600', fontSize: typography.size.sm }}>
                              Postpone
                            </Text>
                          </Pressable>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            <Text style={[styles.sectionTitle, { color: colors.text, marginTop: spacing.xl }]}>Calendar</Text>
            <View style={[styles.calHeader, { marginTop: spacing.sm }]}>
              <Pressable onPress={() => setViewMonth((m) => subMonths(m, 1))} hitSlop={8}>
                <ChevronLeft size={22} color={colors.text} />
              </Pressable>
              <Text style={{ color: colors.text, fontWeight: '700', fontSize: typography.size.md }}>
                {format(viewMonth, 'MMMM yyyy')}
              </Text>
              <Pressable onPress={() => setViewMonth((m) => addMonths(m, 1))} hitSlop={8}>
                <ChevronRight size={22} color={colors.text} />
              </Pressable>
            </View>
            <View style={styles.weekdayRow}>
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                <Text key={`${d}-${i}`} style={[styles.weekdayCell, { color: colors.textMuted }]}>
                  {d}
                </Text>
              ))}
            </View>
            <View style={styles.calGrid}>
              {calendarDays.map((day) => {
                const iso = formatScheduleDate(day);
                const inMonth = isSameMonth(day, viewMonth);
                const selected = iso === selectedDate;
                const subjects = subjectDotsForDay(iso);
                return (
                  <Pressable
                    key={iso}
                    onPress={() => setSelectedDate(iso)}
                    style={[
                      styles.dayCell,
                      {
                        borderColor: selected ? colors.primary : 'transparent',
                        opacity: inMonth ? 1 : 0.35,
                        backgroundColor: selected ? `${colors.primary}18` : 'transparent',
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: isToday(day) ? colors.primary : colors.text,
                        fontWeight: isToday(day) ? '800' : '600',
                        fontSize: typography.size.sm,
                      }}
                    >
                      {format(day, 'd')}
                    </Text>
                    <View style={styles.dotsRow}>
                      {subjects.map((sub) => (
                        <View
                          key={sub}
                          style={[styles.miniDot, { backgroundColor: taskSubjectColor(sub) }]}
                        />
                      ))}
                    </View>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.sectionTitle, { color: colors.text, marginTop: spacing.lg }]}>
              {formatFriendlyDate(selectedDate)}
            </Text>
            {selectedDayRows.length === 0 ? (
              <Text style={{ color: colors.textMuted, marginTop: spacing.sm }}>No revisions this day.</Text>
            ) : (
              <View style={{ marginTop: spacing.sm, gap: spacing.xs }}>
                {selectedDayRows.map((row) => {
                  const overdue = isRevisionOverdue(row, startOfDay(new Date()));
                  const dot = taskSubjectColor(row.subject);
                  return (
                    <View
                      key={row.id}
                      style={[
                        styles.miniCard,
                        { borderColor: colors.border, backgroundColor: colors.card, padding: spacing.sm },
                      ]}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View style={[styles.subjectDot, { backgroundColor: dot }]} />
                        <View style={{ flex: 1 }}>
                          <Text style={{ color: colors.text, fontWeight: '600' }}>{row.chapter_name}</Text>
                          <Text style={{ color: colors.textMuted, fontSize: 12 }}>{row.subject}</Text>
                        </View>
                        {row.completed ? <Check size={16} color="#10B981" /> : null}
                        {overdue && !row.completed ? (
                          <View style={styles.overdueBadge}>
                            <Text style={styles.overdueBadgeText}>OVERDUE</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 4 }}>
                        {revisionSubtitle(row.revision_number)}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}

            <Text style={[styles.sectionTitle, { color: colors.text, marginTop: spacing.xl }]}>Upcoming (7 days)</Text>
            <View style={{ marginTop: spacing.sm, gap: spacing.xs }}>
              {upcoming.map((g) => (
                <View
                  key={g.date}
                  style={[
                    styles.upcomingRow,
                    { borderColor: colors.border, backgroundColor: colors.card, padding: spacing.md },
                  ]}
                >
                  <Text style={{ color: colors.text, fontWeight: '600' }}>{formatFriendlyDate(g.date)}</Text>
                  <Text style={{ color: colors.textMuted }}>
                    {g.count === 0 ? 'No revisions' : `${g.count} chapter${g.count === 1 ? '' : 's'}`}
                  </Text>
                </View>
              ))}
            </View>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  lockedRoot: { flex: 1, paddingHorizontal: 24, justifyContent: 'center' },
  lockedCard: {
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
  },
  lockedTitle: { fontWeight: '800', textAlign: 'center' },
  statsRow: { flexDirection: 'row' },
  statChip: { flex: 1, borderRadius: 12, borderWidth: 1 },
  statValue: { fontWeight: '800', fontSize: 18 },
  sectionTitle: { fontWeight: '800', fontSize: 16 },
  card: { borderRadius: 14, borderWidth: 1 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  subjectDot: { width: 10, height: 10, borderRadius: 5 },
  overdueBadge: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  overdueBadgeText: { color: '#B91C1C', fontSize: 10, fontWeight: '800' },
  actionsRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  checkbox: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  postponeBtn: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
  },
  calHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  weekdayRow: { flexDirection: 'row', marginTop: 8 },
  weekdayCell: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600' },
  calGrid: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4 },
  dayCell: {
    width: `${100 / 7}%`,
    aspectRatio: 1,
    maxHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    borderWidth: 2,
    paddingVertical: 4,
  },
  dotsRow: { flexDirection: 'row', gap: 2, marginTop: 2 },
  miniDot: { width: 5, height: 5, borderRadius: 2.5 },
  miniCard: { borderRadius: 12, borderWidth: 1 },
  upcomingRow: {
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
