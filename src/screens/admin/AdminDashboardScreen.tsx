import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { ProfileStackParamList } from '@/navigation/types';

type AdminToolScreen = Exclude<
  keyof ProfileStackParamList,
  | 'Profile'
  | 'EditProfile'
  | 'MyExams'
  | 'SyllabusTracker'
  | 'RevisionSchedule'
  | 'Achievements'
  | 'Leaderboard'
  | 'MentorList'
  | 'MentorDetail'
  | 'MentorContentDetail'
  | 'PYQ'
  | 'Settings'
  | 'Subscription'
  | 'Feedback'
  | 'AdminDashboard'
  | 'AdminUserDetail'
>;
import { fetchAdminDashboardStats, type AdminDashboardStats } from '@/services/adminService';
import { AdminAccessDeniedFallback, useAdminAccessGuard } from '@/screens/admin/useAdminAccessGuard';
import { useAppTheme } from '@/theme/ThemeProvider';

export function AdminDashboardScreen() {
  const isStaff = useAdminAccessGuard();
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList>>();
  const { colors, spacing, typography } = useAppTheme();
  const [stats, setStats] = useState<AdminDashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const s = await fetchAdminDashboardStats();
      setStats(s);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const card = (label: string, value: string) => (
    <View
      style={[styles.card, { borderColor: colors.border, backgroundColor: colors.card, padding: spacing.md }]}
      key={label}
    >
      <Text style={{ color: colors.textMuted, fontSize: typography.size.sm }}>{label}</Text>
      <Text style={{ color: colors.text, fontSize: typography.size.lg, fontWeight: '700', marginTop: spacing.xs }}>
        {value}
      </Text>
    </View>
  );

  const link = (title: string, screen: AdminToolScreen) => (
    <Pressable
      key={title}
      onPress={() => navigation.navigate(screen)}
      style={({ pressed }) => [
        styles.link,
        { borderColor: colors.border, backgroundColor: colors.card, opacity: pressed ? 0.85 : 1 },
      ]}
    >
      <Text style={{ color: colors.primary, fontWeight: '600' }}>{title}</Text>
      <Text style={{ color: colors.textMuted }}>›</Text>
    </Pressable>
  );

  if (!isStaff) {
    return <AdminAccessDeniedFallback />;
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl }}
    >
      <Text style={{ color: colors.text, fontSize: typography.size.xl, fontWeight: '800' }}>Admin</Text>
      {loading ? (
        <ActivityIndicator color={colors.primary} />
      ) : error ? (
        <Text style={{ color: colors.danger }}>{error}</Text>
      ) : (
        <View style={styles.grid}>
          {card('Total users', String(stats?.total_users ?? 0))}
          {card('Active today (DAU)', String(stats?.dau ?? 0))}
          {card('Premium users', String(stats?.premium_users ?? 0))}
          {card('Revenue (active subs)', `₹${(stats?.total_revenue ?? 0).toLocaleString('en-IN')}`)}
        </View>
      )}

      <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>Tools</Text>
      {link('Exam management', 'AdminExamManagement')}
      {link('Syllabus (subjects / chapters)', 'AdminSyllabusManagement')}
      {link('Quotes', 'AdminQuoteManagement')}
      {link('PYQ papers', 'AdminPYQManagement')}
      {link('Users', 'AdminUserList')}
      {link('Push notifications', 'AdminNotifications')}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  card: {
    width: '47%',
    minWidth: 140,
    borderRadius: 10,
    borderWidth: 1,
  },
  sectionTitle: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginTop: 8,
  },
  link: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
  },
});
