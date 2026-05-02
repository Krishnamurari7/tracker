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
import { LineChart } from 'react-native-chart-kit';
import { format, isValid, parseISO } from 'date-fns';

import { PremiumAnalyticsGate } from '@/components/premium/PremiumAnalyticsGate';
import { fetchPredictions, type PredictionsData, type PredictionRisk } from '@/services/premiumAnalyticsService';
import { useAuthStore } from '@/stores/authStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAppTheme } from '@/theme/ThemeProvider';

function riskLabel(risk: PredictionRisk): string {
  switch (risk) {
    case 'low':
      return 'Low';
    case 'medium':
      return 'Medium';
    default:
      return 'High';
  }
}

function riskColor(risk: PredictionRisk, colors: { success: string; danger: string; textMuted: string }): string {
  switch (risk) {
    case 'low':
      return colors.success;
    case 'medium':
      return '#CA8A04';
    default:
      return colors.danger;
  }
}

export function PredictionsScreen() {
  const { colors, typography, spacing } = useAppTheme();
  const userId = useAuthStore((s) => s.user?.id);
  const isPremium = useSubscriptionStore((s) => s.isPremium);

  const [data, setData] = useState<PredictionsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const chartWidth = Math.max(280, Dimensions.get('window').width - spacing.lg * 2);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const d = await fetchPredictions(userId);
      setData(d);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load predictions');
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
      decimalPlaces: 0,
      color: (opacity = 1) => `rgba(108, 99, 255, ${opacity})`,
      labelColor: () => colors.textMuted,
      strokeWidth: 2,
      propsForDots: { r: '3', stroke: colors.primary, strokeWidth: '2' },
      propsForBackgroundLines: { stroke: colors.border, strokeDasharray: '0' },
    }),
    [colors],
  );

  const trajectoryData = useMemo(() => {
    if (!data?.trajectoryLabels.length) {
      return { labels: ['—'], datasets: [{ data: [0] }] };
    }
    return {
      labels: data.trajectoryLabels,
      datasets: [
        {
          data: data.actualTrajectory,
          color: (opacity = 1) => `rgba(108, 99, 255, ${opacity})`,
        },
        {
          data: data.idealTrajectory,
          color: (opacity = 1) => `rgba(107, 114, 128, ${opacity})`,
          strokeWidth: 2,
          strokeDashArray: [6, 6],
          withDots: false,
        },
      ],
    };
  }, [data]);

  const predictedLabel = useMemo(() => {
    if (!data?.predictedCompletionDate || !isValid(data.predictedCompletionDate)) return '—';
    return format(data.predictedCompletionDate, 'MMM d, yyyy');
  }, [data?.predictedCompletionDate]);

  const examLabel = useMemo(() => {
    if (!data?.examDate) return '—';
    const d = parseISO(data.examDate);
    return isValid(d) ? format(d, 'MMM d, yyyy') : data.examDate;
  }, [data?.examDate]);

  if (!userId) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.text }}>Sign in to see predictions.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl }}
      refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={() => void load()} />}
    >
      <Text style={{ color: colors.text, fontSize: typography.size.md, fontWeight: '800' }}>Predictions</Text>
      <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.xs }}>
        At your current pace… syllabus trajectory vs ideal.
      </Text>

      {loading && !data ? (
        <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : null}
      {error ? <Text style={{ color: colors.danger, marginTop: spacing.md }}>{error}</Text> : null}

      {data ? (
        <PremiumAnalyticsGate isPremium={isPremium} subtitle="Forecast completion, daily hours, and exam risk.">
          <View
            style={[
              styles.card,
              { marginTop: spacing.lg, borderColor: colors.border, backgroundColor: colors.card, padding: spacing.md },
            ]}
          >
            <Text style={{ color: colors.textMuted, fontSize: typography.size.xs }}>Target</Text>
            <Text style={{ color: colors.text, fontSize: typography.size.lg, fontWeight: '800' }}>{data.examName}</Text>
            <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.xs }}>
              Exam date: {examLabel}
              {data.daysToExam != null ? ` · ${data.daysToExam} days left` : ''}
            </Text>
          </View>

          <View style={[styles.row, { marginTop: spacing.md, gap: spacing.sm }]}>
            <View style={[styles.stat, { borderColor: colors.border, backgroundColor: colors.card }]}>
              <Text style={styles.statLabel}>Syllabus done</Text>
              <Text style={[styles.statValue, { color: colors.text }]}>{data.currentCompletionPct}%</Text>
            </View>
            <View style={[styles.stat, { borderColor: colors.border, backgroundColor: colors.card }]}>
              <Text style={styles.statLabel}>Risk meter</Text>
              <Text style={[styles.statValue, { color: riskColor(data.risk, colors) }]}>{riskLabel(data.risk)}</Text>
            </View>
          </View>

          <View style={[styles.row, { marginTop: spacing.sm, gap: spacing.sm }]}>
            <View style={[styles.stat, { borderColor: colors.border, backgroundColor: colors.card }]}>
              <Text style={styles.statLabel}>Predicted completion</Text>
              <Text style={[styles.statValue, { color: colors.text, fontSize: 16 }]}>{predictedLabel}</Text>
            </View>
            <View style={[styles.stat, { borderColor: colors.border, backgroundColor: colors.card }]}>
              <Text style={styles.statLabel}>Required hrs / day</Text>
              <Text style={[styles.statValue, { color: colors.text }]}>
                {data.requiredDailyHours == null ? '—' : data.requiredDailyHours}
              </Text>
            </View>
          </View>

          <View
            style={[
              styles.card,
              { marginTop: spacing.md, borderColor: colors.border, backgroundColor: colors.card, padding: spacing.md },
            ]}
          >
            <Text style={{ color: colors.text, fontWeight: '700' }}>Trajectory</Text>
            <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, marginTop: 4 }}>
              Purple: your cumulative syllabus %. Gray: ideal linear pace to the exam.
            </Text>
            <LineChart
              data={trajectoryData}
              width={chartWidth}
              height={240}
              yAxisLabel=""
              yAxisSuffix="%"
              chartConfig={chartConfig}
              bezier
              style={{ borderRadius: 12, marginTop: spacing.sm, marginLeft: -8 }}
            />
          </View>

          <View
            style={[
              styles.paceCard,
              { marginTop: spacing.md, borderColor: colors.primary, backgroundColor: 'rgba(108, 99, 255, 0.08)' },
            ]}
          >
            <Text style={{ color: colors.text, fontWeight: '800' }}>At your current pace…</Text>
            <Text style={{ color: colors.text, marginTop: spacing.sm, fontSize: typography.size.sm, lineHeight: 20 }}>
              {data.paceMessage}
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, marginTop: spacing.sm }}>
              Recent daily study (logged): {data.currentDailyHours}h / day avg (last 14 days with logs).
            </Text>
          </View>
        </PremiumAnalyticsGate>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  card: { borderRadius: 16, borderWidth: 1 },
  paceCard: { borderRadius: 16, borderWidth: 1, padding: 16 },
  row: { flexDirection: 'row', flexWrap: 'wrap' },
  stat: {
    flex: 1,
    minWidth: 140,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  statLabel: { color: '#6B7280', fontSize: 12, fontWeight: '600' },
  statValue: { marginTop: 6, fontSize: 20, fontWeight: '800' },
});
