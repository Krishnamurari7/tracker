import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  AnalyticsOverviewScreen,
  ExportReportScreen,
  FocusAnalyticsScreen,
  PredictionsScreen,
  SubjectBreakdownScreen,
  SubjectHealthScreen,
} from '@/screens/analytics/AnalyticsScreens';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { AnalyticsStackParamList } from '../types';

const Stack = createNativeStackNavigator<AnalyticsStackParamList>();

export function AnalyticsStack() {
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
      <Stack.Screen
        name="AnalyticsOverview"
        component={AnalyticsOverviewScreen}
        options={{ title: 'Stats' }}
      />
      <Stack.Screen
        name="SubjectBreakdown"
        component={SubjectBreakdownScreen}
        options={{ title: 'Subjects' }}
      />
      <Stack.Screen
        name="FocusAnalytics"
        component={FocusAnalyticsScreen}
        options={{ title: 'Focus stats' }}
      />
      <Stack.Screen
        name="SubjectHealth"
        component={SubjectHealthScreen}
        options={{ title: 'Subject health' }}
      />
      <Stack.Screen name="Predictions" component={PredictionsScreen} options={{ title: 'Predictions' }} />
      <Stack.Screen name="ExportReport" component={ExportReportScreen} options={{ title: 'Export report' }} />
    </Stack.Navigator>
  );
}
