import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { CustomTabBar } from '@/navigation/CustomTabBar';
import { AnalyticsStack } from '@/navigation/stacks/AnalyticsStack';
import { FocusStack } from '@/navigation/stacks/FocusStack';
import { HomeStack } from '@/navigation/stacks/HomeStack';
import { PlannerStack } from '@/navigation/stacks/PlannerStack';
import { ProfileStack } from '@/navigation/stacks/ProfileStack';
import type { MainTabParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();

export function MainTabs() {
  return (
    <Tab.Navigator
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tab.Screen
        name="HomeTab"
        component={HomeStack}
        options={{ tabBarLabel: 'Home' }}
      />
      <Tab.Screen
        name="PlannerTab"
        component={PlannerStack}
        options={{ tabBarLabel: 'Planner' }}
      />
      <Tab.Screen
        name="FocusTab"
        component={FocusStack}
        options={{ tabBarLabel: 'Focus' }}
      />
      <Tab.Screen
        name="AnalyticsTab"
        component={AnalyticsStack}
        options={{ tabBarLabel: 'Stats' }}
      />
      <Tab.Screen
        name="ProfileTab"
        component={ProfileStack}
        options={{ tabBarLabel: 'Profile' }}
      />
    </Tab.Navigator>
  );
}
