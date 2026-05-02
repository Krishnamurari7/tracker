import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  AddTaskScreen,
  AIPlannerScreen,
  PlannerScreen,
  TaskDetailScreen,
} from '@/screens/planner/PlannerScreens';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { PlannerStackParamList } from '../types';

const Stack = createNativeStackNavigator<PlannerStackParamList>();

export function PlannerStack() {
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
      <Stack.Screen name="Planner" component={PlannerScreen} options={{ headerShown: false }} />
      <Stack.Screen name="AddTask" component={AddTaskScreen} options={{ title: 'Add task' }} />
      <Stack.Screen name="TaskDetail" component={TaskDetailScreen} options={{ title: 'Task' }} />
      <Stack.Screen name="AIPlanner" component={AIPlannerScreen} options={{ title: 'AI planner' }} />
    </Stack.Navigator>
  );
}
