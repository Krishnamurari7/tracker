import { format, parseISO } from 'date-fns';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import { BadgeCheck, Bookmark, Heart, Share2 } from 'lucide-react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';

import { supabase } from '@/lib/supabase';
import {
  MENTOR_ARTICLES_PER_WEEK_FREE,
  evaluateMentorArticleAccess,
  fetchUserLikedContentIds,
  fetchUserSavedContentIds,
  recordMentorArticleOpen,
  setContentLiked,
  setContentSaved,
} from '@/services/mentorService';
import type { ProfileStackParamList } from '@/navigation/types';
import { useAuthStore } from '@/stores/authStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { MentorContent } from '@/types/database.types';

type MentorMini = {
  id: string;
  name: string;
  photo_url: string | null;
  verified: boolean | null;
};

type Row = MentorContent & { mentor: MentorMini | MentorMini[] | null };

function normalizeMentor(m: Row['mentor']): MentorMini | null {
  if (!m) return null;
  return Array.isArray(m) ? m[0] ?? null : m;
}

function bodyParagraphs(body: string): string[] {
  return body
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export function MentorContentDetailScreen() {
  const { colors, typography, spacing } = useAppTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList>>();
  const route = useRoute<RouteProp<ProfileStackParamList, 'MentorContentDetail'>>();
  const { contentId } = route.params;

  const user = useAuthStore((s) => s.user);
  const isPremium = useSubscriptionStore((s) => s.isPremium);

  const [row, setRow] = useState<Row | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessAllowed, setAccessAllowed] = useState(true);
  const [accessReason, setAccessReason] = useState<'LIMIT' | 'AUTH' | null>(null);
  const [liked, setLiked] = useState(false);
  const [saved, setSaved] = useState(false);
  const [engageBusy, setEngageBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();
      const uid = authUser?.id ?? null;

      const access = await evaluateMentorArticleAccess({
        userId: uid,
        contentId,
        isPremium,
      });
      setAccessAllowed(access.allowed);
      setAccessReason(access.allowed ? null : access.reason);

      const { data, error } = await supabase
        .from('mentor_content')
        .select('*, mentor:mentors(id,name,photo_url,verified)')
        .eq('id', contentId)
        .eq('published', true)
        .maybeSingle();

      if (error || !data) {
        Toast.show({ type: 'error', text1: error?.message ?? 'Content not found' });
        setRow(null);
        setLoading(false);
        return;
      }

      setRow(data as Row);

      if (access.allowed && uid) {
        await recordMentorArticleOpen(uid, contentId, access.weekStart);
      }

      if (uid) {
        const [lk, sv] = await Promise.all([
          fetchUserLikedContentIds(uid, [contentId]),
          fetchUserSavedContentIds(uid, [contentId]),
        ]);
        setLiked(lk.has(contentId));
        setSaved(sv.has(contentId));
      } else {
        setLiked(false);
        setSaved(false);
      }
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Could not load' });
    } finally {
      setLoading(false);
    }
  }, [contentId, isPremium]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    navigation.setOptions({ title: row?.title ? 'Article' : 'Article' });
  }, [navigation, row?.title]);

  const mentor = row ? normalizeMentor(row.mentor) : null;
  const dateLabel = row?.created_at ? format(parseISO(row.created_at), 'dd MMM yyyy') : '';

  const onShare = useCallback(async () => {
    if (!row) return;
    try {
      const snippet = accessAllowed
        ? `${row.body.slice(0, 280)}${row.body.length > 280 ? '…' : ''}`
        : 'Open in ExamReady to read more.';
      await Share.share({
        title: row.title,
        message: `${row.title}\n\n${snippet}`,
      });
    } catch {
      /* user dismissed */
    }
  }, [accessAllowed, row]);

  const onToggleLike = useCallback(async () => {
    if (!user?.id) {
      Toast.show({ type: 'info', text1: 'Sign in to like' });
      return;
    }
    if (!accessAllowed) return;
    const next = !liked;
    setLiked(next);
    setRow((prev) => (prev ? { ...prev, likes: Math.max(0, (prev.likes ?? 0) + (next ? 1 : -1)) } : prev));
    setEngageBusy(true);
    try {
      await setContentLiked(user.id, contentId, next);
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Like failed' });
      void load();
    } finally {
      setEngageBusy(false);
    }
  }, [accessAllowed, contentId, liked, load, user?.id]);

  const onToggleSave = useCallback(async () => {
    if (!user?.id) {
      Toast.show({ type: 'info', text1: 'Sign in to save' });
      return;
    }
    if (!accessAllowed) return;
    const next = !saved;
    setSaved(next);
    setRow((prev) => (prev ? { ...prev, saves: Math.max(0, (prev.saves ?? 0) + (next ? 1 : -1)) } : prev));
    setEngageBusy(true);
    try {
      await setContentSaved(user.id, contentId, next);
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Save failed' });
      void load();
    } finally {
      setEngageBusy(false);
    }
  }, [accessAllowed, contentId, load, saved, user?.id]);

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (!row) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.textMuted }}>This article is unavailable.</Text>
      </View>
    );
  }

  const showBody = accessAllowed;

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: colors.background }]}
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xxl + insets.bottom }}
    >
      <Pressable
        onPress={() => mentor && navigation.navigate('MentorDetail', { mentorId: mentor.id })}
        disabled={!mentor}
        style={styles.authorRow}
      >
        {mentor?.photo_url ? (
          <Image source={{ uri: mentor.photo_url }} style={styles.authorPhoto} />
        ) : (
          <View style={[styles.authorPhoto, { backgroundColor: colors.border }]} />
        )}
        <View style={{ flex: 1 }}>
          <View style={styles.nameRow}>
            <Text style={[styles.authorName, { color: colors.text }]}>{mentor?.name ?? 'Mentor'}</Text>
            {mentor?.verified ? <BadgeCheck size={18} color="#2563EB" /> : null}
          </View>
          {dateLabel ? <Text style={[styles.date, { color: colors.textMuted }]}>{dateLabel}</Text> : null}
        </View>
      </Pressable>

      <Text style={[styles.title, { color: colors.text, fontSize: typography.size.xl }]}>{row.title}</Text>

      {!showBody && accessReason === 'AUTH' ? (
        <View style={[styles.gate, { borderColor: colors.border, backgroundColor: colors.card }]}>
          <Text style={[styles.gateText, { color: colors.text }]}>Sign in to read mentor articles and track your weekly free reads.</Text>
        </View>
      ) : null}

      {!showBody && accessReason === 'LIMIT' ? (
        <View style={[styles.gate, { borderColor: colors.border, backgroundColor: colors.card }]}>
          <Text style={[styles.gateText, { color: colors.text }]}>
            Free plan includes {MENTOR_ARTICLES_PER_WEEK_FREE} full mentor articles per week. Upgrade for unlimited access.
          </Text>
          <Pressable
            style={[styles.upgradeBtn, { backgroundColor: colors.primary }]}
            onPress={() => navigation.navigate('Subscription')}
          >
            <Text style={styles.upgradeBtnLabel}>Upgrade to Premium</Text>
          </Pressable>
        </View>
      ) : null}

      {showBody
        ? bodyParagraphs(row.body).map((para, i) => (
            <Text
              key={i}
              style={[styles.para, { color: colors.text, fontSize: typography.size.md, lineHeight: 24 }]}
            >
              {para}
            </Text>
          ))
        : null}

      {showBody ? (
        <View style={[styles.actionBar, { borderTopColor: colors.border }]}>
          <Pressable style={styles.actionBtn} onPress={() => void onToggleLike()} disabled={engageBusy}>
            {engageBusy ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <>
                <Heart size={24} color={liked ? colors.secondary : colors.text} fill={liked ? colors.secondary : 'transparent'} />
                <Text style={[styles.actionLabel, { color: colors.text }]}>{row.likes ?? 0}</Text>
              </>
            )}
          </Pressable>
          <Pressable style={styles.actionBtn} onPress={() => void onToggleSave()} disabled={engageBusy}>
            <Bookmark size={24} color={saved ? colors.primary : colors.text} fill={saved ? `${colors.primary}33` : 'transparent'} />
            <Text style={[styles.actionLabel, { color: colors.text }]}>{row.saves ?? 0}</Text>
          </Pressable>
          <Pressable style={styles.actionBtn} onPress={() => void onShare()}>
            <Share2 size={24} color={colors.text} />
            <Text style={[styles.actionLabel, { color: colors.text }]}>Share</Text>
          </Pressable>
        </View>
      ) : (
        <View style={[styles.actionBar, { borderTopColor: colors.border }]}>
          <Pressable style={styles.actionBtn} onPress={() => void onShare()}>
            <Share2 size={24} color={colors.text} />
            <Text style={[styles.actionLabel, { color: colors.text }]}>Share</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  authorRow: { flexDirection: 'row', gap: 12, marginBottom: 16 },
  authorPhoto: { width: 52, height: 52, borderRadius: 26 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  authorName: { fontSize: 17, fontWeight: '800', flex: 1 },
  date: { fontSize: 12, marginTop: 4 },
  title: { fontWeight: '800', marginBottom: 16, lineHeight: 30 },
  para: { marginBottom: 14 },
  gate: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    gap: 12,
    marginBottom: 16,
  },
  gateText: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
  upgradeBtn: { borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  upgradeBtnLabel: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
  actionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginTop: 28,
    paddingTop: 18,
    borderTopWidth: 1,
  },
  actionBtn: { alignItems: 'center', gap: 6, minWidth: 72 },
  actionLabel: { fontSize: 12, fontWeight: '700' },
});
