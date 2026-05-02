import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  ActiveFocusScreen,
  BreakScreen,
  FocusSetupScreen,
  SessionSummaryScreen,
} from '@/screens/focus/FocusScreens';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { FocusStackParamList } from '../types';

const Stack = createNativeStackNavigator<FocusStackParamList>();

export function FocusStack() {
  const { colors, typography } = useAppTheme();

  return (
    <Stack.Navigator
      screenOptions={{
        headerTintColor: colors.text,
        headerTitleStyle: { color: colors.text, fontSize: typography.size.lg, fontWeight: '600' },
        headerStyle: { backgroundColor: colors.card },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="FocusSetup" component={FocusSetupScreen} options={{ headerShown: false }} />
      <Stack.Screen name="ActiveFocus" component={ActiveFocusScreen} options={{ headerShown: false }} />
      <Stack.Screen name="Break" component={BreakScreen} options={{ headerShown: false }} />
      <Stack.Screen name="SessionSummary" component={SessionSummaryScreen} options={{ headerShown: false }} />
    </Stack.Navigator>
  );
}
