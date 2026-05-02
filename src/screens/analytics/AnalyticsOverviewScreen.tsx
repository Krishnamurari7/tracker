import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { BarChart, LineChart, PieChart } from 'react-native-chart-kit';
import { LinearGradient } from 'expo-linear-gradient';
import { Lock, Plus, TrendingDown, TrendingUp } from 'lucide-react-native';

import { navigateToPremiumUpgrade, navigateToStudyLog } from '@/navigation/navigationRef';
import type { AnalyticsStackParamList } from '@/navigation/types';
import type { AnalyticsTimeRange } from '@/services/analyticsOverviewService';
import { useAnalyticsStore } from '@/stores/analyticsStore';
import { useAuthStore } from '@/stores/authStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAppTheme } from '@/theme/ThemeProvider';

const RANGE_TABS: { key: AnalyticsTimeRange; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'week', label: 'This Week' },
  { key: 'month', label: 'This Month' },
  { key: 'all', label: 'All Time' },
];

const PREMIUM_CARDS: {
  title: string;
  description: string;
  route: keyof import('@/navigation/types').AnalyticsStackParamList;
}[] = [
  {
    title: 'Hour-by-Hour Heatmap',
    description: 'See your strongest study hours through the day.',
    route: 'FocusAnalytics',
  },
  {
    title: 'Focus Analytics',
    description: 'Hourly peaks, session depth, pauses, and deep work ratio.',
    route: 'FocusAnalytics',
  },
  {
    title: 'Subject Health Report',
    description: 'Balance and gaps across subjects.',
    route: 'SubjectHealth',
  },
  {
    title: 'Predictions',
    description: 'Forecast syllabus completion and daily hours to the exam.',
    route: 'Predictions',
  },
  { title: 'Export reports', description: 'Weekly/monthly PDF, email, and shareable images.', route: 'ExportReport' },
];

function comparisonLabel(range: AnalyticsTimeRange): string {
  switch (range) {
    case 'today':
      return 'vs yesterday';
    case 'week':
      return 'vs last week';
    case 'month':
      return 'vs last month';
    default:
      return 'vs prior period';
  }
}

