import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { getQueryParams } from 'expo-auth-session/build/QueryParams';
import * as Linking from 'expo-linking';
import { LinearGradient } from 'expo-linear-gradient';
import * as WebBrowser from 'expo-web-browser';
import { BookOpen } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { needsProfileSetup } from '@/lib/authProfile';
import { TERMS_OF_SERVICE_URL, PRIVACY_POLICY_URL } from '@/lib/constants';
import { supabase } from '@/lib/supabase';
import type { AuthStackParamList } from '@/navigation/types';
import { useAuthStore } from '@/stores/authStore';
import { useAppTheme } from '@/theme/ThemeProvider';

WebBrowser.maybeCompleteAuthSession();

const GOOGLE_LOGO_URI =
  'https://www.google.com/images/branding/googleg/1x/googleg_standard_color_128dp.png';

function isValidEmail(value: string): boolean {
  const t = value.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(t);
}

type PasswordStrength = 'Weak' | 'Medium' | 'Strong';

function getPasswordStrength(password: string): PasswordStrength {
  const hasLetter = /[A-Za-z]/.test(password);
  const hasDigit = /\d/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);

  if (password.length >= 10 && hasLetter && hasDigit && hasSymbol) return 'Strong';
  if (password.length >= 8 && hasLetter && hasDigit) return 'Medium';
  return 'Weak';
}

