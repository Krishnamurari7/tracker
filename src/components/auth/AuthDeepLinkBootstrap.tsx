import { CommonActions } from '@react-navigation/native';
import * as Linking from 'expo-linking';
import { useEffect, useRef } from 'react';
import Toast from 'react-native-toast-message';

import { supabase } from '@/lib/supabase';
import { navigationRef } from '@/navigation/navigationRef';
import { useAuthStore } from '@/stores/authStore';

function mergeSearchParams(url: string): URLSearchParams {
  const params = new URLSearchParams();
  const queryIndex = url.indexOf('?');
  const hashIndex = url.indexOf('#');

  if (queryIndex >= 0) {
    const query = url.slice(queryIndex + 1, hashIndex >= 0 ? hashIndex : undefined);
    for (const [k, v] of new URLSearchParams(query).entries()) params.set(k, v);
  }
  if (hashIndex >= 0) {
    const hash = url.slice(hashIndex + 1);
    for (const [k, v] of new URLSearchParams(hash).entries()) params.set(k, v);
  }
  return params;
}

function openResetPasswordScreen(): boolean {
  if (!navigationRef.isReady()) return false;
  navigationRef.dispatch(
    CommonActions.reset({
      index: 0,
      routes: [{ name: 'Auth', state: { routes: [{ name: 'ResetPassword' }], index: 0 } }],
    }),
  );
  return true;
}

async function handleRecoveryLink(url: string): Promise<boolean> {
  const params = mergeSearchParams(url);
  const type = params.get('type');
  if (type !== 'recovery' && !url.includes('auth/reset-password')) return false;

  const code = params.get('code');
  const tokenHash = params.get('token_hash');
  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');

  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
  } else if (tokenHash) {
    const { error } = await supabase.auth.verifyOtp({ type: 'recovery', token_hash: tokenHash });
    if (error) throw error;
  } else if (accessToken && refreshToken) {
    const { error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
    if (error) throw error;
  } else {
    throw new Error('Reset link is missing auth tokens.');
  }

  const { data } = await supabase.auth.getSession();
  await useAuthStore.getState().applyAuthSessionChange(data.session);
  return true;
}

export function AuthDeepLinkBootstrap() {
  const lastHandledUrl = useRef<string>('');
  const pendingResetRoute = useRef(false);

  useEffect(() => {
    const processUrl = async (url: string | null | undefined) => {
      if (!url || lastHandledUrl.current === url) return;
      lastHandledUrl.current = url;
      try {
        const handled = await handleRecoveryLink(url);
        if (handled) {
          pendingResetRoute.current = !openResetPasswordScreen();
        }
      } catch (e) {
        const msg = e instanceof Error ? e.message : 'Invalid reset link.';
        Toast.show({ type: 'error', text1: 'Password reset link failed', text2: msg });
      }
    };

    void Linking.getInitialURL().then((url) => processUrl(url));

    const sub = Linking.addEventListener('url', ({ url }) => {
      void processUrl(url);
    });

    return () => sub.remove();
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      if (!pendingResetRoute.current) return;
      if (!navigationRef.isReady()) return;
      pendingResetRoute.current = !openResetPasswordScreen();
      if (!pendingResetRoute.current) clearInterval(id);
    }, 300);
    return () => clearInterval(id);
  }, []);

  return null;
}
