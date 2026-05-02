import { format, parseISO } from 'date-fns';
import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import { useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';

import { supabase } from '@/lib/supabase';
import type { HomeStackParamList } from '@/navigation/types';
import { navigateToProfileStackScreen } from '@/navigation/navigationRef';
import {
  MENTOR_ARTICLES_PER_WEEK_FREE,
  evaluateMentorArticleAccess,
  recordMentorArticleOpen,
} from '@/services/mentorService';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAppTheme } from '@/theme/ThemeProvider';

type MentorRow = { name: string; photo_url: string | null };
type ContentRow = {
  id: string;
  title: string;
  body: string;
  exam_tag: string | null;
  content_type: string | null;
  created_at: string | null;
  mentor: MentorRow | MentorRow[] | null;
};

function bodyParagraphs(body: string): string[] {
  return body
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
}

export function TopperArticleScreen() {
  const { colors, typography, spacing } = useAppTheme();
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<HomeStackParamList, 'TopperArticle'>>();
  const { contentId } = route.params;
  const isPremium = useSubscriptionStore((s) => s.isPremium);

  const [row, setRow] = useState<ContentRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [accessAllowed, setAccessAllowed] = useState(true);
  const [accessReason, setAccessReason] = useState<'LIMIT' | 'AUTH' | null>(null);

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
        .select('id,title,body,exam_tag,content_type,created_at,mentor:mentors(name,photo_url)')
        .eq('id', contentId)
        .eq('published', true)
        .maybeSingle();
      if (error || !data) {
        Toast.show({ type: 'error', text1: error?.message ?? 'Article not found' });
        setRow(null);
      } else {
        setRow(data as ContentRow);
      }

      if (access.allowed && uid) {
        await recordMentorArticleOpen(uid, contentId, access.weekStart);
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

  const mentor = row?.mentor ? (Array.isArray(row.mentor) ? row.mentor[0] : row.mentor) : null;
  const dateLabel = row?.created_at ? format(parseISO(row.created_at), 'dd MMM yyyy') : '';
  const showBody = accessAllowed;

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: colors.background }]}
      contentContainerStyle={{ padding: spacing.lg, paddingBottom: spacing.xl + insets.bottom }}
    >
      {loading ? (
        <Text style={{ color: colors.textMuted }}>Loading…</Text>
      ) : row ? (
        <>
          <View style={styles.headRow}>
            {mentor?.photo_url ? (
              <Image source={{ uri: mentor.photo_url }} style={styles.photo} />
            ) : (
              <View style={[styles.photoPlaceholder, { backgroundColor: colors.border }]} />
            )}
            <View style={{ flex: 1 }}>
              <Text style={[styles.name, { color: colors.text }]}>{mentor?.name ?? 'Topper'}</Text>
              {row.exam_tag ? (
                <Text style={[styles.tag, { color: colors.primary }]}>{row.exam_tag}</Text>
              ) : null}
              {dateLabel ? <Text style={[styles.date, { color: colors.textMuted }]}>{dateLabel}</Text> : null}
            </View>
          </View>
          <Text style={[styles.title, { color: colors.text, fontSize: typography.size.xl }]}>{row.title}</Text>

          {!showBody && accessReason === 'AUTH' ? (
            <View style={[styles.gate, { borderColor: colors.border, backgroundColor: colors.card }]}>
              <Text style={[styles.gateText, { color: colors.text }]}>
                Sign in to read mentor articles and use your free weekly reads.
              </Text>
            </View>
          ) : null}

          {!showBody && accessReason === 'LIMIT' ? (
            <View style={[styles.gate, { borderColor: colors.border, backgroundColor: colors.card }]}>
              <Text style={[styles.gateText, { color: colors.text }]}>
                Free plan includes {MENTOR_ARTICLES_PER_WEEK_FREE} full mentor articles per week. Upgrade for unlimited
                access.
              </Text>
              <Pressable
                style={[styles.upgradeBtn, { backgroundColor: colors.primary }]}
                onPress={() => navigateToProfileStackScreen('Subscription')}
              >
                <Text style={styles.upgradeBtnLabel}>Upgrade to Premium</Text>
              </Pressable>
            </View>
          ) : null}

          {showBody
            ? bodyParagraphs(row.body).map((para, i) => (
                <Text
                  key={i}
                  style={[styles.body, { color: colors.text, fontSize: typography.size.md, lineHeight: 24 }]}
                >
                  {para}
                </Text>
              ))
            : null}
        </>
      ) : (
        <Text style={{ color: colors.textMuted }}>This story could not be loaded.</Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headRow: { flexDirection: 'row', gap: 14, marginBottom: 20 },
  photo: { width: 56, height: 56, borderRadius: 28 },
  photoPlaceholder: { width: 56, height: 56, borderRadius: 28 },
  name: { fontWeight: '800', fontSize: 18 },
  tag: { fontWeight: '700', marginTop: 4, fontSize: 13 },
  date: { marginTop: 4, fontSize: 12 },
  title: { fontWeight: '800', marginBottom: 14, lineHeight: 30 },
  body: { marginBottom: 14 },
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
});
