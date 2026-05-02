import 'react-native-gesture-handler';
import '@/lib/immerSetup';
import { DarkTheme, DefaultTheme, NavigationContainer } from '@react-navigation/native';
import Constants from 'expo-constants';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform, StyleSheet } from 'react-native';
import Toast from 'react-native-toast-message';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AchievementCelebrationHost } from '@/components/achievements/AchievementCelebrationHost';
import { AdSdkBootstrap } from '@/components/ads/AdSdkBootstrap';
import { AuthDeepLinkBootstrap } from '@/components/auth/AuthDeepLinkBootstrap';
import AppErrorBoundary from '@/components/common/AppErrorBoundary';
import { NotificationBootstrap } from '@/components/notifications/NotificationBootstrap';
import { OfflineBanner } from '@/components/sync/OfflineBanner';
import { PostLoginSyncGate } from '@/components/sync/PostLoginSyncGate';
import { SyncBootstrap } from '@/components/sync/SyncBootstrap';
import { sendDebugLog } from '@/lib/debugLogger';
import { RootNavigator } from '@/navigation/RootNavigator';
import { navigationRef } from '@/navigation/navigationRef';
import { ProfileThemeSync } from '@/theme/ProfileThemeSync';
import { ThemeProvider, useAppTheme } from '@/theme/ThemeProvider';

function NavigationRoot() {
  const { resolvedScheme, colors } = useAppTheme();
  const base = resolvedScheme === 'dark' ? DarkTheme : DefaultTheme;
  const shouldEnableNotificationBootstrap =
    !(
      Platform.OS === 'android' &&
      (Constants.appOwnership === 'expo' ||
        Constants.executionEnvironment === 'storeClient' ||
        Constants.expoGoConfig != null)
    );

  useEffect(() => {
    // #region agent log
    console.warn('[agent-debug][H4] NavigationRoot startup canary fired');
    sendDebugLog({
      runId: 'pre-fix',
      hypothesisId: 'H4',
      location: 'App.tsx:NavigationRoot(useEffect)',
      message: 'App runtime network canary from JS',
      data: {
        platform: Platform.OS,
        appOwnership: Constants.appOwnership ?? null,
        executionEnvironment: Constants.executionEnvironment ?? null,
      },
    });
    // #endregion
  }, []);

  return (
    <>
      <StatusBar style={resolvedScheme === 'dark' ? 'light' : 'dark'} />
      <NavigationContainer
        ref={navigationRef}
        theme={{
          ...base,
          colors: {
            ...base.colors,
            primary: colors.primary,
            background: colors.background,
            card: colors.card,
            text: colors.text,
            border: colors.border,
            notification: colors.secondary,
          },
        }}
      >
        <OfflineBanner />
        <AuthDeepLinkBootstrap />
        <RootNavigator />
        <AchievementCelebrationHost />
        {shouldEnableNotificationBootstrap ? <NotificationBootstrap /> : null}
        <SyncBootstrap />
      </NavigationContainer>
      <Toast />
    </>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <GestureHandlerRootView style={styles.root}>
        <ThemeProvider>
          <ProfileThemeSync />
          <AdSdkBootstrap />
          <SafeAreaProvider>
            <PostLoginSyncGate>
              <NavigationRoot />
            </PostLoginSyncGate>
          </SafeAreaProvider>
        </ThemeProvider>
      </GestureHandlerRootView>
    </AppErrorBoundary>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});
