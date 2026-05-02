import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  achievementProgressLabel,
  fetchAchievementMetrics,
  type AchievementMetrics,
} from '@/services/achievementService';
import { supabase } from '@/lib/supabase';
import { useAuthStore } from '@/stores/authStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { Achievement } from '@/types/database.types';

type EarnedMap = Map<string, string | null>;

function groupByCategory(rows: Achievement[]): { title: string; items: Achievement[] }[] {
  const map = new Map<string, Achievement[]>();
  const order: string[] = [];
  for (const a of rows) {
    const cat = a.category?.trim() ? (a.category as string) : 'Other';
    if (!map.has(cat)) {
      map.set(cat, []);
      order.push(cat);
    }
    map.get(cat)!.push(a);
  }
  for (const k of order) {
    map.get(k)!.sort((x, y) => (x.sort_order ?? 0) - (y.sort_order ?? 0));
  }
  return order.map((title) => ({ title, items: map.get(title)! }));
}

export function AchievementsScreen() {
  const { colors, spacing, typography } = useAppTheme();
  const userId = useAuthStore((s) => s.user?.id);

  const [achievements, setAchievements] = useState<Achievement[]>([]);
  const [earned, setEarned] = useState<EarnedMap>(new Map());
  const [metrics, setMetrics] = useState<AchievementMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) {
      setLoading(false);
      return;
    }
    setError(null);
    try {
      const [{ data: ach, error: aErr }, { data: ua, error: uErr }, m] = await Promise.all([
        supabase.from('achievements').select('*').order('sort_order', { ascending: true }),
        supabase.from('user_achievements').select('achievement_id, earned_at').eq('user_id', userId),
        fetchAchievementMetrics(userId),
      ]);
      if (aErr) throw aErr;
      if (uErr) throw uErr;
      setAchievements((ach ?? []) as Achievement[]);
      const em = new Map<string, string | null>();
      for (const r of ua ?? []) {
        if (r.achievement_id) em.set(r.achievement_id, r.earned_at ?? null);
      }
      setEarned(em);
      setMetrics(m);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load achievements');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const sections = useMemo(() => groupByCategory(achievements), [achievements]);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.danger }}>{error}</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xxl, gap: spacing.lg }}
    >
      <Text style={{ color: colors.text, fontSize: typography.size.lg, fontWeight: '800' }}>
        Your Achievements 🏅
      </Text>
      {sections.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={{ fontSize: 34 }}>🎯</Text>
          <Text style={{ color: colors.text, fontWeight: '700', marginTop: 8 }}>
            Start studying to earn badges!
          </Text>
          <Text style={{ color: colors.textMuted, marginTop: 6, textAlign: 'center' }}>
            Complete tasks, maintain streaks, and log sessions to unlock achievements.
          </Text>
        </View>
      ) : null}
      {sections.map((sec) => (
        <View key={sec.title} style={{ gap: spacing.sm }}>
          <Text style={[styles.sectionTitle, { color: colors.textMuted, fontSize: typography.size.sm }]}>{sec.title}</Text>
          {sec.items.map((a) => {
            const earnedAt = a.id ? earned.get(a.id) : undefined;
            const isEarned = Boolean(earnedAt);
            const prog = !isEarned && metrics ? achievementProgressLabel(a, metrics) : null;
            const pct = prog && prog.target > 0 ? Math.min(100, Math.round((prog.current / prog.target) * 100)) : 0;
            return (
              <View
                key={a.id}
                style={[
                  styles.card,
                  {
                    backgroundColor: colors.card,
                    borderColor: isEarned ? colors.primary : colors.border,
                    opacity: isEarned ? 1 : 0.55,
                  },
                ]}
              >
                <View style={styles.cardTop}>
                  <Text style={[styles.icon, { opacity: isEarned ? 1 : 0.35 }]}>{isEarned ? a.icon ?? '🏅' : '🔒'}</Text>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[styles.cardTitle, { color: colors.text }]}>{a.name}</Text>
                    {a.description ? (
                      <Text style={[styles.cardDesc, { color: colors.textMuted }]}>{a.description}</Text>
                    ) : null}
                    {isEarned && earnedAt ? (
                      <Text style={[styles.earned, { color: colors.success }]}>Earned {earnedAt.slice(0, 10)}</Text>
                    ) : null}
                    {!isEarned && prog ? (
                      <View style={{ marginTop: 8 }}>
                        <View style={[styles.barBg, { backgroundColor: colors.border }]}>
                          <View style={[styles.barFg, { width: `${pct}%`, backgroundColor: colors.primary }]} />
                        </View>
                        <Text style={[styles.progLabel, { color: colors.textMuted }]}>
                          {a.requirement_type === 'syllabus_percent_complete'
                            ? `${prog.current}% / ${prog.target}% syllabus`
                            : `${prog.current}/${prog.target}${prog.unit ? ` ${prog.unit}` : ''}`}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: {
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  card: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  cardTop: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  icon: { fontSize: 36, lineHeight: 42 },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  cardDesc: { fontSize: 13, marginTop: 4, lineHeight: 18 },
  earned: { fontSize: 12, fontWeight: '700', marginTop: 6 },
  barBg: { height: 8, borderRadius: 999, overflow: 'hidden' },
  barFg: { height: 8, borderRadius: 999 },
  progLabel: { fontSize: 12, marginTop: 4, fontWeight: '600' },
  emptyCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    alignItems: 'center',
  },
});
