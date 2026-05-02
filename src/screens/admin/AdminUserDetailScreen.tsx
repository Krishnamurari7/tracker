import { useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import Toast from 'react-native-toast-message';

import type { ProfileStackParamList } from '@/navigation/types';
import { adminGetUser, adminUpdateUser } from '@/services/adminService';
import { AdminAccessDeniedFallback, useAdminAccessGuard } from '@/screens/admin/useAdminAccessGuard';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { PlanTier, Profile } from '@/types/database.types';

const PLANS: PlanTier[] = ['free', 'premium', 'pro'];

export function AdminUserDetailScreen() {
  const isStaff = useAdminAccessGuard();
  const { colors, spacing } = useAppTheme();
  const route = useRoute<RouteProp<ProfileStackParamList, 'AdminUserDetail'>>();
  const { userId } = route.params;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [plan, setPlan] = useState<PlanTier>('free');
  const [banned, setBanned] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const p = await adminGetUser(userId);
      setProfile(p);
      if (p) {
        setPlan((p.plan as PlanTier) ?? 'free');
        setBanned(Boolean(p.is_banned));
      }
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Load failed' });
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const save = async () => {
    setSaving(true);
    try {
      const updated = await adminUpdateUser(userId, { plan, is_banned: banned });
      setProfile(updated);
      Toast.show({ type: 'success', text1: 'Updated' });
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Save failed' });
    } finally {
      setSaving(false);
    }
  };

  if (!isStaff) {
    return <AdminAccessDeniedFallback />;
  }

  if (!profile) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}>
        <Text style={{ color: colors.textMuted }}>Loading…</Text>
      </View>
    );
  }

  const studyHours = ((profile.total_study_minutes ?? 0) / 60).toFixed(1);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.md }}>
      <Text style={{ color: colors.text, fontSize: 20, fontWeight: '800' }}>{profile.name}</Text>
      <Text style={{ color: colors.textMuted, marginTop: 4 }}>{profile.email ?? '—'}</Text>
      <Text style={{ color: colors.textMuted, marginTop: 8 }}>User id: {profile.id}</Text>
      <Text style={{ color: colors.textMuted, marginTop: 4 }}>Total study hours: {studyHours}</Text>
      <Text style={{ color: colors.textMuted, marginTop: 4 }}>
        Last active: {profile.last_active_at ? new Date(profile.last_active_at).toLocaleString() : '—'}
      </Text>

      <Text style={[styles.section, { color: colors.text }]}>Plan</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {PLANS.map((p) => (
          <Pressable
            key={p}
            onPress={() => setPlan(p)}
            style={[
              styles.chip,
              {
                borderColor: colors.border,
                backgroundColor: plan === p ? colors.primary : colors.card,
              },
            ]}
          >
            <Text style={{ color: plan === p ? '#fff' : colors.text, textTransform: 'uppercase', fontWeight: '700' }}>
              {p}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={[styles.row, { marginTop: spacing.lg }]}>
        <Text style={{ color: colors.text, flex: 1 }}>Banned</Text>
        <Switch value={banned} onValueChange={setBanned} />
      </View>

      <Pressable
        onPress={() => void save()}
        disabled={saving}
        style={{
          marginTop: spacing.xl,
          backgroundColor: colors.primary,
          padding: 14,
          borderRadius: 10,
          alignItems: 'center',
          opacity: saving ? 0.6 : 1,
        }}
      >
        <Text style={{ color: '#fff', fontWeight: '800' }}>{saving ? 'Saving…' : 'Save changes'}</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  section: {
    fontWeight: '700',
    marginTop: 20,
    marginBottom: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
