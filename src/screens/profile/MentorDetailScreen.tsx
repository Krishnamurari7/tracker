import { format, parseISO } from 'date-fns';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ListRenderItem,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import { BadgeCheck, Bookmark, Heart } from 'lucide-react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';

import {
  countPublishedContentForMentor,
  fetchFollowedMentorIds,
  fetchMentorById,
  fetchMentorContents,
  fetchUserLikedContentIds,
  fetchUserSavedContentIds,
  setContentLiked,
  setContentSaved,
  toggleMentorFollow,
} from '@/services/mentorService';
import type { ProfileStackParamList } from '@/navigation/types';
import { useAuthStore } from '@/stores/authStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { Mentor, MentorContent } from '@/types/database.types';

type ContentTab = 'tip' | 'strategy' | 'roadmap' | 'qa';

const TAB_LABELS: { key: ContentTab; label: string }[] = [
  { key: 'tip', label: 'Tips' },
  { key: 'strategy', label: 'Strategies' },
  { key: 'roadmap', label: 'Roadmaps' },
  { key: 'qa', label: 'Q&A' },
];

function previewText(body: string, max = 120): string {
  const t = body.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

export function MentorDetailScreen() {
  const { colors, typography, spacing } = useAppTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList>>();
  const route = useRoute<RouteProp<ProfileStackParamList, 'MentorDetail'>>();
  const { mentorId } = route.params;

  const user = useAuthStore((s) => s.user);
  const isPremium = useSubscriptionStore((s) => s.isPremium);

  const [mentor, setMentor] = useState<Mentor | null>(null);
  const [contentCount, setContentCount] = useState(0);
  const [tab, setTab] = useState<ContentTab>('tip');
  const [items, setItems] = useState<MentorContent[]>([]);
  const [loading, setLoading] = useState(true);
  const [listLoading, setListLoading] = useState(false);
  const [following, setFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [liked, setLiked] = useState<Set<string>>(new Set());
  const [saved, setSaved] = useState<Set<string>>(new Set());
  const [engageBusy, setEngageBusy] = useState<string | null>(null);

  const loadMentor = useCallback(async () => {
    setLoading(true);
    try {
      const m = await fetchMentorById(mentorId);
      setMentor(m);
      const n = await countPublishedContentForMentor(mentorId);
      setContentCount(n);
      if (user?.id) {
        const ids = await fetchFollowedMentorIds(user.id);
        setFollowing(ids.has(mentorId));
      } else {
        setFollowing(false);
      }
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Could not load mentor' });
    } finally {
      setLoading(false);
    }
  }, [mentorId, user?.id]);

  const loadList = useCallback(async () => {
    setListLoading(true);
    setItems([]);
    try {
      const rows = await fetchMentorContents(mentorId, tab);
      setItems(rows);
      if (user?.id && rows.length) {
        const ids = rows.map((r) => r.id);
        const [lk, sv] = await Promise.all([
          fetchUserLikedContentIds(user.id, ids),
          fetchUserSavedContentIds(user.id, ids),
        ]);
        setLiked(lk);
        setSaved(sv);
      } else {
        setLiked(new Set());
        setSaved(new Set());
      }
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Could not load content' });
    } finally {
      setListLoading(false);
    }
  }, [mentorId, tab, user?.id]);

  useEffect(() => {
    void loadMentor();
  }, [loadMentor]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    navigation.setOptions({ title: mentor?.name ?? 'Mentor' });
  }, [navigation, mentor?.name]);

  const onToggleFollow = useCallback(async () => {
    if (!user?.id) {
      Toast.show({ type: 'info', text1: 'Sign in to follow mentors' });
      return;
    }
    setFollowBusy(true);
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
      setFollowing(res.following);
      setMentor((prev) =>
        prev
          ? {
              ...prev,
              followers_count: Math.max(0, (prev.followers_count ?? 0) + (res.following ? 1 : -1)),
            }
          : prev,
      );
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Follow failed' });
    } finally {
      setFollowBusy(false);
    }
  }, [following, isPremium, mentorId, navigation, user?.id]);

  const ratingLabel = useMemo(() => (mentor ? (Number(mentor.rating) || 0).toFixed(1) : '—'), [mentor]);

  const toggleLike = useCallback(
    async (contentId: string, next: boolean) => {
      if (!user?.id) {
        Toast.show({ type: 'info', text1: 'Sign in to like content' });
        return;
      }
      setEngageBusy(`l-${contentId}`);
      setLiked((prev) => {
        const n = new Set(prev);
        if (next) n.add(contentId);
        else n.delete(contentId);
        return n;
      });
      setItems((prev) =>
        prev.map((row) =>
          row.id === contentId ? { ...row, likes: Math.max(0, (row.likes ?? 0) + (next ? 1 : -1)) } : row,
        ),
      );
      try {
        await setContentLiked(user.id, contentId, next);
      } catch (e) {
        Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Could not update like' });
        void loadList();
      } finally {
        setEngageBusy(null);
      }
    },
    [loadList, user?.id],
  );

  const toggleSave = useCallback(
    async (contentId: string, next: boolean) => {
      if (!user?.id) {
        Toast.show({ type: 'info', text1: 'Sign in to save content' });
        return;
      }
      setEngageBusy(`s-${contentId}`);
      setSaved((prev) => {
        const n = new Set(prev);
        if (next) n.add(contentId);
        else n.delete(contentId);
        return n;
      });
      setItems((prev) =>
        prev.map((row) =>
          row.id === contentId ? { ...row, saves: Math.max(0, (row.saves ?? 0) + (next ? 1 : -1)) } : row,
        ),
      );
      try {
        await setContentSaved(user.id, contentId, next);
      } catch (e) {
        Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Could not update save' });
        void loadList();
      } finally {
        setEngageBusy(null);
      }
    },
    [loadList, user?.id],
  );

  const renderItem: ListRenderItem<MentorContent> = useCallback(
    ({ item }) => {
      const dateLabel = item.created_at ? format(parseISO(item.created_at), 'dd MMM yyyy') : '';
      const isLiked = liked.has(item.id);
      const isSaved = saved.has(item.id);
      const busyL = engageBusy === `l-${item.id}`;
      const busyS = engageBusy === `s-${item.id}`;

      return (
        <View style={[styles.contentCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Pressable onPress={() => navigation.navigate('MentorContentDetail', { contentId: item.id })}>
            <Text style={[styles.contentTitle, { color: colors.text }]} numberOfLines={2}>
              {item.title}
            </Text>
            <Text style={[styles.preview, { color: colors.textMuted }]} numberOfLines={3}>
              {previewText(item.body)}
            </Text>
            <Text style={[styles.date, { color: colors.textMuted }]}>{dateLabel}</Text>
            <Text style={[styles.counts, { color: colors.textMuted }]}>
              ❤️ {item.likes ?? 0} · 🔖 {item.saves ?? 0}
            </Text>
          </Pressable>
          <View style={styles.cardActions}>
            <Pressable
              style={styles.iconBtn}
              onPress={() => void toggleLike(item.id, !isLiked)}
              disabled={!!engageBusy}
            >
              {busyL ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Heart size={22} color={isLiked ? colors.secondary : colors.textMuted} fill={isLiked ? colors.secondary : 'transparent'} />
              )}
            </Pressable>
            <Pressable
              style={styles.iconBtn}
              onPress={() => void toggleSave(item.id, !isSaved)}
              disabled={!!engageBusy}
            >
              {busyS ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <Bookmark size={22} color={isSaved ? colors.primary : colors.textMuted} fill={isSaved ? `${colors.primary}33` : 'transparent'} />
              )}
            </Pressable>
          </View>
        </View>
      );
    },
    [colors, engageBusy, liked, navigation, saved, toggleLike, toggleSave],
  );

  const ListHeader = useCallback(() => {
    if (!mentor) return null;
    return (
      <>
        <View style={styles.headerBlock}>
          {mentor.photo_url ? (
            <Image source={{ uri: mentor.photo_url }} style={styles.hero} />
          ) : (
            <View style={[styles.hero, styles.heroPh, { backgroundColor: colors.border }]} />
          )}
          <View style={styles.titleRow}>
            <Text style={[styles.heroName, { color: colors.text, fontSize: typography.size.xl }]}>{mentor.name}</Text>
            {mentor.verified ? <BadgeCheck size={26} color="#2563EB" /> : null}
          </View>
          {mentor.bio ? (
            <Text style={[styles.bio, { color: colors.text, fontSize: typography.size.md }]}>{mentor.bio}</Text>
          ) : (
            <Text style={[styles.bio, { color: colors.textMuted }]}>No bio yet.</Text>
          )}

          <View style={styles.statsRow}>
            <View style={[styles.statCell, { borderColor: colors.border }]}>
              <Text style={[styles.statVal, { color: colors.text }]}>
                {(mentor.followers_count ?? 0).toLocaleString()}
              </Text>
              <Text style={[styles.statLbl, { color: colors.textMuted }]}>Followers</Text>
            </View>
            <View style={[styles.statCell, { borderColor: colors.border }]}>
              <Text style={[styles.statVal, { color: colors.text }]}>{contentCount}</Text>
              <Text style={[styles.statLbl, { color: colors.textMuted }]}>Content</Text>
            </View>
            <View style={[styles.statCell, { borderColor: colors.border }]}>
              <Text style={[styles.statVal, { color: colors.text }]}>{ratingLabel}</Text>
              <Text style={[styles.statLbl, { color: colors.textMuted }]}>Rating</Text>
            </View>
          </View>

          <Pressable
            onPress={() => void onToggleFollow()}
            disabled={followBusy}
            style={[
              styles.followWide,
              following
                ? { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border }
                : { backgroundColor: colors.primary },
            ]}
          >
            {followBusy ? (
              <ActivityIndicator color={following ? colors.primary : '#fff'} />
            ) : (
              <Text style={[styles.followWideLabel, { color: following ? colors.text : '#fff' }]}>
                {following ? 'Unfollow' : 'Follow'}
              </Text>
            )}
          </Pressable>
        </View>

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
          {TAB_LABELS.map((t) => (
            <Pressable
              key={t.key}
              onPress={() => setTab(t.key)}
              style={[
                styles.tabChip,
                {
                  borderColor: tab === t.key ? colors.primary : colors.border,
                  backgroundColor: tab === t.key ? `${colors.primary}18` : colors.card,
                },
              ]}
            >
              <Text style={[styles.tabChipLabel, { color: tab === t.key ? colors.primary : colors.text }]}>
                {t.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
        {listLoading ? (
          <View style={styles.listPad}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : null}
      </>
    );
  }, [
    colors,
    contentCount,
    followBusy,
    following,
    listLoading,
    mentor,
    onToggleFollow,
    ratingLabel,
    tab,
    typography.size.md,
    typography.size.xl,
  ]);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (!mentor) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.textMuted }}>This mentor could not be found.</Text>
      </View>
    );
  }

  return (
    <FlatList
      style={[styles.root, { backgroundColor: colors.background }]}
      data={listLoading ? [] : items}
      keyExtractor={(it) => it.id}
      renderItem={renderItem}
      ListHeaderComponent={ListHeader}
      contentContainerStyle={{
        paddingBottom: spacing.xl + insets.bottom,
        paddingHorizontal: spacing.md,
        gap: spacing.md,
      }}
      ListEmptyComponent={
        listLoading ? null : (
          <Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: 20 }}>
            No posts in this tab yet.
          </Text>
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  headerBlock: { paddingHorizontal: 16, paddingTop: 8, gap: 12 },
  hero: { width: '100%', height: 180, borderRadius: 16 },
  heroPh: {},
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  heroName: { fontWeight: '800', flex: 1 },
  bio: { lineHeight: 22 },
  statsRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  statCell: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  statVal: { fontSize: 18, fontWeight: '800' },
  statLbl: { fontSize: 11, fontWeight: '600', marginTop: 4 },
  followWide: { marginTop: 8, borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  followWideLabel: { fontWeight: '800', fontSize: 16 },
  tabRow: { paddingHorizontal: 16, paddingVertical: 14, gap: 8 },
  tabChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    marginRight: 8,
  },
  tabChipLabel: { fontWeight: '700', fontSize: 13 },
  listPad: { padding: 24 },
  contentCard: { borderRadius: 14, borderWidth: 1, padding: 14, gap: 10 },
  contentTitle: { fontSize: 16, fontWeight: '800' },
  preview: { fontSize: 14, lineHeight: 20 },
  date: { fontSize: 12, marginTop: 6 },
  counts: { fontSize: 12, fontWeight: '600', marginTop: 4 },
  cardActions: { flexDirection: 'row', gap: 16, marginTop: 4 },
  iconBtn: { padding: 4 },
});
