import { CommonActions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useEffect } from 'react';

import { useAuth } from '@/hooks/useAuth';
import { isPostProfileAuthScreen, needsProfileSetup } from '@/lib/authProfile';
import { navigationRef } from '@/navigation/navigationRef';
import {
  NotificationSettingsModal,
  PremiumUpgradeModal,
  QuoteDetailModal,
  ShareModal,
} from '@/screens/modals/ModalScreens';
import { StudyLogScreen } from '@/screens/study/StudyLogScreen';
import { BannedAccountScreen } from '@/screens/auth/BannedAccountScreen';
import { SplashScreen } from '@/screens/SplashScreen';
import { useAppTheme } from '@/theme/ThemeProvider';
import { AuthStack } from './AuthStack';
import { MainTabs } from './MainTabs';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

export function RootNavigator() {
  const { isLoading, isAuthenticated, session, profile } = useAuth();
  const { colors } = useAppTheme();

  useEffect(() => {
    if (isLoading || !navigationRef.isReady()) return;

    const root = navigationRef.getRootState();
    const route = root?.routes[root.index ?? 0];
    const name = route?.name;

    if (name === 'Splash') return;

    const leaf = navigationRef.getCurrentRoute()?.name as string | undefined;

    if (isAuthenticated) {
      if (profile?.is_banned) {
        if (name !== 'BannedAccount') {
          navigationRef.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'BannedAccount' }] }));
        }
        return;
      }

      if (name === 'BannedAccount') {
        navigationRef.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Main' }] }));
        return;
      }

      const needProfile = needsProfileSetup(session, profile);
      if (needProfile) {
        if (name === 'Auth' && leaf === 'ProfileSetup') return;
        navigationRef.dispatch(
          CommonActions.reset({
            index: 0,
            routes: [
              {
                name: 'Auth',
                state: { routes: [{ name: 'ProfileSetup' }], index: 0 },
              },
            ],
          }),
        );
        return;
      }

      if (name === 'Auth' && isPostProfileAuthScreen(leaf)) return;

      if (name !== 'Main') {
        navigationRef.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Main' }] }));
      }
      return;
    }

    if (name === 'Main' || name === 'BannedAccount') {
      navigationRef.dispatch(
        CommonActions.reset({
          index: 0,
          routes: [{ name: 'Auth', state: { routes: [{ name: 'Login' }], index: 0 } }],
        }),
      );
    }
  }, [isAuthenticated, isLoading, session, profile]);

  return (
    <Stack.Navigator
      initialRouteName="Splash"
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="Splash" component={SplashScreen} options={{ animation: 'none' }} />
      <Stack.Screen name="Main" component={MainTabs} />
      <Stack.Screen name="BannedAccount" component={BannedAccountScreen} />
      <Stack.Screen name="Auth" component={AuthStack} />
      <Stack.Group
        screenOptions={{
          presentation: 'modal',
          headerShown: true,
          headerTintColor: colors.primary,
          headerStyle: { backgroundColor: colors.card },
        }}
      >
        <Stack.Screen
          name="PremiumUpgradeModal"
          component={PremiumUpgradeModal}
          options={{ headerShown: false, title: 'Go premium' }}
        />
        <Stack.Screen
          name="QuoteDetailModal"
          component={QuoteDetailModal}
          options={{ headerShown: false, presentation: 'fullScreenModal' }}
        />
        <Stack.Screen name="ShareModal" component={ShareModal} options={{ title: 'Share' }} />
        <Stack.Screen
          name="NotificationSettingsModal"
          component={NotificationSettingsModal}
          options={{ title: 'Notifications' }}
        />
        <Stack.Screen name="StudyLog" component={StudyLogScreen} options={{ title: 'Log study' }} />
      </Stack.Group>
    </Stack.Navigator>
  );
}
