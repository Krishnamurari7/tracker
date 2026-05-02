import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import { supabase } from '@/lib/supabase';
import type { HomeStackParamList } from '@/navigation/types';
import { showArticleOpenInterstitial } from '@/services/interstitialAdService';
import {
  TOPPER_FREE_WEEKLY_ARTICLE_LIMIT,
  canOpenTopperArticleFreeTier,
  recordTopperArticleOpen,
} from '@/services/topperArticleLimitService';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAppTheme } from '@/theme/ThemeProvider';

type MentorRow = { name: string; photo_url: string | null };
export type StoryItem = {
  id: string;
  title: string;
  body: string;
  exam_tag: string | null;
  content_type: string | null;
  mentor: MentorRow | MentorRow[] | null;
};

export function TopperStoriesScreen() {
  const { colors, typography, spacing } = useAppTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const isPremium = useSubscriptionStore((s) => s.isPremium);
  const checkSubscription = useSubscriptionStore((s) => s.checkSubscription);
  const hydrateSubscriptionFromProfile = useSubscriptionStore((s) => s.hydrateFromProfile);

  const [items, setItems] = useState<StoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    hydrateSubscriptionFromProfile();
    void checkSubscription();
  }, [checkSubscription, hydrateSubscriptionFromProfile]);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('mentor_content')
      .select('id,title,body,exam_tag,content_type,mentor:mentors(name,photo_url)')
      .eq('published', true)
      .in('content_type', ['strategy', 'story'])
      .order('created_at', { ascending: false })
      .limit(80);
    if (error) {
      setItems([]);
    } else {
      setItems((data ?? []) as StoryItem[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openArticle = async (contentId: string) => {
    if (!isPremium) {
      const allowed = await canOpenTopperArticleFreeTier();
      if (!allowed) {
        Alert.alert(
          'Weekly limit reached',
          `Free plan includes ${TOPPER_FREE_WEEKLY_ARTICLE_LIMIT} topper articles per week. Go premium for unlimited access.`,
        );
        return;
      }
    }

    if (!isPremium) {
      await showArticleOpenInterstitial();
      await recordTopperArticleOpen();
    }

    navigation.navigate('TopperArticle', { contentId });
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingBottom: insets.bottom }]}>
      {!isPremium ? (
        <Text style={[styles.hint, { color: colors.textMuted, paddingHorizontal: spacing.lg }]}>
          Free: {TOPPER_FREE_WEEKLY_ARTICLE_LIMIT} articles per week · Premium: unlimited
        </Text>
      ) : null}
      {loading ? (
        <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.primary} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
          ListEmptyComponent={
            <Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: spacing.xl }}>
              No topper stories yet. Check back soon.
            </Text>
          }
          renderItem={({ item }) => {
            const mentor = item.mentor ? (Array.isArray(item.mentor) ? item.mentor[0] : item.mentor) : null;
            const preview = item.body.replace(/\s+/g, ' ').trim().slice(0, 120);
            return (
              <Pressable
                onPress={() => {
                  void Haptics.selectionAsync();
                  void openArticle(item.id);
                }}
                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <View style={styles.cardTop}>
                  {mentor?.photo_url ? (
                    <Image source={{ uri: mentor.photo_url }} style={styles.avatar} />
                  ) : (
                    <View style={[styles.avatarPh, { backgroundColor: colors.border }]} />
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.mName, { color: colors.text }]} numberOfLines={1}>
                      {mentor?.name ?? 'Topper'}
                    </Text>
                    <View style={styles.metaRow}>
                      {item.exam_tag ? (
                        <Text style={[styles.examTag, { color: colors.primary }]}>{item.exam_tag}</Text>
                      ) : null}
                      {item.content_type ? (
                        <Text style={[styles.typeTag, { color: colors.textMuted }]}>{item.content_type}</Text>
                      ) : null}
                    </View>
                  </View>
                </View>
                <Text style={[styles.cardTitle, { color: colors.text, fontSize: typography.size.md }]} numberOfLines={2}>
                  {item.title}
                </Text>
                <Text style={[styles.preview, { color: colors.textMuted }]} numberOfLines={2}>
                  {preview}
                  {item.body.length > 120 ? '…' : ''}
                </Text>
              </Pressable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hint: { fontSize: 13, marginTop: 8, marginBottom: 4 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  cardTop: { flexDirection: 'row', gap: 12, marginBottom: 10 },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  avatarPh: { width: 44, height: 44, borderRadius: 22 },
  mName: { fontWeight: '800', fontSize: 16 },
  metaRow: { flexDirection: 'row', gap: 8, marginTop: 4, flexWrap: 'wrap' },
  examTag: { fontWeight: '700', fontSize: 12 },
  typeTag: { fontSize: 12, textTransform: 'capitalize' },
  cardTitle: { fontWeight: '700', lineHeight: 22 },
  preview: { marginTop: 8, fontSize: 13, lineHeight: 18 },
});
