import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { AdminDashboardScreen } from '@/screens/admin/AdminDashboardScreen';
import { AdminExamManagementScreen } from '@/screens/admin/AdminExamManagementScreen';
import { AdminNotificationsScreen } from '@/screens/admin/AdminNotificationsScreen';
import { AdminQuoteManagementScreen } from '@/screens/admin/AdminQuoteManagementScreen';
import { AdminPYQManagementScreen } from '@/screens/admin/AdminPYQManagementScreen';
import { AdminSyllabusManagementScreen } from '@/screens/admin/AdminSyllabusManagementScreen';
import { AdminUserDetailScreen } from '@/screens/admin/AdminUserDetailScreen';
import { AdminUserListScreen } from '@/screens/admin/AdminUserListScreen';
import {
  AchievementsScreen,
  EditProfileScreen,
  FeedbackScreen,
  LeaderboardScreen,
  MyExamsScreen,
  ProfileScreen,
  PYQScreen,
  RevisionScheduleScreen,
  SettingsScreen,
  BackupScreen,
  SubscriptionScreen,
  SyllabusTrackerScreen,
} from '@/screens/profile/ProfileScreens';
import { MentorContentDetailScreen } from '@/screens/profile/MentorContentDetailScreen';
import { MentorDetailScreen } from '@/screens/profile/MentorDetailScreen';
import { MentorListScreen } from '@/screens/profile/MentorListScreen';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { ProfileStackParamList } from '../types';

const Stack = createNativeStackNavigator<ProfileStackParamList>();

export function ProfileStack() {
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
      <Stack.Screen name="Profile" component={ProfileScreen} />
      <Stack.Screen name="EditProfile" component={EditProfileScreen} options={{ title: 'Edit profile' }} />
      <Stack.Screen name="MyExams" component={MyExamsScreen} options={{ title: 'My exams' }} />
      <Stack.Screen
        name="SyllabusTracker"
        component={SyllabusTrackerScreen}
        options={{ title: 'Syllabus' }}
      />
      <Stack.Screen
        name="RevisionSchedule"
        component={RevisionScheduleScreen}
        options={{ title: 'Smart revision' }}
      />
      <Stack.Screen
        name="Achievements"
        component={AchievementsScreen}
        options={{ title: 'Your Achievements 🏅' }}
      />
      <Stack.Screen name="Leaderboard" component={LeaderboardScreen} options={{ title: 'Leaderboard' }} />
      <Stack.Screen
        name="MentorList"
        component={MentorListScreen}
        options={{ title: 'Learn from Toppers 👨‍🏫' }}
      />
      <Stack.Screen name="MentorDetail" component={MentorDetailScreen} options={{ title: 'Mentor' }} />
      <Stack.Screen name="MentorContentDetail" component={MentorContentDetailScreen} options={{ title: 'Article' }} />
      <Stack.Screen name="PYQ" component={PYQScreen} options={{ title: 'PYQs' }} />
      <Stack.Screen name="Settings" component={SettingsScreen} />
      <Stack.Screen name="Backup" component={BackupScreen} />
      <Stack.Screen
        name="Subscription"
        component={SubscriptionScreen}
        options={{ headerShown: false, title: 'Subscription' }}
      />
      <Stack.Screen name="Feedback" component={FeedbackScreen} />
      <Stack.Screen name="AdminDashboard" component={AdminDashboardScreen} options={{ title: 'Admin' }} />
      <Stack.Screen name="AdminExamManagement" component={AdminExamManagementScreen} options={{ title: 'Exams' }} />
      <Stack.Screen name="AdminSyllabusManagement" component={AdminSyllabusManagementScreen} options={{ title: 'Syllabus' }} />
      <Stack.Screen name="AdminQuoteManagement" component={AdminQuoteManagementScreen} options={{ title: 'Quotes' }} />
      <Stack.Screen name="AdminPYQManagement" component={AdminPYQManagementScreen} options={{ title: 'PYQ Papers' }} />
      <Stack.Screen name="AdminUserList" component={AdminUserListScreen} options={{ title: 'Users' }} />
      <Stack.Screen name="AdminUserDetail" component={AdminUserDetailScreen} options={{ title: 'User' }} />
      <Stack.Screen name="AdminNotifications" component={AdminNotificationsScreen} options={{ title: 'Notifications' }} />
    </Stack.Navigator>
  );
}
