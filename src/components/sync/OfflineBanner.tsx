import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getIsOnline, subscribeNetworkStatus } from '@/lib/networkState';
import enMessages from '@/i18n/en.json';
import hiMessages from '@/i18n/hi.json';
import { getMessages } from '@/i18n';
import { useSettingsStore } from '@/stores/settingsStore';
import { useAppTheme } from '@/theme/ThemeProvider';

export function OfflineBanner() {
  const { colors, typography } = useAppTheme();
  const insets = useSafeAreaInsets();
  const language = useSettingsStore((s) => s.language);
  const messages = getMessages(enMessages, hiMessages, language);
  const [offline, setOffline] = useState(() => !getIsOnline());

  useEffect(() => subscribeNetworkStatus((online) => setOffline(!online)), []);

  if (!offline) return null;

  return (
    <View
      pointerEvents="none"
      style={[
        styles.wrap,
        {
          paddingTop: insets.top + 6,
          backgroundColor: colors.card,
          borderBottomColor: colors.border,
        },
      ]}
    >
      <Text style={[styles.text, { color: colors.text, fontSize: typography.size.sm }]}>
        {messages.backup.offlineBanner}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 50,
    paddingHorizontal: 16,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  text: {
    textAlign: 'center',
    fontWeight: '600',
  },
});
