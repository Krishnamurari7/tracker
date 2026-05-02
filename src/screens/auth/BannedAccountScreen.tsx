import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/hooks/useAuth';
import { Button } from '@/components/ui/Button';
import { useAppTheme } from '@/theme/ThemeProvider';

export function BannedAccountScreen() {
  const { colors, spacing, typography } = useAppTheme();
  const { signOut } = useAuth();

  return (
    <View style={[styles.root, { backgroundColor: colors.background, padding: spacing.lg }]}>
      <Text style={[styles.title, { color: colors.text, fontSize: typography.size.xl }]}>Account suspended</Text>
      <Text style={[styles.body, { color: colors.textMuted, marginTop: spacing.md }]}>
        Your account has been restricted. If you think this is a mistake, contact support.
      </Text>
      <View style={{ marginTop: spacing.xl }}>
        <Button title="Sign out" onPress={() => void signOut()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'center' },
  title: { fontWeight: '800', textAlign: 'center' },
  body: { textAlign: 'center', lineHeight: 22 },
});