export function LoginScreen() {
  const { colors, typography, spacing } = useAppTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<AuthStackParamList>>();
  const applyAuthSessionChange = useAuthStore((s) => s.applyAuthSessionChange);
  const login = useAuthStore((s) => s.login);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSignUp, setIsSignUp] = useState(false);
  const [emailPasswordLoading, setEmailPasswordLoading] = useState(false);
  const [forgotLoading, setForgotLoading] = useState(false);
  const [resendVerificationLoading, setResendVerificationLoading] = useState(false);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState('');
  const [googleLoading, setGoogleLoading] = useState(false);
  const [skipLoading, setSkipLoading] = useState(false);
  const passwordStrength = useMemo(() => getPasswordStrength(password), [password]);
  const hasValidEmail = useMemo(() => isValidEmail(email), [email]);
  const hasValidPassword = useMemo(() => password.length >= 6, [password]);
  const busy =
    emailPasswordLoading || forgotLoading || resendVerificationLoading || googleLoading || skipLoading;

  const openLegal = useCallback(async (url: string) => {
    const can = await Linking.canOpenURL(url);
    if (can) await Linking.openURL(url);
  }, []);

  const onEmailPassword = useCallback(async () => {
    const trimmed = email.trim();
    if (!isValidEmail(trimmed)) {
      Toast.show({
        type: 'error',
        text1: 'Invalid email',
        text2: 'Enter a valid email address.',
      });
      return;
    }
    if (password.length < 6) {
      Toast.show({
        type: 'error',
        text1: 'Password too short',
        text2: 'Use at least 6 characters.',
      });
      return;
    }

    setEmailPasswordLoading(true);
    try {
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email: trimmed,
          password,
        });
        if (error) {
          const msg = error.message ?? 'Could not create account.';
          Toast.show({ type: 'error', text1: 'Sign up failed', text2: msg });
          return;
        }
        if (data.session) {
          setPendingVerificationEmail('');
          await applyAuthSessionChange(data.session);
          const profile = useAuthStore.getState().user;
          if (needsProfileSetup(data.session, profile)) {
            navigation.replace('ProfileSetup');
          }
        } else {
          setPendingVerificationEmail(trimmed);
          Toast.show({
            type: 'success',
            text1: 'Check your email',
            text2: 'Confirm your address to finish signing up.',
            visibilityTime: 4500,
          });
        }
        return;
      }

      const result = await login(trimmed, password);
      if (!result.success) {
        const msg = result.error;
        const isNetwork =
          msg.toLowerCase().includes('network') ||
          msg.toLowerCase().includes('fetch') ||
          msg.toLowerCase().includes('internet');
        Toast.show({
          type: 'error',
          text1: isNetwork ? 'Connection problem' : 'Sign in failed',
          text2: isNetwork ? 'Check your internet connection and try again.' : msg,
        });
        return;
      }

      const session = useAuthStore.getState().session;
      const profile = useAuthStore.getState().user;
      setPendingVerificationEmail('');
      if (needsProfileSetup(session, profile)) {
        navigation.replace('ProfileSetup');
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Something went wrong.';
      Toast.show({
        type: 'error',
        text1: 'Connection problem',
        text2: msg.toLowerCase().includes('network') ? 'Check your internet connection.' : msg,
      });
    } finally {
      setEmailPasswordLoading(false);
    }
  }, [applyAuthSessionChange, email, isSignUp, login, navigation, password]);

  const onForgotPassword = useCallback(async () => {
    const trimmed = email.trim();
    if (!isValidEmail(trimmed)) {
      Toast.show({
        type: 'info',
        text1: 'Enter your email first',
        text2: 'Type your account email to receive a reset link.',
      });
      return;
    }

    setForgotLoading(true);
    try {
      const redirectTo = Linking.createURL('auth/reset-password');
      const { error } = await supabase.auth.resetPasswordForEmail(trimmed, { redirectTo });
      if (error) {
        Toast.show({
          type: 'error',
          text1: 'Could not send reset link',
          text2: error.message,
        });
        return;
      }
      Toast.show({
        type: 'success',
        text1: 'Reset link sent',
        text2: 'Check your email inbox and spam folder.',
        visibilityTime: 4500,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Something went wrong.';
      Toast.show({
        type: 'error',
        text1: 'Could not send reset link',
        text2: msg,
      });
    } finally {
      setForgotLoading(false);
    }
  }, [email]);

  const onResendVerification = useCallback(async () => {
    const fallback = email.trim();
    const targetEmail = pendingVerificationEmail || fallback;
    if (!isValidEmail(targetEmail)) {
      Toast.show({
        type: 'info',
        text1: 'Enter your email first',
        text2: 'Type your account email to resend verification.',
      });
      return;
    }

    setResendVerificationLoading(true);
    try {
      const emailRedirectTo = Linking.createURL('auth/callback');
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: targetEmail,
        options: { emailRedirectTo },
      });
      if (error) {
        Toast.show({
          type: 'error',
          text1: 'Could not resend verification',
          text2: error.message,
        });
        return;
      }
      setPendingVerificationEmail(targetEmail);
      Toast.show({
        type: 'success',
        text1: 'Verification email resent',
        text2: 'Please check your inbox and spam folder.',
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Something went wrong.';
      Toast.show({
        type: 'error',
        text1: 'Could not resend verification',
        text2: msg,
      });
    } finally {
      setResendVerificationLoading(false);
    }
  }, [email, pendingVerificationEmail]);

  const onGoogle = useCallback(async () => {
    setGoogleLoading(true);
    try {
      const redirectTo = Linking.createURL('auth/callback');
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo, skipBrowserRedirect: true },
      });
      if (error) {
        Toast.show({ type: 'error', text1: 'Google sign-in failed', text2: error.message });
        return;
      }
      if (!data.url) {
        Toast.show({ type: 'error', text1: 'Google sign-in failed', text2: 'No authorization URL returned.' });
        return;
      }

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (result.type !== 'success' || !('url' in result) || !result.url) {
        if (result.type === 'cancel') return;
        Toast.show({ type: 'error', text1: 'Google sign-in', text2: 'Could not complete sign-in.' });
        return;
      }

      const { params, errorCode } = getQueryParams(result.url);
      if (errorCode) {
        Toast.show({ type: 'error', text1: 'Google sign-in', text2: errorCode });
        return;
      }
      if (params.error) {
        Toast.show({
          type: 'error',
          text1: 'Google sign-in',
          text2: params.error_description ?? params.error,
        });
        return;
      }

      if (params.code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(params.code);
        if (exchangeError) {
          Toast.show({ type: 'error', text1: 'Google sign-in', text2: exchangeError.message });
          return;
        }
      } else if (params.access_token && params.refresh_token) {
        const { error: sessionError } = await supabase.auth.setSession({
          access_token: params.access_token,
          refresh_token: params.refresh_token,
        });
        if (sessionError) {
          Toast.show({ type: 'error', text1: 'Google sign-in', text2: sessionError.message });
          return;
        }
      } else {
        Toast.show({
          type: 'error',
          text1: 'Google sign-in',
          text2: 'Unexpected response from provider. Check redirect URL in Supabase.',
        });
        return;
      }

      const { data: sessionData } = await supabase.auth.getSession();
      await applyAuthSessionChange(sessionData.session);

      const profile = useAuthStore.getState().user;
      if (needsProfileSetup(sessionData.session, profile)) {
        navigation.replace('ProfileSetup');
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Something went wrong.';
      Toast.show({
        type: 'error',
        text1: 'Connection problem',
        text2: msg,
      });
    } finally {
      setGoogleLoading(false);
    }
  }, [applyAuthSessionChange, navigation]);

  const onSkip = useCallback(async () => {
    setSkipLoading(true);
    try {
      const { error } = await supabase.auth.signInAnonymously();
      if (error) {
        Toast.show({ type: 'error', text1: 'Could not continue as guest', text2: error.message });
        return;
      }
      Toast.show({
        type: 'info',
        text1: 'Guest mode',
        text2: 'Some features require login.',
        visibilityTime: 3500,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Something went wrong.';
      Toast.show({ type: 'error', text1: 'Connection problem', text2: msg });
    } finally {
      setSkipLoading(false);
    }
  }, []);

  const primaryDisabled = emailPasswordLoading || !hasValidEmail || !hasValidPassword || busy;
  const primaryLabel = isSignUp ? 'Create account' : 'Sign in';

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            {
              paddingTop: Math.max(insets.top, spacing.lg),
              paddingBottom: Math.max(insets.bottom, spacing.xl),
              paddingHorizontal: spacing.lg,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <LinearGradient
              colors={[colors.primary, colors.secondary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.logoMark, { marginBottom: spacing.md }]}
            >
              <BookOpen color="#FFFFFF" size={36} strokeWidth={2.2} />
            </LinearGradient>
            <Text style={[styles.title, { color: colors.text, fontSize: typography.size.xxl }]}>
              Welcome to ExamReady
            </Text>
            <Text
              style={[
                styles.subtitle,
                { color: colors.textMuted, fontSize: typography.size.md, marginTop: spacing.sm },
              ]}
            >
              Start your exam preparation journey
            </Text>
          </View>

          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionLabel, { color: colors.textMuted, fontSize: typography.size.sm }]}>
              Email
            </Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={colors.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="emailAddress"
              editable={!busy}
              style={[
                styles.textInput,
                {
                  marginTop: spacing.sm,
                  borderColor: colors.border,
                  backgroundColor: colors.background,
                  color: colors.text,
                  fontSize: typography.size.md,
                  paddingHorizontal: spacing.md,
                },
              ]}
            />

            <Text
              style={[
                styles.sectionLabel,
                { color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.md },
              ]}
            >
              Password
            </Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder="••••••••"
              placeholderTextColor={colors.textMuted}
              secureTextEntry
              textContentType={isSignUp ? 'newPassword' : 'password'}
              editable={!busy}
              onSubmitEditing={() => {
                if (!primaryDisabled) void onEmailPassword();
              }}
              style={[
                styles.textInput,
                {
                  marginTop: spacing.sm,
                  borderColor: colors.border,
                  backgroundColor: colors.background,
                  color: colors.text,
                  fontSize: typography.size.md,
                  paddingHorizontal: spacing.md,
                },
              ]}
            />
            {isSignUp && password.length > 0 ? (
              <Text
                style={[
                  styles.passwordHint,
                  {
                    color:
                      passwordStrength === 'Strong' ? '#16A34A' : passwordStrength === 'Medium' ? '#D97706' : '#DC2626',
                    fontSize: typography.size.xs,
                    marginTop: spacing.xs,
                  },
                ]}
              >
                Password strength: {passwordStrength} (use 8+ chars, letters, numbers, symbols)
              </Text>
            ) : null}

            <Pressable
              accessibilityRole="button"
              disabled={primaryDisabled}
              onPress={() => void onEmailPassword()}
              style={({ pressed }) => [{ marginTop: spacing.lg, opacity: pressed && !primaryDisabled ? 0.92 : 1 }]}
            >
              <LinearGradient
                colors={[colors.primary, colors.secondary]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0.2 }}
                style={[
                  styles.primaryCta,
                  { paddingVertical: spacing.md, opacity: primaryDisabled ? 0.55 : 1 },
                ]}
              >
                {emailPasswordLoading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={[styles.primaryCtaText, { fontSize: typography.size.md }]}>{primaryLabel}</Text>
                )}
              </LinearGradient>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              disabled={busy}
              onPress={() => {
                setPendingVerificationEmail('');
                setIsSignUp((v) => !v);
              }}
              hitSlop={12}
              style={({ pressed }) => [{ marginTop: spacing.md, opacity: busy ? 0.55 : pressed ? 0.85 : 1 }]}
            >
              <Text style={[styles.toggleMode, { color: colors.primary, fontSize: typography.size.sm }]}>
                {isSignUp ? 'Already have an account? Sign in' : "Don't have an account? Create one"}
              </Text>
            </Pressable>

            {!isSignUp ? (
              <Pressable
                accessibilityRole="button"
              disabled={forgotLoading || busy}
                onPress={() => void onForgotPassword()}
                hitSlop={12}
                style={({ pressed }) => [{ marginTop: spacing.sm, opacity: forgotLoading ? 0.65 : pressed ? 0.85 : 1 }]}
              >
                {forgotLoading ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  <Text style={[styles.forgotLink, { color: colors.primary, fontSize: typography.size.sm }]}>
                    Forgot password?
                  </Text>
                )}
              </Pressable>
            ) : null}

            {isSignUp ? (
              <Pressable
                accessibilityRole="button"
              disabled={resendVerificationLoading || busy}
                onPress={() => void onResendVerification()}
                hitSlop={12}
                style={({ pressed }) => [
                  {
                    marginTop: spacing.sm,
                    opacity: resendVerificationLoading ? 0.65 : pressed ? 0.85 : 1,
                  },
                ]}
              >
                {resendVerificationLoading ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  <Text style={[styles.forgotLink, { color: colors.primary, fontSize: typography.size.sm }]}>
                    Resend verification email
                  </Text>
                )}
              </Pressable>
            ) : null}
          </View>

          <View style={[styles.dividerRow, { marginVertical: spacing.lg }]}>
            <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
            <Text style={[styles.dividerText, { color: colors.textMuted, fontSize: typography.size.sm }]}>
              or
            </Text>
            <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
          </View>

          <Pressable
            accessibilityRole="button"
            disabled={googleLoading || busy}
            onPress={() => void onGoogle()}
            style={({ pressed }) => [
              styles.googleBtn,
              {
                borderColor: colors.border,
                backgroundColor: '#FFFFFF',
                opacity: googleLoading ? 0.65 : pressed ? 0.92 : 1,
              },
            ]}
          >
            {googleLoading ? (
              <ActivityIndicator color={colors.primary} />
            ) : (
              <>
                <Image
                  source={{ uri: GOOGLE_LOGO_URI }}
                  style={styles.googleIcon}
                  accessibilityIgnoresInvertColors
                />
                <Text style={[styles.googleLabel, { color: colors.text, fontSize: typography.size.md }]}>
                  Continue with Google
                </Text>
              </>
            )}
          </Pressable>

          <View style={{ alignItems: 'center', marginTop: spacing.xl, gap: spacing.xs }}>
            <Pressable
              accessibilityRole="button"
              disabled={skipLoading || busy}
              onPress={() => void onSkip()}
              hitSlop={12}
            >
              {skipLoading ? (
                <ActivityIndicator color={colors.primary} />
              ) : (
                <Text style={[styles.skipLink, { color: colors.primary, fontSize: typography.size.md }]}>
                  Skip for now
                </Text>
              )}
            </Pressable>
            <Text
              style={[
                styles.skipHint,
                { color: colors.textMuted, fontSize: typography.size.sm, textAlign: 'center' },
              ]}
            >
              Some features require login
            </Text>
          </View>

          <Text
            style={[
              styles.legal,
              {
                color: colors.textMuted,
                fontSize: typography.size.sm,
                marginTop: spacing.xl,
              },
            ]}
          >
            By continuing, you agree to our{' '}
            <Text onPress={() => void openLegal(TERMS_OF_SERVICE_URL)} style={styles.legalLink}>
              Terms
            </Text>{' '}
            &{' '}
            <Text onPress={() => void openLegal(PRIVACY_POLICY_URL)} style={styles.legalLink}>
              Privacy Policy
            </Text>
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  header: { alignItems: 'center', marginBottom: 8 },
  logoMark: {
    width: 88,
    height: 88,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontWeight: '800', textAlign: 'center' },
  subtitle: { textAlign: 'center', lineHeight: 22 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    marginTop: 8,
  },
  sectionLabel: { fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6 },
  textInput: { borderWidth: 1, borderRadius: 12, height: 52 },
  primaryCta: {
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
  },
  primaryCtaText: { color: '#FFFFFF', fontWeight: '800' },
  toggleMode: { textAlign: 'center', fontWeight: '700' },
  forgotLink: { textAlign: 'center', fontWeight: '700' },
  passwordHint: { fontWeight: '600' },
  dividerRow: { flexDirection: 'row', alignItems: 'center' },
  dividerLine: { flex: 1, height: StyleSheet.hairlineWidth },
  dividerText: { marginHorizontal: 12, fontWeight: '600' },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 14,
    minHeight: 52,
  },
  googleIcon: { width: 22, height: 22 },
  googleLabel: { fontWeight: '700' },
  skipLink: { fontWeight: '700' },
  skipHint: { maxWidth: 280 },
  legal: { textAlign: 'center', lineHeight: 20 },
  legalLink: { textDecorationLine: 'underline', fontWeight: '600' },
});
