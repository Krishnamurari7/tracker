import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  ExamSelectionScreen,
  LoginScreen,
  OnboardingScreen,
  ProfileSetupScreen,
  ResetPasswordScreen,
  StudyPreferenceScreen,
} from '@/screens/auth/AuthScreens';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { AuthStackParamList } from './types';

const Stack = createNativeStackNavigator<AuthStackParamList>();

export function AuthStack() {
  const { colors } = useAppTheme();

  return (
    <Stack.Navigator
      initialRouteName="Onboarding"
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="Onboarding" component={OnboardingScreen} />
      <Stack.Screen name="Login" component={LoginScreen} />
      <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} />
      <Stack.Screen name="ProfileSetup" component={ProfileSetupScreen} />
      <Stack.Screen name="ExamSelection" component={ExamSelectionScreen} />
      <Stack.Screen name="StudyPreference" component={StudyPreferenceScreen} />
    </Stack.Navigator>
  );
}
