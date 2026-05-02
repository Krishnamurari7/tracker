import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import Toast from 'react-native-toast-message';

import type { ProfileStackParamList } from '@/navigation/types';
import { adminListUsers } from '@/services/adminService';
import { AdminAccessDeniedFallback, useAdminAccessGuard } from '@/screens/admin/useAdminAccessGuard';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { Profile } from '@/types/database.types';

function formatHours(mins: number | null | undefined): string {
  if (mins == null) return '0';
  return (mins / 60).toFixed(1);
}

export function AdminUserListScreen() {
  const isStaff = useAdminAccessGuard();
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList>>();
  const { colors, spacing } = useAppTheme();
  const [search, setSearch] = useState('');
  const [users, setUsers] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await adminListUsers(search);
      setUsers(rows);
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Load failed' });
    } finally {
      setLoading(false);
    }
  }, [search]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (!isStaff) {
    return <AdminAccessDeniedFallback />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ padding: spacing.md, gap: spacing.sm }}>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search name or email…"
          placeholderTextColor={colors.textMuted}
          style={{
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 8,
            padding: 10,
            color: colors.text,
          }}
        />
        <Pressable
          onPress={() => void load()}
          style={{ backgroundColor: colors.primary, padding: 12, borderRadius: 8, alignItems: 'center' }}
        >
          <Text style={{ color: '#fff', fontWeight: '700' }}>Search</Text>
        </Pressable>
      </View>

      {loading ? (
        <Text style={{ padding: spacing.md, color: colors.textMuted }}>Loading…</Text>
      ) : (
        <FlatList
          data={users}
          keyExtractor={(u) => u.id}
          contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xxl }}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => navigation.navigate('AdminUserDetail', { userId: item.id })}
              style={{
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.card,
                borderRadius: 10,
                padding: 12,
                marginBottom: 8,
              }}
            >
              <Text style={{ color: colors.text, fontWeight: '700' }}>{item.name}</Text>
              <Text style={{ color: colors.textMuted, fontSize: 12 }}>{item.email ?? '—'}</Text>
              <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                Plan: {item.plan ?? 'free'} · Study: {formatHours(item.total_study_minutes)}h · Last:{' '}
                {item.last_active_at ? new Date(item.last_active_at).toLocaleString() : '—'}
              </Text>
              {item.is_banned ? <Text style={{ color: colors.danger, fontSize: 12, marginTop: 4 }}>Banned</Text> : null}
            </Pressable>
          )}
        />
      )}
    </View>
  );
}
