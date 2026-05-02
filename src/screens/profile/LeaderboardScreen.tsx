import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Crown } from 'lucide-react-native';

import { fetchLeaderboard, findUserRank, type LeaderboardPeriod, type LeaderboardRow } from '@/services/leaderboardService';
import { useAuthStore } from '@/stores/authStore';
import { useExamStore } from '@/stores/examStore';
import { useAppTheme } from '@/theme/ThemeProvider';

function initials(name: string): string {
  const p = name.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  if (!p.length) return '?';
  return p.map((x) => x[0]?.toUpperCase() ?? '').join('');
}

const PERIODS: { key: LeaderboardPeriod; label: string }[] = [
  { key: 'week', label: 'This Week' },
  { key: 'month', label: 'This Month' },
  { key: 'all', label: 'All Time' },
];

function medalForRank(rank: number): { icon: ReactNode } | null {
  if (rank === 1) return { icon: <Crown size={18} color="#EAB308" fill="#FDE047" /> };
  if (rank === 2) return { icon: <Crown size={18} color="#94A3B8" fill="#E2E8F0" /> };
  if (rank === 3) return { icon: <Crown size={18} color="#CD7F32" fill="#FDBA74" /> };
  return null;
}

export function LeaderboardScreen() {
  const { colors, spacing } = useAppTheme();
  const insets = useSafeAreaInsets();
  const userId = useAuthStore((s) => s.user?.id);
  const userExams = useExamStore((s) => s.userExams);
  const fetchUserExams = useExamStore((s) => s.fetchUserExams);

  const [period, setPeriod] = useState<LeaderboardPeriod>('week');
  const [examId, setExamId] = useState<string | null>(null);
  const [rows, setRows] = useState<LeaderboardRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listRef = useRef<FlatList<LeaderboardRow>>(null);

  const load = useCallback(async () => {
    setError(null);
    const res = await fetchLeaderboard(period, examId);
    if (!res.success) {
      setError(res.error);
      setRows([]);
      return;
    }
    setRows(res.rows);
  }, [period, examId]);

  useEffect(() => {
    void fetchUserExams();
  }, [fetchUserExams]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      await load();
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const myRow = useMemo(() => findUserRank(rows, userId), [rows, userId]);

  const myIndex = useMemo(() => rows.findIndex((r) => r.userId === userId), [rows, userId]);

  useEffect(() => {
    if (myIndex < 0 || !rows.length) return;
    const t = setTimeout(() => {
      listRef.current?.scrollToIndex({ index: myIndex, viewPosition: 0.35 });
    }, 400);
    return () => clearTimeout(t);
  }, [myIndex, rows.length, period, examId]);

  const breakdown = useMemo(() => {
    if (!myRow) return null;
    const studyPts = myRow.studyMinutes;
    const taskPts = myRow.tasksCompleted * 10;
    const streakPts = myRow.streakDays * 5;
    const focusPts = myRow.focusSessions * 15;
    return { studyPts, taskPts, streakPts, focusPts, total: myRow.score };
  }, [myRow]);

  const renderItem = useCallback(
    ({ item }: { item: LeaderboardRow }) => {
      const isMe = item.userId === userId;
      const medal = medalForRank(item.rank);
      const top3 =
        item.rank === 1
          ? { border: '#EAB308', bg: '#FEF9C3' }
          : item.rank === 2
            ? { border: '#94A3B8', bg: '#F1F5F9' }
            : item.rank === 3
              ? { border: '#CD7F32', bg: '#FFEDD5' }
              : null;
      return (
        <View
          style={[
            styles.row,
            {
              backgroundColor: isMe ? `${colors.primary}18` : top3?.bg ?? colors.card,
              borderColor: isMe ? colors.primary : top3?.border ?? colors.border,
            },
          ]}
        >
          <View style={styles.rankCol}>
            {medal ? (
              <View style={styles.crownWrap}>
                {medal.icon}
                <Text style={[styles.rankNum, { color: colors.textMuted, marginTop: 2 }]}>#{item.rank}</Text>
              </View>
            ) : (
              <Text style={[styles.rankNum, { color: colors.textMuted }]}>#{item.rank}</Text>
            )}
          </View>
          <View style={styles.avatarCol}>
            {item.avatarUrl ? (
              <Image source={{ uri: item.avatarUrl }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatarPh, { backgroundColor: `${colors.primary}22` }]}>
                <Text style={[styles.avatarIn, { color: colors.primary }]}>{initials(item.name)}</Text>
              </View>
            )}
          </View>
          <View style={styles.mainCol}>
            <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
              {item.name}
              {isMe ? '  ·  You' : ''}
            </Text>
            <Text style={[styles.sub, { color: colors.textMuted }]}>
              {item.tasksCompleted} tasks · {item.focusSessions} focus · {item.streakDays}d streak
            </Text>
          </View>
          <View style={styles.scoreCol}>
            <Text style={[styles.score, { color: colors.text }]}>{item.score}</Text>
            <View style={[styles.hoursBadge, { backgroundColor: `${colors.secondary}22` }]}>
              <Text style={[styles.hoursBadgeTxt, { color: colors.secondary }]}>
                {(item.studyMinutes / 60).toFixed(1)}h
              </Text>
            </View>
          </View>
        </View>
      );
    },
    [colors, userId],
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={[styles.filters, { paddingHorizontal: spacing.md, gap: spacing.sm }]}>
        <View style={styles.tabRow}>
          {PERIODS.map((p) => {
            const on = period === p.key;
            return (
              <Pressable
                key={p.key}
                onPress={() => setPeriod(p.key)}
                style={[
                  styles.tab,
                  {
                    borderColor: on ? colors.primary : colors.border,
                    backgroundColor: on ? `${colors.primary}22` : colors.card,
                  },
                ]}
              >
                <Text style={[styles.tabLabel, { color: on ? colors.primary : colors.text }]}>{p.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={[
            { id: null as string | null, name: 'All Exams' },
            ...userExams
              .filter((ue) => ue.exam_id)
              .map((ue) => ({ id: ue.exam_id as string, name: ue.exam?.name ?? 'Exam' })),
          ]}
          keyExtractor={(x) => x.id ?? 'all'}
          contentContainerStyle={{ gap: 8 }}
          renderItem={({ item }) => {
            const on = examId === item.id;
            return (
              <Pressable
                onPress={() => setExamId(item.id)}
                style={[
                  styles.examChip,
                  {
                    borderColor: on ? colors.primary : colors.border,
                    backgroundColor: on ? `${colors.primary}18` : colors.card,
                  },
                ]}
              >
                <Text style={{ color: on ? colors.primary : colors.text, fontWeight: '600', fontSize: 13 }} numberOfLines={1}>
                  {item.name}
                </Text>
              </Pressable>
            );
          }}
        />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : error ? (
        <View style={styles.center}>
          <Text style={{ color: colors.danger }}>{error}</Text>
          <Pressable onPress={() => void load()} style={{ marginTop: 12 }}>
            <Text style={{ color: colors.primary, fontWeight: '700' }}>Retry</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={rows}
          keyExtractor={(i) => i.userId}
          renderItem={renderItem}
          contentContainerStyle={{
            paddingHorizontal: spacing.md,
            paddingBottom: 160 + insets.bottom,
            gap: spacing.sm,
            paddingTop: spacing.sm,
          }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
          onScrollToIndexFailed={(info) => {
            setTimeout(() => {
              listRef.current?.scrollToIndex({ index: info.index, viewPosition: 0.35 });
            }, 100);
          }}
          ListEmptyComponent={
            <Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: 24 }}>No entries yet for this view.</Text>
          }
        />
      )}

      <View
        style={[
          styles.sticky,
          {
            backgroundColor: colors.card,
            borderColor: colors.border,
            paddingBottom: spacing.md + insets.bottom,
            paddingHorizontal: spacing.md,
          },
        ]}
      >
        <Text style={[styles.stickyTitle, { color: colors.text }]}>Your stats</Text>
        {myRow ? (
          <>
            <Text style={[styles.rankBig, { color: colors.primary }]}>Your rank: #{myRow.rank}</Text>
            <Text style={[styles.scoreBig, { color: colors.text }]}>Score: {myRow.score}</Text>
            {breakdown ? (
              <View style={styles.breakdown}>
                <Text style={[styles.breakLine, { color: colors.textMuted }]}>
                  Study: {breakdown.studyPts} pts ({myRow.studyMinutes} min × 1)
                </Text>
                <Text style={[styles.breakLine, { color: colors.textMuted }]}>
                  Tasks: {breakdown.taskPts} pts ({myRow.tasksCompleted} × 10)
                </Text>
                <Text style={[styles.breakLine, { color: colors.textMuted }]}>
                  Streak: {breakdown.streakPts} pts ({myRow.streakDays} days × 5)
                </Text>
                <Text style={[styles.breakLine, { color: colors.textMuted }]}>
                  Focus: {breakdown.focusPts} pts ({myRow.focusSessions} × 15)
                </Text>
              </View>
            ) : null}
          </>
        ) : (
          <Text style={{ color: colors.textMuted }}>Log study or complete tasks to appear on the board.</Text>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  filters: { paddingTop: 8, gap: 8 },
  tabRow: { flexDirection: 'row', gap: 8 },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 12, borderWidth: 1, alignItems: 'center' },
  tabLabel: { fontSize: 12, fontWeight: '700' },
  examChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1, maxWidth: 200 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 10,
    gap: 8,
  },
  rankCol: { width: 36, alignItems: 'center' },
  crownWrap: { alignItems: 'center', justifyContent: 'center' },
  rankNum: { fontWeight: '800', fontSize: 14 },
  avatarCol: {},
  avatar: { width: 44, height: 44, borderRadius: 22 },
  avatarPh: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarIn: { fontWeight: '800', fontSize: 16 },
  mainCol: { flex: 1, minWidth: 0 },
  name: { fontWeight: '700', fontSize: 15 },
  sub: { fontSize: 11, marginTop: 2 },
  scoreCol: { alignItems: 'flex-end', gap: 4 },
  score: { fontWeight: '900', fontSize: 18 },
  hoursBadge: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 },
  hoursBadgeTxt: { fontSize: 11, fontWeight: '800' },
  sticky: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 1,
    paddingTop: 12,
    gap: 4,
  },
  stickyTitle: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  rankBig: { fontSize: 18, fontWeight: '900' },
  scoreBig: { fontSize: 16, fontWeight: '700' },
  breakdown: { marginTop: 4, gap: 2 },
  breakLine: { fontSize: 12 },
});
