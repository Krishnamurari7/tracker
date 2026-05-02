import * as Haptics from 'expo-haptics';
import { Trash2 } from 'lucide-react-native';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { Swipeable } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import { supabase } from '@/lib/supabase';
import { navigateToQuoteDetail } from '@/navigation/navigationRef';
import { quoteDisplayText } from '@/services/quoteService';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { Quote } from '@/types/database.types';

type Row = {
  quote_id: string;
  saved_at: string | null;
  quote: Quote | null;
};

export function SavedQuotesScreen() {
  const { colors, typography, spacing } = useAppTheme();
  const insets = useSafeAreaInsets();
   const user = useAuthStore((s) => s.user);
  const language = useSettingsStore((s) => s.language);

  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const uid = user?.id ?? (await supabase.auth.getUser()).data.user?.id;
    if (!uid) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from('user_saved_quotes')
      .select('quote_id, saved_at, quote:quotes(*)')
      .eq('user_id', uid)
      .order('saved_at', { ascending: false });
    if (error) {
      Toast.show({ type: 'error', text1: error.message });
      setLoading(false);
      return;
    }
    const parsed: Row[] = (data ?? [])
      .filter((r): r is typeof r & { quote_id: string } => Boolean(r.quote_id))
      .map((r) => {
        const q = r.quote;
        const quote = Array.isArray(q) ? q[0] : q;
        return { quote_id: r.quote_id, saved_at: r.saved_at, quote: quote ?? null };
      });
    setRows(parsed);
    setLoading(false);
  }, [user?.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const unsave = async (quoteId: string) => {
    const uid = user?.id ?? (await supabase.auth.getUser()).data.user?.id;
    if (!uid) return;
    await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    const { error } = await supabase.from('user_saved_quotes').delete().eq('user_id', uid).eq('quote_id', quoteId);
    if (error) {
      Toast.show({ type: 'error', text1: error.message });
      return;
    }
    setRows((prev) => prev.filter((r) => r.quote_id !== quoteId));
  };

  const renderRight = (quoteId: string) => (
    <Pressable
      onPress={() => void unsave(quoteId)}
      style={[styles.swipeDelete, { backgroundColor: '#DC2626' }]}
    >
      <Trash2 size={22} color="#FFFFFF" />
      <Text style={styles.swipeDeleteLabel}>Unsave</Text>
    </Pressable>
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingBottom: insets.bottom }]}>
      {loading ? (
        <ActivityIndicator style={{ marginTop: spacing.xl }} color={colors.primary} />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={(item) => item.quote_id}
          contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}
          ListEmptyComponent={
            <Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: spacing.xl }}>
              No saved quotes yet. Save one from your daily quote card.
            </Text>
          }
          renderItem={({ item }) => {
            const q = item.quote;
            if (!q) return null;
            const text = quoteDisplayText(q, language);
            return (
              <Swipeable renderRightActions={() => renderRight(item.quote_id)} overshootRight={false}>
                <Pressable
                  onPress={() => {
                    void Haptics.selectionAsync();
                    navigateToQuoteDetail({ initialQuote: q });
                  }}
                  style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <Text style={[styles.cardQuote, { color: colors.text, fontSize: typography.size.md }]} numberOfLines={4}>
                    {text}
                  </Text>
                  <Text style={[styles.cardAuthor, { color: colors.textMuted }]}>— {q.author ?? 'Unknown'}</Text>
                </Pressable>
              </Swipeable>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  cardQuote: {
    fontStyle: 'italic',
    lineHeight: 22,
    fontFamily: 'Georgia',
  },
  cardAuthor: { marginTop: 10, fontWeight: '600', fontSize: 14 },
  swipeDelete: {
    justifyContent: 'center',
    alignItems: 'center',
    width: 88,
    borderRadius: 16,
    marginLeft: 8,
    gap: 4,
  },
  swipeDeleteLabel: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
});
