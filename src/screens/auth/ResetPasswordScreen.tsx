import { CommonActions } from '@react-navigation/native';
import { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Toast from 'react-native-toast-message';

import { needsProfileSetup } from '@/lib/authProfile';
import { supabase } from '@/lib/supabase';
import { navigationRef } from '@/navigation/navigationRef';
import { useAuthStore } from '@/stores/authStore';
import { useAppTheme } from '@/theme/ThemeProvider';

function validatePassword(password: string): string | null {
  if (password.length < 6) return 'Use at least 6 characters.';
  return null;
}

export function ResetPasswordScreen() {
  const { colors, spacing, typography } = useAppTheme();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const canSubmit = useMemo(
    () => password.length >= 6 && confirmPassword.length >= 6 && password === confirmPassword,
    [confirmPassword, password],
  );

  const onUpdatePassword = useCallback(async () => {
    const validationError = validatePassword(password);
    if (validationError) {
      Toast.show({ type: 'error', text1: 'Weak password', text2: validationError });
      return;
    }
    if (password !== confirmPassword) {
      Toast.show({ type: 'error', text1: 'Passwords do not match' });
      return;
    }

    setSubmitting(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        Toast.show({ type: 'error', text1: 'Could not update password', text2: error.message });
        return;
      }

      Toast.show({ type: 'success', text1: 'Password updated successfully' });
      const session = useAuthStore.getState().session;
      const profile = useAuthStore.getState().user;

      if (needsProfileSetup(session, profile)) {
        navigationRef.dispatch(
          CommonActions.reset({
            index: 0,
            routes: [{ name: 'Auth', state: { routes: [{ name: 'ProfileSetup' }], index: 0 } }],
          }),
        );
        return;
      }

      navigationRef.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Main' }] }));
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Something went wrong.';
      Toast.show({ type: 'error', text1: 'Could not update password', text2: msg });
    } finally {
      setSubmitting(false);
    }
  }, [confirmPassword, password]);

  return (
    <View style={[styles.root, { backgroundColor: colors.background, padding: spacing.lg }]}>
      <Text style={[styles.title, { color: colors.text, fontSize: typography.size.xxl }]}>Reset Password</Text>
      <Text style={[styles.subtitle, { color: colors.textMuted, fontSize: typography.size.md, marginTop: spacing.xs }]}>
        Set a new password for your account.
      </Text>

      <Text style={[styles.label, { color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.lg }]}>
        New password
      </Text>
      <TextInput
        value={password}
        onChangeText={setPassword}
        placeholder="••••••••"
        placeholderTextColor={colors.textMuted}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        textContentType="newPassword"
        style={[
          styles.input,
          {
            marginTop: spacing.sm,
            borderColor: colors.border,
            backgroundColor: colors.card,
            color: colors.text,
            fontSize: typography.size.md,
            paddingHorizontal: spacing.md,
          },
        ]}
      />

      <Text style={[styles.label, { color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.md }]}>
        Confirm password
      </Text>
      <TextInput
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        placeholder="••••••••"
        placeholderTextColor={colors.textMuted}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        textContentType="newPassword"
        style={[
          styles.input,
          {
            marginTop: spacing.sm,
            borderColor: colors.border,
            backgroundColor: colors.card,
            color: colors.text,
            fontSize: typography.size.md,
            paddingHorizontal: spacing.md,
          },
        ]}
      />

      <Pressable
        accessibilityRole="button"
        disabled={!canSubmit || submitting}
        onPress={() => void onUpdatePassword()}
        style={[
          styles.primaryCta,
          {
            marginTop: spacing.xl,
            backgroundColor: colors.primary,
            opacity: !canSubmit || submitting ? 0.55 : 1,
          },
        ]}
      >
        {submitting ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryCtaText}>Update password</Text>}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  title: { fontWeight: '800' },
  subtitle: { lineHeight: 22 },
  label: { fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6 },
  input: { borderWidth: 1, borderRadius: 12, height: 52 },
  primaryCta: { minHeight: 52, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  primaryCtaText: { color: '#FFFFFF', fontWeight: '800' },
});
