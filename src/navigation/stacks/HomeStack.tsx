import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { AddExamScreen } from '@/screens/home/AddExamScreen';
import { ExamDetailScreen, HomeScreen } from '@/screens/home/HomeScreens';
import { SavedQuotesScreen } from '@/screens/motivation/SavedQuotesScreen';
import { TopperArticleScreen } from '@/screens/motivation/TopperArticleScreen';
import { TopperStoriesScreen } from '@/screens/motivation/TopperStoriesScreen';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { HomeStackParamList } from '../types';

const Stack = createNativeStackNavigator<HomeStackParamList>();

export function HomeStack() {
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
      <Stack.Screen name="Home" component={HomeScreen} options={{ headerShown: false }} />
      <Stack.Screen name="ExamDetail" component={ExamDetailScreen} options={{ title: 'Exam' }} />
      <Stack.Screen name="AddExam" component={AddExamScreen} options={{ title: 'Add exam' }} />
      <Stack.Screen name="SavedQuotes" component={SavedQuotesScreen} options={{ title: 'Saved quotes' }} />
      <Stack.Screen name="TopperStories" component={TopperStoriesScreen} options={{ title: 'Topper stories' }} />
      <Stack.Screen name="TopperArticle" component={TopperArticleScreen} options={{ title: 'Article' }} />
    </Stack.Navigator>
  );
}