export function AnalyticsOverviewScreen() {
  const { colors, typography, spacing } = useAppTheme();
  const navigation = useNavigation<NativeStackNavigationProp<AnalyticsStackParamList>>();
  const userId = useAuthStore((s) => s.user?.id);
  const dailyGoalHours = useAuthStore((s) => s.user?.daily_goal_hours ?? 2);
  const streakDays = useAuthStore((s) => s.user?.streak_count ?? 0);
  const isPremium = useSubscriptionStore((s) => s.isPremium);

  const [range, setRange] = useState<AnalyticsTimeRange>('week');
  const [pieDetail, setPieDetail] = useState<string | null>(null);
  const [selectedSliceIx, setSelectedSliceIx] = useState<number | null>(null);

  useEffect(() => {
    setPieDetail(null);
    setSelectedSliceIx(null);
  }, [range]);

  const overviewByRange = useAnalyticsStore((s) => s.overviewByRange);
  const overviewLoading = useAnalyticsStore((s) => s.overviewLoading);
  const overviewError = useAnalyticsStore((s) => s.overviewError);
  const loadAnalyticsOverview = useAnalyticsStore((s) => s.loadAnalyticsOverview);

  const data = overviewByRange[range];
  const chartWidth = Math.max(280, Dimensions.get('window').width - spacing.lg * 2);

  const load = useCallback(
    async (force?: boolean) => {
      if (!userId) return;
      await loadAnalyticsOverview(userId, range, dailyGoalHours, { force });
    },
    [userId, range, dailyGoalHours, loadAnalyticsOverview],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable onPress={() => navigateToStudyLog()} hitSlop={12} accessibilityLabel="Log study session">
          <Plus size={22} color={colors.text} />
        </Pressable>
      ),
    });
  }, [colors.text, navigation]);

  const chartConfig = useMemo(
    () => ({
      backgroundGradientFrom: colors.card,
      backgroundGradientTo: colors.card,
      backgroundGradientFromOpacity: 1,
      backgroundGradientToOpacity: 1,
      decimalPlaces: 1,
      color: (opacity = 1) => `rgba(108, 99, 255, ${opacity})`,
      labelColor: () => colors.textMuted,
      strokeWidth: 2,
      propsForDots: { r: '4', stroke: colors.primary, strokeWidth: '2' },
      fillShadowGradient: colors.primary,
      fillShadowGradientOpacity: 0.35,
      fillShadowGradientTo: colors.primary,
      fillShadowGradientToOpacity: 0.05,
      propsForBackgroundLines: {
        stroke: colors.border,
        strokeDasharray: '0',
      },
    }),
    [colors],
  );

  const targetHours = Math.max(data?.dailyTargetHours ?? dailyGoalHours, 0);

  const lineData = useMemo(() => {
    if (!data?.chartBuckets.length) {
      return { labels: ['—'], datasets: [{ data: [0] }] };
    }
    const labels = data.chartBuckets.map((b) => b.label);
    const hours = data.chartBuckets.map((b) => Number(b.hours.toFixed(2)));
    const cap = Math.max(targetHours, ...hours, 0.5);
    const padded = hours.map((h) => Math.min(h, cap));
    const targetLine = padded.map(() => Number(targetHours.toFixed(2)));
    return {
      labels,
      datasets: [
        {
          data: padded,
          color: (opacity = 1) => `rgba(108, 99, 255, ${opacity})`,
        },
        {
          data: targetLine,
          color: (opacity = 1) => `rgba(107, 114, 128, ${opacity})`,
          strokeWidth: 2,
          strokeDashArray: [6, 6],
          withDots: false,
        },
      ],
    };
  }, [data?.chartBuckets, targetHours]);

  const barData = useMemo(() => {
    if (!data?.chartBuckets.length) {
      return { labels: ['—'], datasets: [{ data: [0] }] };
    }
    return {
      labels: data.chartBuckets.map((b) => b.label),
      datasets: [{ data: data.chartBuckets.map((b) => Number(b.hours.toFixed(2))) }],
    };
  }, [data?.chartBuckets]);

  const pieData = useMemo(() => {
    if (!data?.subjectSlices.length) return [];
    return data.subjectSlices.map((s) => ({
      name: s.subject,
      minutes: Math.max(s.minutes, 0.0001),
      color: s.color,
      legendFontColor: colors.textMuted,
      legendFontSize: 11,
    }));
  }, [data?.subjectSlices, colors.textMuted]);

  const totalHours = data ? data.totalMinutes / 60 : 0;
  const prevHours = data ? data.prevPeriodMinutes / 60 : 0;
  const deltaHours = totalHours - prevHours;
  const comparisonPositive = deltaHours >= 0;
  const avgFocusScoreLabel = useMemo(() => {
    if (!data?.avgFocusScore && data?.avgFocusScore !== 0) return '—';
    return `${Math.round(data.avgFocusScore)}`;
  }, [data?.avgFocusScore]);

  const weekTrendText = useMemo(() => {
    const pct = data?.weekOverWeekPct;
    if (pct == null) return 'Keep logging study time to see your weekly trend.';
    if (pct === 0) return 'You studied about the same as last week.';
    if (pct > 0) return `You studied ${pct}% more this week!`;
    return `You studied ${Math.abs(pct)}% less this week.`;
  }, [data?.weekOverWeekPct]);

  const sparkData = useMemo(() => {
    const pts = data?.sparklineHours ?? [];
    if (!pts.length) return { labels: ['', '', '', '', '', '', ''], datasets: [{ data: [0, 0, 0, 0, 0, 0, 0] }] };
    return {
      labels: ['', '', '', '', '', '', ''],
      datasets: [{ data: pts.map((p) => Number(p.toFixed(2))) }],
    };
  }, [data?.sparklineHours]);

  if (!userId) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background, padding: spacing.lg }]}>
        <Text style={{ color: colors.text, fontSize: typography.size.md, textAlign: 'center' }}>
          Sign in to see your study analytics.
        </Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl }}
      refreshControl={<RefreshControl refreshing={overviewLoading && !!data} onRefresh={() => void load(true)} />}
    >
      <Text style={[styles.screenTitle, { color: colors.text, fontSize: typography.size.md }]}>Study analytics</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: spacing.md }}>
        <View style={[styles.tabRow, { gap: spacing.xs }]}>
          {RANGE_TABS.map((t) => {
            const on = t.key === range;
            return (
              <Pressable
                key={t.key}
                onPress={() => setRange(t.key)}
                style={[
                  styles.tab,
                  {
                    backgroundColor: on ? colors.primary : colors.card,
                    borderColor: on ? colors.primary : colors.border,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.sm,
                  },
                ]}
              >
                <Text
                  style={{
                    color: on ? '#FFFFFF' : colors.text,
                    fontWeight: '600',
                    fontSize: typography.size.sm,
                  }}
                >
                  {t.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {overviewLoading && !data ? (
        <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : null}

      {overviewError && !data ? (
        <Text style={{ color: colors.danger, marginTop: spacing.md }}>{overviewError}</Text>
      ) : null}

      {data ? (
        <>
          <LinearGradient
            colors={['rgba(108, 99, 255, 0.2)', colors.card]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.card,
              {
                marginTop: spacing.lg,
                borderColor: colors.border,
                padding: spacing.md,
              },
            ]}
          >
            <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, fontWeight: '600' }}>
              Study time
            </Text>
            <Text style={{ color: colors.text, fontSize: 28, fontWeight: '800', marginTop: spacing.xs }}>
              {totalHours.toFixed(1)} hrs
            </Text>
            <View style={[styles.row, { marginTop: spacing.sm }]}>
              {prevHours > 0 || totalHours > 0 ? (
                <>
                  {comparisonPositive ? (
                    <TrendingUp size={18} color={colors.success} />
                  ) : (
                    <TrendingDown size={18} color={colors.danger} />
                  )}
                  <Text
                    style={{
                      color: comparisonPositive ? colors.success : colors.danger,
                      fontWeight: '600',
                      marginLeft: 6,
                      fontSize: typography.size.sm,
                    }}
                  >
                    {comparisonPositive ? '+' : ''}
                    {deltaHours.toFixed(1)} hrs {comparisonLabel(range)}
                  </Text>
                </>
              ) : (
                <Text style={{ color: colors.textMuted, fontSize: typography.size.sm }}>No comparison yet</Text>
              )}
            </View>
            <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.xs }}>
              Daily average: {(data.dailyAvgHours ?? 0).toFixed(1)} hrs
            </Text>
          </LinearGradient>

          <View
            style={[
              styles.card,
              { marginTop: spacing.md, borderColor: colors.border, backgroundColor: colors.card, padding: spacing.md },
            ]}
          >
            <Text style={{ color: colors.text, fontWeight: '700', marginBottom: spacing.sm }}>Study hours</Text>
            <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, marginBottom: spacing.sm }}>
              Dashed line: daily target ({targetHours}h)
            </Text>
            {data.chartBuckets.length <= 1 ? (
              <BarChart
                data={barData}
                width={chartWidth}
                height={200}
                yAxisLabel=""
                yAxisSuffix="h"
                chartConfig={chartConfig}
                fromZero
                style={{ borderRadius: 12, marginLeft: -8 }}
              />
            ) : (
              <LineChart
                data={lineData}
                width={chartWidth}
                height={220}
                yAxisLabel=""
                yAxisSuffix="h"
                chartConfig={chartConfig}
                bezier
                style={{ borderRadius: 12, marginLeft: -8 }}
              />
            )}
          </View>

          <View
            style={[
              styles.card,
              { marginTop: spacing.md, borderColor: colors.border, backgroundColor: colors.card, padding: spacing.md },
            ]}
          >
            <Text style={{ color: colors.text, fontWeight: '700', marginBottom: spacing.sm }}>Subject distribution</Text>
            {pieData.length ? (
              <>
                <PieChart
                  data={pieData}
                  accessor="minutes"
                  width={chartWidth}
                  height={200}
                  chartConfig={chartConfig}
                  backgroundColor="transparent"
                  paddingLeft="0"
                  hasLegend={false}
                  absolute
                />
                <View style={{ marginTop: spacing.md, gap: spacing.xs }}>
                  {data.subjectSlices.map((s, ix) => {
                    const totalM = data.subjectSlices.reduce((acc, x) => acc + x.minutes, 0);
                    const pct = totalM > 0 ? Math.round((s.minutes / totalM) * 100) : 0;
                    const selected = selectedSliceIx === ix;
                    return (
                      <Pressable
                        key={s.subject}
                        onPress={() => {
                          setSelectedSliceIx(ix);
                          setPieDetail(`${s.subject}: ${s.hours.toFixed(1)} hrs (${pct}% of study time)`);
                        }}
                        style={[
                          styles.legendRow,
                          {
                            borderColor: selected ? colors.primary : colors.border,
                            backgroundColor: selected ? 'rgba(108, 99, 255, 0.08)' : 'transparent',
                          },
                        ]}
                      >
                        <View style={[styles.swatch, { backgroundColor: s.color }]} />
                        <Text style={{ color: colors.text, flex: 1, fontWeight: '600' }}>{s.subject}</Text>
                        <Text style={{ color: colors.textMuted }}>{s.hours.toFixed(1)}h</Text>
                      </Pressable>
                    );
                  })}
                </View>
                {pieDetail ? (
                  <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.sm }}>
                    {pieDetail}
                  </Text>
                ) : (
                  <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, marginTop: spacing.sm }}>
                    Tap a subject for details.
                  </Text>
                )}
              </>
            ) : (
              <Text style={{ color: colors.textMuted }}>No subject data in this range.</Text>
            )}
          </View>

          <View style={[styles.grid, { marginTop: spacing.md, gap: spacing.sm }]}>
            <View style={[styles.statCell, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={styles.statLabel}>Total sessions</Text>
              <Text style={[styles.statValue, { color: colors.text }]}>{data.totalFocusSessions}</Text>
            </View>
            <View style={[styles.statCell, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={styles.statLabel}>Average focus score</Text>
              <Text style={[styles.statValue, { color: colors.text }]}>{avgFocusScoreLabel}</Text>
            </View>
            <View style={[styles.statCell, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={styles.statLabel}>Best day</Text>
              <Text style={[styles.statValue, { color: colors.text }]}>
                {data.bestDayLabel === '—' ? '—' : `${data.bestDayLabel} - ${data.bestDayHours.toFixed(1)}h`}
              </Text>
            </View>
            <View style={[styles.statCell, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={styles.statLabel}>Current streak</Text>
              <Text style={[styles.statValue, { color: colors.text }]}>
                {'\u{1F525}'} {streakDays} days
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.card,
              { marginTop: spacing.md, borderColor: colors.border, backgroundColor: colors.card, padding: spacing.md },
            ]}
          >
            <Text style={{ color: colors.text, fontWeight: '700' }}>Weekly trend</Text>
            <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.xs }}>
              {weekTrendText}
            </Text>
            <LineChart
              data={sparkData}
              width={chartWidth}
              height={90}
              yAxisLabel=""
              yAxisSuffix=""
              withDots={false}
              withInnerLines={false}
              withOuterLines={false}
              withVerticalLabels={false}
              chartConfig={{
                ...chartConfig,
                strokeWidth: 2,
              }}
              bezier
              style={{ marginTop: spacing.sm, marginLeft: -8, borderRadius: 8 }}
            />
          </View>

          <View style={{ marginTop: spacing.lg }}>
            <Text style={{ color: colors.text, fontWeight: '700', marginBottom: spacing.sm }}>
              {isPremium ? 'Deep analytics' : 'Premium analytics'}
            </Text>
            {PREMIUM_CARDS.map((c) => (
              <Pressable
                key={c.title}
                onPress={() => {
                  if (!isPremium) {
                    navigateToPremiumUpgrade();
                    return;
                  }
                  navigation.navigate(c.route);
                }}
                style={[
                  styles.lockCard,
                  { borderColor: colors.border, backgroundColor: colors.card, marginBottom: spacing.sm },
                ]}
              >
                {isPremium ? null : <Lock size={20} color={colors.textMuted} />}
                <View style={{ flex: 1, marginLeft: isPremium ? 0 : spacing.sm }}>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>{c.title}</Text>
                  <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: 4 }}>
                    {c.description}
                  </Text>
                  <Text style={{ color: colors.primary, fontWeight: '700', marginTop: spacing.xs }}>
                    {isPremium ? 'Open' : 'Preview · Premium'}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  screenTitle: { fontWeight: '800' },
  tabRow: { flexDirection: 'row', alignItems: 'center' },
  tab: { borderRadius: 999, borderWidth: 1 },
  card: { borderRadius: 16, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  statCell: {
    width: '48%',
    flexGrow: 1,
    minWidth: '45%',
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
  },
  statLabel: { color: '#6B7280', fontSize: 12, fontWeight: '600' },
  statValue: { marginTop: 6, fontSize: 18, fontWeight: '800' },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  swatch: { width: 12, height: 12, borderRadius: 4 },
  lockCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
});
