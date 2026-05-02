import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BarChart, LineChart } from 'react-native-chart-kit';

import { PremiumAnalyticsGate } from '@/components/premium/PremiumAnalyticsGate';
import { isAdRewardActive } from '@/lib/adRewardStorage';
import { fetchFocusAnalytics, type FocusAnalyticsData } from '@/services/premiumAnalyticsService';
import { useAuthStore } from '@/stores/authStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAppTheme } from '@/theme/ThemeProvider';

export function FocusAnalyticsScreen() {
  const { colors, typography, spacing } = useAppTheme();
  const userId = useAuthStore((s) => s.user?.id);
  const isPremium = useSubscriptionStore((s) => s.isPremium);

  const [data, setData] = useState<FocusAnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [focusAnalyticsUnlocked, setFocusAnalyticsUnlocked] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void isAdRewardActive('focus_analytics').then(setFocusAnalyticsUnlocked);
    }, []),
  );

  const chartWidth = Math.max(280, Dimensions.get('window').width - spacing.lg * 2);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const d = await fetchFocusAnalytics(userId);
      setData(d);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load focus analytics');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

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
      fillShadowGradientOpacity: 0.3,
      propsForBackgroundLines: { stroke: colors.border, strokeDasharray: '0' },
    }),
    [colors],
  );

  const durationLine = useMemo(() => {
    if (!data) return { labels: ['—'], datasets: [{ data: [0] }] };
    const labels = data.avgSessionMinutesByDay.map((x) => x.label);
    const values = data.avgSessionMinutesByDay.map((x) => x.minutes);
    return { labels, datasets: [{ data: values.length ? values : [0] }] };
  }, [data]);

  const scoreLine = useMemo(() => {
    if (!data) return { labels: ['—'], datasets: [{ data: [0] }] };
    const labels = data.focusScoreByDay.map((x) => x.label);
    const values = data.focusScoreByDay.map((x) => (x.score == null ? 0 : x.score));
    return { labels, datasets: [{ data: values.length ? values : [0] }] };
  }, [data]);

  const hourBar = useMemo(() => {
    if (!data) return { labels: ['—'], datasets: [{ data: [0] }] };
    const labels = data.focusScoreByHour.map((x) => x.label);
    const values = data.focusScoreByHour.map((x) => x.avgScore);
    return { labels, datasets: [{ data: values }] };
  }, [data]);

  if (!userId) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.text }}>Sign in to see focus analytics.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl }}
      refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={() => void load()} />}
    >
      <Text style={{ color: colors.text, fontSize: typography.size.md, fontWeight: '800' }}>Focus analytics</Text>
      <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.xs }}>
        Depth, pauses, and session quality (last 28 days).
      </Text>

      {loading && !data ? (
        <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : null}
      {error ? <Text style={{ color: colors.danger, marginTop: spacing.md }}>{error}</Text> : null}

      {data ? (
        <PremiumAnalyticsGate
          isPremium={isPremium || focusAnalyticsUnlocked}
          subtitle="See session quality trends, hourly focus peaks, and deep work ratio."
        >
          <View
            style={[
              styles.card,
              { marginTop: spacing.lg, borderColor: colors.border, backgroundColor: colors.card, padding: spacing.md },
            ]}
          >
            <Text style={{ color: colors.text, fontWeight: '700' }}>Average session duration</Text>
            <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, marginTop: 4 }}>
              Minutes per completed focus session (daily average).
            </Text>
            <LineChart
              data={durationLine}
              width={chartWidth}
              height={220}
              yAxisLabel=""
              yAxisSuffix="m"
              chartConfig={chartConfig}
              bezier
              style={{ borderRadius: 12, marginTop: spacing.sm, marginLeft: -8 }}
            />
          </View>

          <View
            style={[
              styles.card,
              { marginTop: spacing.md, borderColor: colors.border, backgroundColor: colors.card, padding: spacing.md },
            ]}
          >
            <Text style={{ color: colors.text, fontWeight: '700' }}>Focus score over time</Text>
            <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, marginTop: 4 }}>
              Daily average focus score (0 on days with no scored sessions).
            </Text>
            <LineChart
              data={scoreLine}
              width={chartWidth}
              height={220}
              yAxisLabel=""
              yAxisSuffix=""
              chartConfig={chartConfig}
              bezier
              style={{ borderRadius: 12, marginTop: spacing.sm, marginLeft: -8 }}
            />
          </View>

          <View
            style={[
              styles.card,
              { marginTop: spacing.md, borderColor: colors.border, backgroundColor: colors.card, padding: spacing.md },
            ]}
          >
            <Text style={{ color: colors.text, fontWeight: '700' }}>Best focus time of day</Text>
            <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, marginTop: 4 }}>
              Average focus score by start hour (local time).
            </Text>
            <BarChart
              data={hourBar}
              width={chartWidth}
              height={220}
              yAxisLabel=""
              yAxisSuffix=""
              chartConfig={chartConfig}
              fromZero
              style={{ borderRadius: 12, marginTop: spacing.sm, marginLeft: -8 }}
            />
          </View>

          <View style={[styles.row, { marginTop: spacing.md, gap: spacing.sm }]}>
            <View style={[styles.stat, { borderColor: colors.border, backgroundColor: colors.card }]}>
              <Text style={styles.statLabel}>Avg pauses / session</Text>
              <Text style={[styles.statValue, { color: colors.text }]}>{data.avgPausesPerSession}</Text>
              <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 4 }}>Distraction analysis</Text>
            </View>
            <View style={[styles.stat, { borderColor: colors.border, backgroundColor: colors.card }]}>
              <Text style={styles.statLabel}>Deep work ratio</Text>
              <Text style={[styles.statValue, { color: colors.text }]}>
                {Math.round(data.deepWorkRatio * 100)}%
              </Text>
              <Text style={{ color: colors.textMuted, fontSize: 11, marginTop: 4 }}>
                Uninterrupted vs total time
              </Text>
            </View>
          </View>
          <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, marginTop: spacing.sm }}>
            Deep work counts minutes from sessions with zero pauses. Total focus time:{' '}
            {(data.totalFocusMinutes / 60).toFixed(1)}h across {data.sessionCount} sessions.
          </Text>
        </PremiumAnalyticsGate>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  card: { borderRadius: 16, borderWidth: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap' },
  stat: {
    flex: 1,
    minWidth:140,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  statLabel: { color: '#6B7280', fontSize: 12, fontWeight: '600' },
  statValue: { marginTop: 6, fontSize: 20, fontWeight: '800' },
});
