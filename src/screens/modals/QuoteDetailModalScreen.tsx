import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { Camera, Copy, MessageCircle, Send, Share2, X } from 'lucide-react-native';
import { Alert, Linking, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

import enMessages from '@/i18n/en.json';
import hiMessages from '@/i18n/hi.json';
import { getMessages } from '@/i18n';
import { supabase } from '@/lib/supabase';
import type { RootStackParamList } from '@/navigation/types';
import { isAdRewardActive } from '@/lib/adRewardStorage';
import {
  fetchAnotherRandomQuote,
  quoteDisplayText,
  quoteShareMessage,
  type QuoteFetchContext,
} from '@/services/quoteService';
import { showRewardedForPerk } from '@/services/rewardedAdService';
import { useExamStore } from '@/stores/examStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { Quote } from '@/types/database.types';

type Route = {
  key: string;
  name: 'QuoteDetailModal';
  params: RootStackParamList['QuoteDetailModal'];
};

function ModalDotPattern() {
  return (
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <Pattern id="modalDots" x="0" y="0" width="22" height="22" patternUnits="userSpaceOnUse">
          <Circle cx="3" cy="3" r="1.1" fill="#FFFFFF" opacity={0.12} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#modalDots)" />
    </Svg>
  );
}

export function QuoteDetailModalScreen() {
  const { colors, typography } = useAppTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute() as Route;
  const language = useSettingsStore((s) => s.language);
  const t = useMemo(() => getMessages(enMessages, hiMessages, language).motivation, [language]);
  const preferredStudyTime = useSettingsStore((s) => s.preferredStudyTime);
  const userExams = useExamStore((s) => s.userExams);
  const isPremium = useSubscriptionStore((s) => s.isPremium);

  const initial = route.params?.initialQuote;
  const quoteId = route.params?.quoteId;

  const [quote, setQuote] = useState<Quote | null>(initial ?? null);
  const [loading, setLoading] = useState(!initial && Boolean(quoteId));
  const [shareUnlocked, setShareUnlocked] = useState(false);

  const examHint = userExams[0]?.exam?.name ?? null;
  const ctx: QuoteFetchContext = {
    preferredStudyTime,
    examHint,
  };

  const loadById = useCallback(async () => {
    if (!quoteId) return;
    setLoading(true);
    const { data, error } = await supabase.from('quotes').select('*').eq('id', quoteId).eq('is_active', true).maybeSingle();
    if (!error && data) setQuote(data);
    setLoading(false);
  }, [quoteId]);

  useEffect(() => {
    if (initial) {
      setQuote(initial);
      setLoading(false);
      return;
    }
    if (quoteId) void loadById();
  }, [initial, quoteId, loadById]);

  useEffect(() => {
    void isAdRewardActive('quote_share').then(setShareUnlocked);
  }, []);

  const shareMsg = quote ? quoteShareMessage(quote, language) : '';
  const canShare = isPremium || shareUnlocked;

  const runShare = (fn: () => void | Promise<void>) => {
    void fn();
  };

  const requireShare = (fn: () => void | Promise<void>) => {
    if (canShare) {
      runShare(fn);
      return;
    }
    Alert.alert(
      'Share quotes',
      'Watch a short video to unlock sharing for 24 hours.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Watch ad',
          onPress: () =>
            void (async () => {
              const ok = await showRewardedForPerk('quote_share');
              if (ok) {
                setShareUnlocked(true);
                runShare(fn);
                return;
              }
              Toast.show({ type: 'error', text1: 'Ad not available', text2: 'Try again soon.' });
            })(),
        },
      ],
    );
  };

  const onShareGeneric = async () => {
    if (!quote) return;
    await Share.share({ message: shareMsg });
  };

  const onWhatsApp = async () => {
    if (!quote) return;
    const text = encodeURIComponent(shareMsg);
    const appUrl = `whatsapp://send?text=${text}`;
    if (await Linking.canOpenURL(appUrl)) {
      await Linking.openURL(appUrl);
      return;
    }
    await Linking.openURL(`https://wa.me/?text=${text}`);
  };

  const onTelegram = async () => {
    if (!quote) return;
    const text = encodeURIComponent(shareMsg);
    await Linking.openURL(`https://t.me/share/url?url=&text=${text}`);
  };

  const onInstagram = async () => {
    await Share.share({ message: shareMsg }).catch(() => Linking.openURL('https://www.instagram.com/'));
  };

  const onCopy = async () => {
    if (!quote) return;
    await Clipboard.setStringAsync(shareMsg);
    Toast.show({ type: 'success', text1: t.copyToast });
  };

  const onNext = async () => {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const next = await fetchAnotherRandomQuote(ctx, quote?.id);
    if (next) {
      setQuote(next);
      return;
    }
    Toast.show({ type: 'info', text1: t.noMoreQuotes });
  };

  const body = quote ? quoteDisplayText(quote, language) : '';
  const author = quote?.author?.trim() ?? 'Unknown';

  const shareItems = [
    { key: 'wa', label: t.whatsapp, icon: MessageCircle, onPress: () => requireShare(() => void onWhatsApp()) },
    { key: 'ig', label: t.instagram, icon: Camera, onPress: () => requireShare(() => void onInstagram()) },
    { key: 'tg', label: t.telegram, icon: Send, onPress: () => requireShare(() => void onTelegram()) },
    { key: 'cp', label: t.copyText, icon: Copy, onPress: () => requireShare(() => void onCopy()) },
  ] as const;

  return (
    <LinearGradient
      colors={['#1a1040', '#4c1d95', '#7c3aed', '#c084fc']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.gradient}
    >
      <ModalDotPattern />
      <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <Pressable
          onPress={() => navigation.goBack()}
          style={[styles.closeBtn, { backgroundColor: 'rgba(255,255,255,0.15)' }]}
          hitSlop={12}
        >
          <X size={22} color="#FFFFFF" />
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 28 }]}
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <Text style={styles.loadingText}>{t.loading}</Text>
        ) : (
          <>
            <View style={styles.quoteBlock}>
              <Text style={[styles.quoteText, { fontSize: typography.size.xl + 2 }]}>{body}</Text>
              <Text style={styles.author}>— {author}</Text>
            </View>

            <Text style={styles.shareHeading}>{t.shareHeading}</Text>
            <View style={styles.shareRow}>
              {shareItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => void item.onPress()}
                    style={[styles.shareChip, { borderColor: 'rgba(255,255,255,0.35)' }]}
                  >
                    <Icon size={22} color="#FFFFFF" />
                    <Text style={styles.shareLabel}>{item.label}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={() => requireShare(() => void onShareGeneric())}
              style={[styles.secondaryShare, { borderColor: 'rgba(255,255,255,0.4)' }]}
            >
              <Share2 size={18} color="#FFFFFF" />
              <Text style={styles.secondaryShareText}>{t.moreShare}</Text>
            </Pressable>

            <Pressable
              onPress={() => void onNext()}
              style={[styles.nextBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={styles.nextBtnText}>{t.nextQuote}</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 22,
    justifyContent: 'center',
  },
  loadingText: { color: '#FFFFFF', textAlign: 'center', fontSize: 16 },
  quoteBlock: { alignItems: 'center', marginTop: 12 },
  quoteText: {
    color: '#FFFFFF',
    textAlign: 'center',
    lineHeight: 36,
    fontStyle: 'italic',
    fontFamily: 'Georgia',
    fontWeight: '500',
  },
  author: {
    marginTop: 20,
    color: 'rgba(255,255,255,0.85)',
    fontSize: 17,
    fontWeight: '600',
  },
  shareHeading: {
    marginTop: 36,
    color: 'rgba(255,255,255,0.75)',
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  shareRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
    marginTop: 14,
  },
  shareChip: {
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    minWidth: '42%',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.12)',
  },
  shareLabel: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
  secondaryShare: {
    marginTop: 18,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1,
  },
  secondaryShareText: { color: '#FFFFFF', fontWeight: '600' },
  nextBtn: {
    marginTop: 28,
    paddingVertical: 16,
    borderRadius: 14,
    alignItems: 'center',
  },
  nextBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 16 },
});
