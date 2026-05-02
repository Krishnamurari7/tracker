import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { navigateToProfileStackScreen } from '@/navigation/navigationRef';
import type { RootStackParamList } from '@/navigation/types';
import { ScreenShell } from '@/screens/common/ScreenShell';
import { QuoteDetailModalScreen } from '@/screens/modals/QuoteDetailModalScreen';
import { PremiumUpgradeScreen } from '@/screens/premium/PremiumUpgradeScreen';
import { refreshNotificationBadgeCount } from '@/services/notificationHandler';
import { useNotificationInboxStore } from '@/stores/notificationInboxStore';
import { useAppTheme } from '@/theme/ThemeProvider';

export function PremiumUpgradeModal() {
  return <PremiumUpgradeScreen />;
}

export const QuoteDetailModal = QuoteDetailModalScreen;

export function ShareModal() {
  return <ScreenShell title="Share" />;
}

export function NotificationSettingsModal() {
  const { colors, spacing, typography } = useAppTheme();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const items = useNotificationInboxStore((s) => s.items);
  const unreadCount = useNotificationInboxStore((s) => s.unreadCount);
  const markAllReadStore = useNotificationInboxStore((s) => s.markAllRead);
  const clearAllStore = useNotificationInboxStore((s) => s.clearAll);

  const markAllRead = () => {
    markAllReadStore();
    void refreshNotificationBadgeCount();
  };

  const clearAll = () => {
    clearAllStore();
    void refreshNotificationBadgeCount();
  };

  return (
    <View
      style={[
        styles.wrap,
        {
          backgroundColor: colors.background,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.xl,
        },
      ]}
    >
      <Text style={[styles.title, { color: colors.text, fontSize: typography.size.xl }]}>
        Notifications
      </Text>
      <Text style={[styles.subtitle, { color: colors.textMuted, fontSize: typography.size.md, marginTop: spacing.sm }]}>
        Latest alerts and reminders are shown here.
      </Text>
      <Text style={[styles.subtitle, { color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.sm }]}>
        Unread: {unreadCount}
      </Text>

      <View style={[styles.actionsRow, { marginTop: spacing.md }]}>
        <Pressable
          accessibilityRole="button"
          onPress={markAllRead}
          style={[styles.smallBtn, { borderColor: colors.border, backgroundColor: colors.card }]}
        >
          <Text style={[styles.smallBtnLabel, { color: colors.text }]}>Mark all read</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={clearAll}
          style={[styles.smallBtn, { borderColor: colors.danger, backgroundColor: colors.card }]}
        >
          <Text style={[styles.smallBtnLabel, { color: colors.danger }]}>Clear</Text>
        </Pressable>
      </View>

      <View style={[styles.listWrap, { borderColor: colors.border, backgroundColor: colors.card, marginTop: spacing.md }]}>
        <ScrollView contentContainerStyle={{ padding: spacing.sm, gap: spacing.sm }}>
          {items.length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>No notifications yet.</Text>
          ) : (
            items.map((item) => (
              <View
                key={item.id}
                style={[
                  styles.notificationRow,
                  {
                    borderColor: item.unread ? colors.primary : colors.border,
                    backgroundColor: item.unread ? `${colors.primary}12` : colors.background,
                  },
                ]}
              >
                <Text style={[styles.nTitle, { color: colors.text }]} numberOfLines={1}>
                  {item.title || 'Notification'}
                </Text>
                {item.body ? (
                  <Text style={[styles.nBody, { color: colors.textMuted }]} numberOfLines={3}>
                    {item.body}
                  </Text>
                ) : null}
                <Text style={[styles.nTime, { color: colors.textMuted }]}>
                  {new Date(item.createdAt).toLocaleString()}
                </Text>
              </View>
            ))
          )}
        </ScrollView>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={() => {
          navigation.goBack();
          navigateToProfileStackScreen('Settings');
        }}
        style={({ pressed }) => [
          styles.cta,
          {
            marginTop: spacing.lg,
            borderColor: colors.primary,
            backgroundColor: `${colors.primary}18`,
            opacity: pressed ? 0.86 : 1,
          },
        ]}
      >
        <Text style={[styles.ctaLabel, { color: colors.primary, fontSize: typography.size.md }]}>
          Open full notification settings
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'flex-start' },
  title: { fontWeight: '800' },
  subtitle: { lineHeight: 22 },
  actionsRow: { flexDirection: 'row', gap: 8 },
  smallBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallBtnLabel: { fontWeight: '700' },
  listWrap: {
    borderWidth: 1,
    borderRadius: 12,
    minHeight: 180,
    maxHeight: 260,
  },
  emptyText: { textAlign: 'center', paddingVertical: 24, fontWeight: '600' },
  notificationRow: { borderWidth: 1, borderRadius: 10, padding: 10, gap: 4 },
  nTitle: { fontWeight: '700', fontSize: 14 },
  nBody: { fontSize: 13, lineHeight: 18 },
  nTime: { fontSize: 11, fontWeight: '600' },
  cta: {
    borderWidth: 1.2,
    borderRadius: 12,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  ctaLabel: { fontWeight: '700', textAlign: 'center' },
});
