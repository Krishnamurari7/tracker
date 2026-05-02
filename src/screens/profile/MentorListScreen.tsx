import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import { BadgeCheck, Search, Star } from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import {
  fetchFollowedMentorIds,
  fetchMentors,
  toggleMentorFollow,
} from '@/services/mentorService';
import type { ProfileStackParamList } from '@/navigation/types';
import { useAuthStore } from '@/stores/authStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { Mentor } from '@/types/database.types';

type FilterTab = 'all' | 'exam' | 'subject';
type SortKey = 'rating' | 'followers' | 'relevance';

function relevanceScore(m: Mentor, q: string): number {
  const s = q.trim().toLowerCase();
  if (!s) return 0;
  let score = 0;
  const name = (m.name ?? '').toLowerCase();
  const exam = (m.exam_cleared ?? '').toLowerCase();
  const specs = (m.specialization ?? []).join(' ').toLowerCase();
  if (name.includes(s)) score += 5;
  if (exam.includes(s)) score += 3;
  if (specs.includes(s)) score += 2;
  return score;
}

export function MentorListScreen() {
  const { colors, typography, spacing } = useAppTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList>>();
  const user = useAuthStore((s) => s.user);
  const isPremium = useSubscriptionStore((s) => s.isPremium);

  const [mentors, setMentors] = useState<Mentor[]>([]);
  const [loading, setLoading] = useState(true);
  const [followIds, setFollowIds] = useState<Set<string>>(new Set());
  const [followBusy, setFollowBusy] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [sortKey, setSortKey] = useState<SortKey>('rating');
  const [examPick, setExamPick] = useState<string | null>(null);
  const [subjectPick, setSubjectPick] = useState<string | null>(null);

  useLayoutEffect(() => {
    navigation.setOptions({ title: 'Learn from Toppers 👨‍🏫' });
  }, [navigation]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchMentors();
      setMentors(list);
      if (user?.id) {
        const ids = await fetchFollowedMentorIds(user.id);
        setFollowIds(ids);
      } else {
        setFollowIds(new Set());
      }
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Could not load mentors' });
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const examOptions = useMemo(() => {
    const set = new Set<string>();
    for (const m of mentors) {
      if (m.exam_cleared?.trim()) set.add(m.exam_cleared.trim());
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [mentors]);

  const subjectOptions = useMemo(() => {
    const set = new Set<string>();
    for (const m of mentors) {
      for (const t of m.specialization ?? []) {
        if (t?.trim()) set.add(t.trim());
      }
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [mentors]);

  const filteredSorted = useMemo(() => {
    let list = [...mentors];
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter((m) => {
        const name = (m.name ?? '').toLowerCase();
        const exam = (m.exam_cleared ?? '').toLowerCase();
        const specs = (m.specialization ?? []).join(' ').toLowerCase();
        return name.includes(q) || exam.includes(q) || specs.includes(q);
      });
    }
    if (filterTab === 'exam' && examPick) {
      list = list.filter((m) => (m.exam_cleared ?? '').trim() === examPick);
    }
    if (filterTab === 'subject' && subjectPick) {
      list = list.filter((m) => (m.specialization ?? []).some((t) => t.trim() === subjectPick));
    }

    const sorter = (a: Mentor, b: Mentor) => {
      if (sortKey === 'relevance' && q) {
        const ra = relevanceScore(a, q);
        const rb = relevanceScore(b, q);
        if (rb !== ra) return rb - ra;
      }
      if (sortKey === 'followers') {
        return (b.followers_count ?? 0) - (a.followers_count ?? 0);
      }
      return (Number(b.rating) || 0) - (Number(a.rating) || 0);
    };
    list.sort(sorter);
    return list;
  }, [mentors, search, filterTab, examPick, subjectPick, sortKey]);

  const onToggleFollow = useCallback(
    async (mentorId: string, following: boolean) => {
      if (!user?.id) {
        Toast.show({ type: 'info', text1: 'Sign in to follow mentors' });
        return;
      }
      setFollowBusy(mentorId);
      try {
        const res = await toggleMentorFollow({
          userId: user.id,
          mentorId,
          currentlyFollowing: following,
          isPremium,
        });
        if (!res.ok) {
          if (res.code === 'LIMIT') {
            Toast.show({ type: 'info', text1: res.error });
            navigation.navigate('Subscription');
          } else {
            Toast.show({ type: 'error', text1: res.error });
          }
          return;
        }
        setFollowIds((prev) => {
          const next = new Set(prev);
          if (res.following) next.add(mentorId);
          else next.delete(mentorId);
          return next;
        });
        setMentors((prev) =>
          prev.map((m) =>
            m.id === mentorId
              ? {
                  ...m,
                  followers_count: Math.max(
                    0,
                    (m.followers_count ?? 0) + (res.following ? 1 : -1),
                  ),
                }
              : m,
          ),
        );
      } catch (e) {
        Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Follow failed' });
      } finally {
        setFollowBusy(null);
      }
    },
    [isPremium, navigation, user?.id],
  );

  const renderMentor = useCallback(
    ({ item: m }: { item: Mentor }) => {
      const following = followIds.has(m.id);
      const busy = followBusy === m.id;
      const rating = Number(m.rating) || 0;
      const ratingsN = m.total_ratings ?? 0;
      const rankLabel = m.rank?.trim() ? m.rank : '—';

      return (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Pressable onPress={() => navigation.navigate('MentorDetail', { mentorId: m.id })}>
            <View style={styles.cardTop}>
              {m.photo_url ? (
                <Image source={{ uri: m.photo_url }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, styles.avatarPh, { backgroundColor: colors.border }]} />
              )}
              <View style={styles.cardMain}>
                <View style={styles.nameRow}>
                  <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>
                    {m.name}
                  </Text>
                  {m.verified ? (
                    <BadgeCheck size={18} color="#2563EB" style={styles.verified} />
                  ) : null}
                </View>
                <Text style={[styles.cleared, { color: colors.textMuted }]} numberOfLines={1}>
                  Cleared {m.exam_cleared ?? '—'} — Rank #{rankLabel}
                </Text>
                <View style={styles.pillRow}>
                  {(m.specialization ?? []).slice(0, 4).map((tag) => (
                    <View key={tag} style={[styles.pill, { backgroundColor: `${colors.primary}18` }]}>
                      <Text style={[styles.pillText, { color: colors.primary }]} numberOfLines={1}>
                        {tag}
                      </Text>
                    </View>
                  ))}
                </View>
                <View style={styles.metaRow}>
                  <View style={styles.metaItem}>
                    <Star size={14} color="#F59E0B" fill="#F59E0B" />
                    <Text style={[styles.metaText, { color: colors.text }]}>
                      {rating.toFixed(1)} ({ratingsN} ratings)
                    </Text>
                  </View>
                  <Text style={[styles.metaText, { color: colors.textMuted }]}>
                    {(m.followers_count ?? 0).toLocaleString()} followers
                  </Text>
                </View>
              </View>
            </View>
          </Pressable>
          <Pressable
            onPress={() => {
              void onToggleFollow(m.id, following);
            }}
            disabled={busy}
            style={[
              styles.followBtn,
              following
                ? { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border }
                : { backgroundColor: colors.primary },
            ]}
          >
            {busy ? (
              <ActivityIndicator size="small" color={following ? colors.primary : '#fff'} />
            ) : (
              <Text
                style={[
                  styles.followLabel,
                  { color: following ? colors.text : '#FFFFFF' },
                ]}
              >
                {following ? 'Following' : 'Follow'}
              </Text>
            )}
          </Pressable>
        </View>
      );
    },
    [colors, followBusy, followIds, navigation, onToggleFollow],
  );

  const TabChip = ({
    label,
    active,
    onPress,
  }: {
    label: string;
    active: boolean;
    onPress: () => void;
  }) => (
    <Pressable
      onPress={onPress}
      style={[
        styles.tabChip,
        {
          backgroundColor: active ? `${colors.primary}22` : colors.card,
          borderColor: active ? colors.primary : colors.border,
        },
      ]}
    >
      <Text style={[styles.tabChipLabel, { color: active ? colors.primary : colors.text }]}>{label}</Text>
    </Pressable>
  );

  const SortChip = ({
    label,
    active,
    onPress,
  }: {
    label: string;
    active: boolean;
    onPress: () => void;
  }) => (
    <Pressable
      onPress={onPress}
      style={[
        styles.sortChip,
        {
          borderColor: active ? colors.primary : colors.border,
          backgroundColor: active ? `${colors.primary}14` : 'transparent',
        },
      ]}
    >
      <Text style={[styles.sortChipLabel, { color: active ? colors.primary : colors.textMuted }]}>{label}</Text>
    </Pressable>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={[styles.searchWrap, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Search size={18} color={colors.textMuted} />
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search name or exam"
          placeholderTextColor={colors.textMuted}
          style={[styles.searchInput, { color: colors.text, fontSize: typography.size.md }]}
        />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
        <TabChip label="All" active={filterTab === 'all'} onPress={() => setFilterTab('all')} />
        <TabChip label="By Exam" active={filterTab === 'exam'} onPress={() => setFilterTab('exam')} />
        <TabChip label="By Subject" active={filterTab === 'subject'} onPress={() => setFilterTab('subject')} />
      </ScrollView>

      {filterTab === 'exam' ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.subFilterRow}>
          {examOptions.map((ex) => (
            <SortChip key={ex} label={ex} active={examPick === ex} onPress={() => setExamPick(examPick === ex ? null : ex)} />
          ))}
        </ScrollView>
      ) : null}
      {filterTab === 'subject' ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.subFilterRow}>
          {subjectOptions.map((sub) => (
            <SortChip
              key={sub}
              label={sub}
              active={subjectPick === sub}
              onPress={() => setSubjectPick(subjectPick === sub ? null : sub)}
            />
          ))}
        </ScrollView>
      ) : null}

      <View style={styles.sortRow}>
        <Text style={[styles.sortTitle, { color: colors.textMuted }]}>Sort</Text>
        <SortChip label="Rating" active={sortKey === 'rating'} onPress={() => setSortKey('rating')} />
        <SortChip label="Followers" active={sortKey === 'followers'} onPress={() => setSortKey('followers')} />
        <SortChip label="Relevance" active={sortKey === 'relevance'} onPress={() => setSortKey('relevance')} />
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <FlatList
          data={filteredSorted}
          keyExtractor={(item) => item.id}
          renderItem={renderMentor}
          contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xl + insets.bottom, gap: spacing.md }}
          ListEmptyComponent={
            <Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: 24 }}>No mentors match your filters.</Text>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  searchInput: { flex: 1, paddingVertical: 0 },
  tabsRow: { paddingHorizontal: 16, paddingVertical: 12, gap: 8 },
  tabChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 8,
  },
  tabChipLabel: { fontWeight: '700', fontSize: 13 },
  subFilterRow: { paddingHorizontal: 16, paddingBottom: 8, gap: 8 },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  sortTitle: { fontSize: 12, fontWeight: '600', marginRight: 4 },
  sortChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  sortChipLabel: { fontSize: 12, fontWeight: '700' },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  cardTop: { flexDirection: 'row', gap: 12 },
  avatar: { width: 50, height: 50, borderRadius: 25 },
  avatarPh: { alignItems: 'center', justifyContent: 'center' },
  cardMain: { flex: 1, minWidth: 0 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  name: { fontSize: 16, fontWeight: '800', flex: 1 },
  verified: { marginTop: 2 },
  cleared: { fontSize: 13, marginTop: 4, fontWeight: '600' },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  pill: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999, maxWidth: '100%' },
  pillText: { fontSize: 11, fontWeight: '700' },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    gap: 8,
  },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontSize: 12, fontWeight: '600' },
  followBtn: {
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  followLabel: { fontWeight: '800', fontSize: 15 },
});
