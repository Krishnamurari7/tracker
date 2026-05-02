import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { PremiumAnalyticsGate } from '@/components/premium/PremiumAnalyticsGate';
import { fetchSubjectHealth, type SubjectHealthGrade, type SubjectHealthRow } from '@/services/premiumAnalyticsService';
import { useAuthStore } from '@/stores/authStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAppTheme } from '@/theme/ThemeProvider';

function gradeColor(grade: SubjectHealthGrade): string {
  switch (grade) {
    case 'A':
      return '#16A34A';
    case 'B':
      return '#2563EB';
    case 'C':
      return '#CA8A04';
    case 'D':
      return '#EA580C';
    default:
      return '#DC2626';
  }
}

export function SubjectHealthScreen() {
  const { colors, typography, spacing } = useAppTheme();
  const userId = useAuthStore((s) => s.user?.id);
  const isPremium = useSubscriptionStore((s) => s.isPremium);

  const [rows, setRows] = useState<SubjectHealthRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const r = await fetchSubjectHealth(userId);
      setRows(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load subject health');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const grid = useMemo(() => {
    const pairs: SubjectHealthRow[][] = [];
    for (let i = 0; i < rows.length; i += 2) {
      pairs.push(rows.slice(i, i + 2));
    }
    return pairs;
  }, [rows]);

  if (!userId) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.text }}>Sign in to see subject health.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl }}
      refreshControl={<RefreshControl refreshing={loading && rows.length > 0} onRefresh={() => void load()} />}
    >
      <Text style={{ color: colors.text, fontSize: typography.size.md, fontWeight: '800' }}>Subject health</Text>
      <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.xs }}>
        Report cards for time, syllabus, quality, and revision rhythm.
      </Text>

      {loading && rows.length === 0 ? (
        <View style={{ paddingVertical: spacing.xl, alignItems: 'center' }}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : null}
      {error ? <Text style={{ color: colors.danger, marginTop: spacing.md }}>{error}</Text> : null}

      {!loading && rows.length === 0 ? (
        <Text style={{ color: colors.textMuted, marginTop: spacing.lg }}>No subject data yet — log study or add tasks.</Text>
      ) : null}

      {rows.length > 0 ? (
        <PremiumAnalyticsGate isPremium={isPremium} subtitle="Balance time and syllabus progress across subjects.">
          <View style={{ marginTop: spacing.lg, gap: spacing.md }}>
            {grid.map((pair, rowIx) => (
              <View key={`row-${rowIx}`} style={styles.gridRow}>
                {pair.map((r) => (
                  <View
                    key={r.subject}
                    style={[
                      styles.card,
                      {
                        borderColor: colors.border,
                        backgroundColor: colors.card,
                        borderLeftWidth: 4,
                        borderLeftColor: gradeColor(r.grade),
                      },
                    ]}
                  >
                    <View style={styles.cardHeader}>
                      <Text style={{ color: r.color, fontWeight: '800', flex: 1 }} numberOfLines={1}>
                        {r.subject}
                      </Text>
                      <View style={[styles.gradeBadge, { backgroundColor: `${gradeColor(r.grade)}22` }]}>
                        <Text style={{ color: gradeColor(r.grade), fontWeight: '900', fontSize: 18 }}>{r.grade}</Text>
                      </View>
                    </View>
                    <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, marginTop: spacing.sm }}>
                      Time invested: <Text style={{ color: colors.text, fontWeight: '700' }}>{r.hoursInvested}h</Text>
                    </Text>
                    <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, marginTop: 4 }}>
                      Syllabus:{' '}
                      <Text style={{ color: colors.text, fontWeight: '700' }}>{r.syllabusPct.toFixed(0)}%</Text>
                    </Text>
                    <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, marginTop: 4 }}>
                      Avg quality:{' '}
                      <Text style={{ color: colors.text, fontWeight: '700' }}>
                        {r.avgQuality == null ? '—' : r.avgQuality.toFixed(1)}
                      </Text>
                    </Text>
                    <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, marginTop: 4 }}>
                      Revision pace:{' '}
                      <Text style={{ color: colors.text, fontWeight: '700' }}>
                        {r.revisionSessionsPerWeek.toFixed(1)} days/wk
                      </Text>
                    </Text>
                    <Text style={{ color: colors.primary, fontSize: typography.size.sm, marginTop: spacing.sm, fontWeight: '600' }}>
                      {r.recommendation}
                    </Text>
                    {r.warning ? (
                      <Text style={{ color: colors.danger, fontSize: typography.size.sm, marginTop: spacing.xs, fontWeight: '600' }}>
                        {r.warning}
                      </Text>
                    ) : null}
                  </View>
                ))}
              </View>
            ))}
          </View>
        </PremiumAnalyticsGate>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  gridRow: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
  card: {
    flex: 1,
    minWidth: 150,
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  gradeBadge: {
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
});
