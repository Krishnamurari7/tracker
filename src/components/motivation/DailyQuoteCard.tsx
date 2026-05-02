import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { useMemo } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Defs, Pattern, Rect } from 'react-native-svg';

import enMessages from '@/i18n/en.json';
import hiMessages from '@/i18n/hi.json';
import { getMessages } from '@/i18n';
import { quoteDisplayText, quoteShareMessage } from '@/services/quoteService';
import type { AppLanguage } from '@/stores/settingsStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { Quote } from '@/types/database.types';

type Props = {
  quote: Quote | null;
  saved: boolean;
  loading: boolean;
  language: AppLanguage;
  onSave: () => void;
  onOpenDetail: () => void;
};

function DotPattern({ color }: { color: string }) {
  return (
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
      <Defs>
        <Pattern id="dots" x="0" y="0" width="18" height="18" patternUnits="userSpaceOnUse">
          <Circle cx="2" cy="2" r="1.2" fill={color} opacity={0.22} />
        </Pattern>
      </Defs>
      <Rect width="100%" height="100%" fill="url(#dots)" />
    </Svg>
  );
}

export function DailyQuoteCard({ quote, saved, loading, language, onSave, onOpenDetail }: Props) {
  const { colors, typography } = useAppTheme();
  const t = useMemo(() => getMessages(enMessages, hiMessages, language).motivation, [language]);

  const onShare = async () => {
    if (!quote) return;
    await Haptics.selectionAsync();
    const msg = quoteShareMessage(quote, language);
    await Share.share({ message: msg });
  };

  const onSavePress = async () => {
    await Haptics.selectionAsync();
    onSave();
  };

  const display = quote ? quoteDisplayText(quote, language) : null;
  const author = quote?.author?.trim() || 'Unknown';

  return (
    <Pressable
      onPress={() => {
        if (quote) void Haptics.selectionAsync();
        if (quote) onOpenDetail();
      }}
      style={({ pressed }) => [{ opacity: pressed && quote ? 0.92 : 1 }]}
    >
      <LinearGradient
        colors={[`${colors.primary}12`, colors.card, `${colors.secondary}10`]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.card, { borderColor: colors.border }]}
      >
        <View style={[styles.patternWrap, { borderRadius: 18 }]} pointerEvents="none">
          <DotPattern color={colors.primary} />
        </View>
        {loading ? (
          <View style={[styles.skeleton, { backgroundColor: colors.border }]} />
        ) : (
          <>
            <Text style={[styles.quoteMark, { color: `${colors.primary}55` }]}>"</Text>
            <Text
              style={[
                styles.quoteText,
                {
                  color: colors.text,
                  fontSize: typography.size.xl,
                },
              ]}
            >
              {display ?? t.dailyFallback}
            </Text>
            <Text style={[styles.author, { color: colors.textMuted }]}>— {author}</Text>
            <View style={styles.actions}>
              <Pressable
                onPress={(e) => {
                  e?.stopPropagation?.();
                  void onSavePress();
                }}
                style={[styles.actionBtn, { borderColor: colors.border, backgroundColor: `${colors.card}cc` }]}
              >
                <Text style={[styles.actionEmoji, { opacity: saved ? 1 : 0.55 }]} accessibilityLabel={saved ? t.saved : t.save}>
                  ❤️
                </Text>
                <Text style={[styles.actionLabel, { color: saved ? '#FF6584' : colors.textMuted }]}>
                  {saved ? t.saved : t.save}
                </Text>
              </Pressable>
              <Pressable
                onPress={(e) => {
                  e?.stopPropagation?.();
                  void onShare();
                }}
                style={[styles.actionBtn, { borderColor: colors.border, backgroundColor: `${colors.card}cc` }]}
              >
                <Text style={styles.actionEmoji}>📤</Text>
                <Text style={[styles.actionLabel, { color: colors.textMuted }]}>{t.share}</Text>
              </Pressable>
            </View>
          </>
        )}
      </LinearGradient>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 20,
    paddingBottom: 16,
    overflow: 'hidden',
    minHeight: 140,
  },
  patternWrap: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
  },
  skeleton: {
    height: 96,
    borderRadius: 12,
    marginTop: 8,
  },
  quoteMark: {
    fontSize: 42,
    lineHeight: 46,
    fontFamily: 'Georgia',
    marginBottom: -12,
  },
  quoteText: {
    fontStyle: 'italic',
    lineHeight: 32,
    fontFamily: 'Georgia',
    fontWeight: '500',
  },
  actionEmoji: {
    fontSize: 18,
  },
  author: {
    marginTop: 14,
    fontSize: 15,
    fontWeight: '600',
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 18,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  actionLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
});
