import { format, isSameDay, parseISO, startOfWeek, addDays, endOfWeek, differenceInCalendarDays } from 'date-fns';
import Constants from 'expo-constants';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Dimensions,
  FlatList,
  Image,
  Linking,
  Pressable,
  RefreshControl,
  Share,
  ScrollView,
  Switch,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import {
  AlarmClock,
  Bell,
  BookMarked,
  Check,
  Circle,
  Clock3,
  Plus,
  Settings,
  Share2,
  Sparkles,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Target,
  Timer,
  Trash2,
  Zap,
  Moon,
  Sun,
} from 'lucide-react-native';

import { BannerAdSlot } from '@/components/ads/BannerAdSlot';
import { NativeAdCard } from '@/components/ads/NativeAdCard';
import {
  ExamCountdownCardSkeleton,
  ListItemSkeleton,
  QuoteCardSkeleton,
  StatCardSkeleton,
  TaskCardSkeleton,
} from '@/components/common/skeletons';
import { DailyQuoteCard } from '@/components/motivation/DailyQuoteCard';
import { supabase } from '@/lib/supabase';
import {
  navigateToNotificationSettingsModal,
  navigateToQuoteDetail,
  navigateToStudyLog,
} from '@/navigation/navigationRef';
import type { HomeStackParamList, MainTabParamList } from '@/navigation/types';
import { resolveDailyQuote } from '@/services/quoteService';
import { showArticleOpenInterstitial } from '@/services/interstitialAdService';
import {
  TOPPER_FREE_WEEKLY_ARTICLE_LIMIT,
  canOpenTopperArticleFreeTier,
  recordTopperArticleOpen,
} from '@/services/topperArticleLimitService';
import { useAuthStore } from '@/stores/authStore';
import { useExamStore } from '@/stores/examStore';
import { useFocusStore } from '@/stores/focusStore';
import { useStudyLogStore } from '@/stores/studyLogStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useTaskStore } from '@/stores/taskStore';
import { useNotificationInboxStore } from '@/stores/notificationInboxStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { Quote, Task, UserExamWithExam } from '@/types/database.types';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';

const COUNTDOWN_CARD_WIDTH = Dimensions.get('window').width - 60;
const COUNTDOWN_CARD_HEIGHT = 180;
const SUBJECT_COLORS = ['#6C63FF', '#00C48C', '#FF8C00', '#FF6584', '#00B2FF'];

type MentorTipItem = {
  id: string;
  title: string;
  body: string;
  mentorName: string;
  mentorPhoto: string | null;
};

type FabAction = 'addTask' | 'startFocus' | 'logStudy';

function getGreetingLabel(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Good Morning';
  if (hour >= 12 && hour < 17) return 'Good Afternoon';
  if (hour >= 17 && hour < 21) return 'Good Evening';
  return 'Study Time';
}

function getUrgencyColor(daysRemaining: number): string {
  if (daysRemaining >= 90) return '#00C48C';
  if (daysRemaining >= 30) return '#FFB800';
  if (daysRemaining >= 7) return '#FF8C00';
  return '#FF3D3D';
}

function formatTicker(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatHours(valueInMinutes: number): string {
  return `${(valueInMinutes / 60).toFixed(1)}h`;
}

function formatDateLabel(value: string | null | undefined): string {
  if (!value) return 'TBA';
  const parsed = parseISO(value);
  if (Number.isNaN(parsed.getTime())) return 'TBA';
  return format(parsed, 'dd MMM yyyy');
}

function formatDurationMinutes(value: number | null | undefined): string {
  if (!value) return 'TBA';
  const hrs = Math.floor(value / 60);
  const mins = value % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins}m`;
}

function subjectColor(subject: string | null | undefined): string {
  if (!subject) return SUBJECT_COLORS[0];
  const hash = [...subject].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return SUBJECT_COLORS[hash % SUBJECT_COLORS.length];
}

function formatTimeFromMinutes(minutesFromMidnight: number | null | undefined): string {
  if (minutesFromMidnight == null) return '';
  const h = Math.floor(minutesFromMidnight / 60);
  const m = minutesFromMidnight % 60;
  const d = new Date(2000, 0, 1, h, m, 0, 0);
  return format(d, 'h:mm a');
}

function sortTodayTasksByTime(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    const aStart = a.start_minutes ?? Number.MAX_SAFE_INTEGER;
    const bStart = b.start_minutes ?? Number.MAX_SAFE_INTEGER;
    if (aStart !== bStart) return aStart - bStart;
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    return (a.sort_order ?? 0) - (b.sort_order ?? 0);
  });
}

function SectionHeader({
  title,
  actionLabel,
  onActionPress,
  colors,
}: {
  title: string;
  actionLabel?: string;
  onActionPress?: () => void;
  colors: ReturnType<typeof useAppTheme>['colors'];
}) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
      {actionLabel ? (
        <Pressable onPress={onActionPress} hitSlop={8}>
          <Text style={[styles.sectionAction, { color: colors.primary }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function HomeSkeleton({ colors }: { colors: ReturnType<typeof useAppTheme>['colors'] }) {
  return (
    <View style={{ gap: 16 }}>
      <View style={[styles.skeletonBlock, { height: 32, width: 200, backgroundColor: colors.border }]} />
      <ExamCountdownCardSkeleton />
      <TaskCardSkeleton />
      <StatCardSkeleton />
      <QuoteCardSkeleton />
      <ListItemSkeleton />
    </View>
  );
}

function ExamCountdownCard({
  exam,
  onPressCta,
  onPressCard,
}: {
  exam: UserExamWithExam;
  onPressCta: (exam: UserExamWithExam) => void;
  onPressCard: (exam: UserExamWithExam) => void;
}) {
  const { colors } = useAppTheme();
  const [now, setNow] = useState(() => new Date());
  const targetDate = useMemo(
    () => (exam.custom_exam_date ? parseISO(exam.custom_exam_date) : exam.exam?.exam_date ? parseISO(exam.exam.exam_date) : null),
    [exam.custom_exam_date, exam.exam?.exam_date],
  );
  const daysRemaining = targetDate ? Math.max(0, differenceInCalendarDays(targetDate, now)) : 0;
  const urgencyColor = getUrgencyColor(daysRemaining);
  const tickerSeconds = targetDate ? Math.floor((targetDate.getTime() - now.getTime()) / 1000) : 0;
  const pulse = useSharedValue(1);

  useEffect(() => {
    const id = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (daysRemaining < 7) {
      pulse.value = withRepeat(withTiming(1.05, { duration: 650, easing: Easing.inOut(Easing.ease) }), -1, true);
    } else {
      pulse.value = withTiming(1, { duration: 250 });
    }
  }, [daysRemaining, pulse]);

  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));

  return (
    <Pressable onPress={() => onPressCard(exam)}>
      <Animated.View
        style={[
          styles.examCard,
          {
            backgroundColor: colors.card,
            borderColor: urgencyColor,
          },
          pulseStyle,
        ]}
      >
        <Text style={[styles.examName, { color: colors.text }]} numberOfLines={1}>
          {exam.exam?.name ?? 'Untitled exam'}
        </Text>
        <View style={styles.daysWrap}>
          <Text style={[styles.daysCount, { color: colors.text }]}>{daysRemaining}</Text>
          <Text style={[styles.daysLabel, { color: colors.textMuted }]}>days left</Text>
        </View>
        <Text style={[styles.ticker, { color: colors.text }]}>{formatTicker(tickerSeconds)}</Text>
        <Text style={[styles.examDate, { color: colors.textMuted }]}>
          {targetDate ? format(targetDate, 'dd MMM yyyy') : 'Date not announced'}
        </Text>
        <Pressable
          onPress={() => onPressCta(exam)}
          style={({ pressed }) => [
            styles.startButton,
            { backgroundColor: urgencyColor, opacity: pressed ? 0.82 : 1 },
          ]}
        >
          <Text style={styles.startButtonLabel}>Start Studying</Text>
        </Pressable>
      </Animated.View>
    </Pressable>
  );
}

function AddExamCard({ onPress }: { onPress: () => void }) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      style={({ pressed }) => [
        styles.addExamCard,
        { borderColor: colors.border, backgroundColor: colors.card, opacity: pressed ? 0.8 : 1 },
      ]}
      onPress={onPress}
    >
      <Plus size={30} color={colors.primary} />
      <Text style={[styles.addExamLabel, { color: colors.primary }]}>Add New Exam</Text>
    </Pressable>
  );
}

function TaskRow({ task, onToggle }: { task: Task; onToggle: (task: Task) => void }) {
  const { colors } = useAppTheme();
  const strikeProgress = useSharedValue(task.completed ? 1 : 0);
  const fadeProgress = useSharedValue(task.completed ? 0.65 : 1);

  useEffect(() => {
    const next = task.completed ? 1 : 0;
    strikeProgress.value = withTiming(next, { duration: 220 });
    fadeProgress.value = withTiming(task.completed ? 0.65 : 1, { duration: 220 });
  }, [fadeProgress, strikeProgress, task.completed]);

  const strikeStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: strikeProgress.value }],
    opacity: strikeProgress.value,
  }));
  const rowFadeStyle = useAnimatedStyle(() => ({ opacity: fadeProgress.value }));
  const timeLabel = formatTimeFromMinutes(task.start_minutes);

  return (
    <Animated.View style={[styles.taskRow, rowFadeStyle]}>
      <Pressable onPress={() => onToggle(task)} hitSlop={10}>
        {task.completed ? <Check size={20} color="#00C48C" /> : <Circle size={20} color={colors.textMuted} />}
      </Pressable>
      <View style={[styles.subjectDot, { backgroundColor: subjectColor(task.subject) }]} />
      <View style={styles.taskTextCol}>
        <View style={styles.taskTitleWrap}>
          <Text style={[styles.taskTitle, { color: colors.text }]} numberOfLines={1}>
            {task.title}
          </Text>
          <Animated.View style={[styles.taskStrike, { backgroundColor: colors.textMuted }, strikeStyle]} />
        </View>
        <Text style={[styles.taskMeta, { color: colors.textMuted }]} numberOfLines={1}>
          {(task.subject ?? 'General') +
            (timeLabel ? ` • ${timeLabel}` : '') +
            ' • ' +
            (task.duration_minutes ? `${task.duration_minutes} min` : 'No duration')}
        </Text>
      </View>
    </Animated.View>
  );
}

function TodayTasksWidget({
  tasks,
  loading,
  onToggle,
  onSeeAll,
  onAddTask,
}: {
  tasks: Task[];
  loading: boolean;
  onToggle: (task: Task) => void;
  onSeeAll: () => void;
  onAddTask: () => void;
}) {
  const { colors } = useAppTheme();
  const sortedTasks = sortTodayTasksByTime(tasks);
  const doneCount = sortedTasks.filter((t) => t.completed).length;
  const pct = sortedTasks.length ? Math.round((doneCount / sortedTasks.length) * 100) : 0;
  const topFive = sortedTasks.slice(0, 5);

  return (
    <View style={[styles.widgetCard, { backgroundColor: colors.card }]}>
      <SectionHeader title="Today's Plan" actionLabel="See All" onActionPress={onSeeAll} colors={colors} />
      <Text style={[styles.progressText, { color: colors.textMuted }]}>
        {doneCount}/{sortedTasks.length || 0} tasks done - {pct}%
      </Text>
      <View style={[styles.progressBarTrack, { backgroundColor: colors.border }]}>
        <View style={[styles.progressBarFill, { width: `${pct}%`, backgroundColor: colors.success }]} />
      </View>
      {loading ? (
        <View style={{ gap: 8, marginTop: 12 }}>
          <TaskCardSkeleton />
          <TaskCardSkeleton />
          <TaskCardSkeleton />
        </View>
      ) : (
        <View style={{ marginTop: 10 }}>
          {topFive.length ? (
            topFive.map((task) => <TaskRow key={task.id} task={task} onToggle={onToggle} />)
          ) : (
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>No tasks for today. Add one to begin.</Text>
          )}
        </View>
      )}
      <Pressable
        style={({ pressed }) => [
          styles.secondaryButton,
          { borderColor: colors.primary, opacity: pressed ? 0.82 : 1 },
        ]}
        onPress={onAddTask}
      >
        <Text style={[styles.secondaryButtonLabel, { color: colors.primary }]}>Add Task</Text>
      </Pressable>
    </View>
  );
}

function StudyStreakWidget({
  streak,
  bestStreak,
  activeDays,
  atRisk,
}: {
  streak: number;
  bestStreak: number;
  activeDays: boolean[];
  atRisk: boolean;
}) {
  const { colors } = useAppTheme();
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  return (
    <View style={[styles.widgetCard, { backgroundColor: colors.card }]}>
      <View style={styles.streakHeader}>
        <Text style={styles.streakEmoji}>🔥</Text>
        <Text style={[styles.streakTitle, { color: colors.text }]}>{streak} day streak!</Text>
      </View>
      <View style={styles.weekRow}>
        {labels.map((label, idx) => (
          <View key={label} style={styles.dayDotWrap}>
            <Text style={[styles.dayLabel, { color: colors.textMuted }]}>{label}</Text>
            <View style={[styles.dayDot, { backgroundColor: activeDays[idx] ? '#00C48C' : colors.border }]} />
          </View>
        ))}
      </View>
      <Text style={[styles.streakSub, { color: colors.textMuted }]}>Best streak: {bestStreak} days</Text>
      {atRisk ? (
        <View style={[styles.warningBadge, { backgroundColor: '#FFE7CF' }]}>
          <Text style={styles.warningText}>Study today to keep your streak!</Text>
        </View>
      ) : null}
    </View>
  );
}

function QuickStatsWidget({
  todaysMinutes,
  weekMinutes,
  topSubject,
  tasksDone,
}: {
  todaysMinutes: number;
  weekMinutes: number;
  topSubject: string;
  tasksDone: number;
}) {
  const { colors } = useAppTheme();
  const stats = [
    { key: 'today', icon: <Timer size={18} color={colors.primary} />, value: formatHours(todaysMinutes), label: "Today's Study Time" },
    { key: 'week', icon: <Clock3 size={18} color={colors.primary} />, value: formatHours(weekMinutes), label: "This Week's Hours" },
    { key: 'subject', icon: <BookMarked size={18} color={colors.primary} />, value: topSubject, label: 'Most Studied Subject' },
    { key: 'tasks', icon: <Target size={18} color={colors.primary} />, value: `${tasksDone}`, label: 'Tasks Completed Today' },
  ];

  return (
    <View>
      <SectionHeader title="Quick Stats" colors={colors} />
      <View style={styles.statsGrid}>
        {stats.map((item) => (
          <LinearGradient
            key={item.key}
            colors={[colors.card, `${colors.primary}14`]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.statCard, { borderColor: colors.border }]}
          >
            {item.icon}
            <Text style={[styles.statValue, { color: colors.text }]} numberOfLines={1}>
              {item.value}
            </Text>
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>{item.label}</Text>
          </LinearGradient>
        ))}
      </View>
    </View>
  );
}

function MentorTipsSection({
  tips,
  loading,
  onSeeAll,
  onOpenTip,
}: {
  tips: MentorTipItem[];
  loading: boolean;
  onSeeAll?: () => void;
  onOpenTip?: (contentId: string) => void;
}) {
  const { colors } = useAppTheme();
  if (!loading && tips.length === 0) return null;

  return (
    <View>
      <SectionHeader
        title="Tips from Toppers"
        colors={colors}
        actionLabel={onSeeAll ? 'See all' : undefined}
        onActionPress={onSeeAll}
      />
      {loading ? (
        <View style={{ gap: 8 }}>
          <ListItemSkeleton />
          <ListItemSkeleton />
        </View>
      ) : (
        <FlatList
          horizontal
          data={tips}
          keyExtractor={(item) => item.id}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingRight: 12 }}
          renderItem={({ item }) => (
            <View style={[styles.mentorCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={styles.mentorHead}>
                {item.mentorPhoto ? (
                  <Image source={{ uri: item.mentorPhoto }} style={styles.mentorImage} />
                ) : (
                  <View style={[styles.mentorImagePlaceholder, { backgroundColor: colors.border }]}>
                    <Sparkles size={16} color={colors.textMuted} />
                  </View>
                )}
                <Text style={[styles.mentorName, { color: colors.text }]}>{item.mentorName}</Text>
              </View>
              <Text style={[styles.mentorTip, { color: colors.text }]} numberOfLines={2}>
                {item.body}
              </Text>
              <Pressable onPress={() => onOpenTip?.(item.id)} disabled={!onOpenTip}>
                <Text style={[styles.readMore, { color: colors.primary }]}>Read More</Text>
              </Pressable>
            </View>
          )}
        />
      )}
    </View>
  );
}

function SpeedDialFab({
  open,
  onToggle,
  onAction,
}: {
  open: boolean;
  onToggle: () => void;
  onAction: (action: FabAction) => void;
}) {
  const actions: { key: FabAction; label: string; icon: React.ReactNode }[] = [
    { key: 'addTask', label: 'Add Task', icon: <Plus size={16} color="#FFFFFF" /> },
    { key: 'startFocus', label: 'Start Focus', icon: <AlarmClock size={16} color="#FFFFFF" /> },
    { key: 'logStudy', label: 'Log Study', icon: <Zap size={16} color="#FFFFFF" /> },
  ];

  return (
    <View style={styles.fabWrap}>
      {open
        ? actions.map((action) => (
            <Pressable key={action.key} style={styles.fabAction} onPress={() => onAction(action.key)}>
              <LinearGradient colors={['#6C63FF', '#8D86FF']} style={styles.fabActionIcon}>
                {action.icon}
              </LinearGradient>
              <Text style={styles.fabActionLabel}>{action.label}</Text>
            </Pressable>
          ))
        : null}
      <Pressable onPress={onToggle}>
        <LinearGradient colors={['#6C63FF', '#8D86FF']} style={styles.fabMain}>
          <Plus size={26} color="#FFFFFF" style={{ transform: [{ rotate: open ? '45deg' : '0deg' }] }} />
        </LinearGradient>
      </Pressable>
    </View>
  );
}

export function HomeScreen() {
  const { colors, resolvedScheme, setPreference } = useAppTheme();
  const insets = useSafeAreaInsets();
  const stackNavigation = useNavigation<NativeStackNavigationProp<HomeStackParamList>>();
  const tabNavigation = useNavigation<BottomTabNavigationProp<MainTabParamList>>();
  const user = useAuthStore((s) => s.user);
  const userExams = useExamStore((s) => s.userExams);
  const fetchUserExams = useExamStore((s) => s.fetchUserExams);
  const examsLoading = useExamStore((s) => s.loading.fetchUser);
  const todayTasks = useTaskStore((s) => s.todayTasks);
  const fetchTasks = useTaskStore((s) => s.fetchTasks);
  const toggleComplete = useTaskStore((s) => s.toggleComplete);
  const tasksLoading = useTaskStore((s) => s.loading.fetch);
  const fetchLogs = useStudyLogStore((s) => s.fetchLogs);
  const weeklyStats = useStudyLogStore((s) => s.weeklyStats);
  const todayLogs = useStudyLogStore((s) => s.todayLogs);
  const logsLoading = useStudyLogStore((s) => s.loading.fetch);
  const isFocusRunning = useFocusStore((s) => s.isRunning);
  const elapsedSeconds = useFocusStore((s) => s.elapsedSeconds);
  const preferredStudyTime = useSettingsStore((s) => s.preferredStudyTime);
  const language = useSettingsStore((s) => s.language);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const isPremium = useSubscriptionStore((s) => s.isPremium);

  const [refreshing, setRefreshing] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const notificationCount = useNotificationInboxStore((s) => s.unreadCount);
  const [dailyQuote, setDailyQuote] = useState<Quote | null>(null);
  const [isQuoteSaved, setIsQuoteSaved] = useState(false);
  const [quoteLoading, setQuoteLoading] = useState(true);
  const [mentorTips, setMentorTips] = useState<MentorTipItem[]>([]);
  const [mentorLoading, setMentorLoading] = useState(true);
  const [weekActiveDays, setWeekActiveDays] = useState<boolean[]>(new Array(7).fill(false));
  const [fabOpen, setFabOpen] = useState(false);
  const [topSubject, setTopSubject] = useState('N/A');
  const [currentHour, setCurrentHour] = useState(() => new Date().getHours());

  const greeting = useMemo(() => getGreetingLabel(currentHour), [currentHour]);
  const displayName = user?.name?.trim() ? user.name : 'Learner';
  const todayKey = useMemo(() => format(new Date(), 'yyyy-MM-dd'), []);

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentHour(new Date().getHours());
    }, 60 * 1000);
    return () => clearInterval(timer);
  }, []);

  const loadHomeExtras = useCallback(async () => {
    const uid = user?.id ?? (await supabase.auth.getUser()).data.user?.id;
    if (!uid) return;

    const monday = startOfWeek(new Date(), { weekStartsOn: 1 });
    const sunday = endOfWeek(new Date(), { weekStartsOn: 1 });
    const from = format(monday, 'yyyy-MM-dd');
    const to = format(sunday, 'yyyy-MM-dd');

    setQuoteLoading(true);
    setMentorLoading(true);
    try {
      const examHint = useExamStore.getState().userExams[0]?.exam?.name ?? null;
      const [weeklyLogsRes, mentorRes] = await Promise.all([
        supabase
          .from('study_logs')
          .select('date,subject,duration_minutes')
          .eq('user_id', uid)
          .gte('date', from)
          .lte('date', to),
        supabase
          .from('mentor_content')
          .select('id,title,body,mentor:mentors(name,photo_url)')
          .eq('published', true)
          .eq('content_type', 'tip')
          .limit(3),
      ]);

      if (!weeklyLogsRes.error) {
        const logs = weeklyLogsRes.data ?? [];
        const active = [...Array(7)].map((_, idx) => {
          const key = format(addDays(monday, idx), 'yyyy-MM-dd');
          return logs.some((log) => log.date === key);
        });
        setWeekActiveDays(active);

        const subjectTotals = new Map<string, number>();
        for (const log of logs) {
          const current = subjectTotals.get(log.subject) ?? 0;
          subjectTotals.set(log.subject, current + (log.duration_minutes ?? 0));
        }
        const sorted = [...subjectTotals.entries()].sort((a, b) => b[1] - a[1]);
        setTopSubject(sorted[0]?.[0] ?? 'N/A');
      }

      const selected = await resolveDailyQuote({ preferredStudyTime, examHint });
      if (selected) {
        setDailyQuote(selected);
        const savedRes = await supabase
          .from('user_saved_quotes')
          .select('quote_id')
          .eq('user_id', uid)
          .eq('quote_id', selected.id)
          .maybeSingle();
        setIsQuoteSaved(Boolean(savedRes.data && !savedRes.error));
      } else {
        setDailyQuote(null);
        setIsQuoteSaved(false);
      }

      if (!mentorRes.error) {
        const parsed: MentorTipItem[] = (mentorRes.data ?? []).map((row) => {
          const mentor = Array.isArray(row.mentor) ? row.mentor[0] : row.mentor;
          return {
            id: row.id,
            title: row.title,
            body: row.body,
            mentorName: mentor?.name ?? 'Topper',
            mentorPhoto: mentor?.photo_url ?? null,
          };
        });
        setMentorTips(parsed);
      }
    } finally {
      setQuoteLoading(false);
      setMentorLoading(false);
    }
  }, [todayKey, user?.id, preferredStudyTime]);

  const loadDashboard = useCallback(async (): Promise<boolean> => {
    try {
      await fetchUserExams();
      await Promise.all([fetchTasks(new Date()), fetchLogs(new Date()), loadHomeExtras()]);
      return true;
    } catch (_error) {
      return false;
    } finally {
      setInitialLoading(false);
    }
  }, [fetchLogs, fetchTasks, fetchUserExams, loadHomeExtras]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useFocusEffect(
    useCallback(() => {
      void fetchTasks(new Date());
      void fetchLogs(new Date());
    }, [fetchLogs, fetchTasks]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    const ok = await loadDashboard();
    if (!ok) {
      Toast.show({
        type: 'error',
        text1: 'Could not refresh dashboard',
        text2: 'Please check your internet connection and try again.',
      });
    }
    setRefreshing(false);
  }, [loadDashboard]);

  const onToggleTask = useCallback(
    async (task: Task) => {
      await Haptics.selectionAsync();
      const markingComplete = !task.completed;
      const result = await toggleComplete(task.id, !task.completed);
      if (!result.success) {
        Toast.show({ type: 'error', text1: result.error });
        return;
      }
      if (markingComplete) {
        Toast.show({
          type: 'success',
          text1: 'Task done',
          text2: 'Tap to log extra study time',
          visibilityTime: 4500,
          onPress: () => {
            navigateToStudyLog({
              initialDate: task.date,
              subject: task.subject?.trim() ? task.subject : undefined,
              chapter: task.chapter,
              topic: task.topic,
            });
          },
        });
      }
    },
    [toggleComplete],
  );

  const onSaveQuote = useCallback(async () => {
    const uid = user?.id ?? (await supabase.auth.getUser()).data.user?.id;
    if (!uid || !dailyQuote) return;
    if (isQuoteSaved) {
      await supabase.from('user_saved_quotes').delete().eq('user_id', uid).eq('quote_id', dailyQuote.id);
      setIsQuoteSaved(false);
      return;
    }
    await supabase.from('user_saved_quotes').insert({ user_id: uid, quote_id: dailyQuote.id });
    setIsQuoteSaved(true);
  }, [dailyQuote, isQuoteSaved, user?.id]);

  const onFabAction = useCallback(
    async (action: FabAction) => {
      setFabOpen(false);
      if (action === 'addTask') {
        tabNavigation.navigate('PlannerTab', { screen: 'AddTask' });
        return;
      }
      if (action === 'startFocus') {
        tabNavigation.navigate('FocusTab', { screen: 'FocusSetup' });
        return;
      }
      navigateToStudyLog();
    },
    [tabNavigation],
  );

  const onOpenTopperArticle = useCallback(
    async (contentId: string) => {
      if (!isPremium) {
        const allowed = await canOpenTopperArticleFreeTier();
        if (!allowed) {
          Alert.alert(
            'Weekly limit reached',
            `Free plan includes ${TOPPER_FREE_WEEKLY_ARTICLE_LIMIT} topper articles per week. Go premium for unlimited access.`,
          );
          return;
        }
        await showArticleOpenInterstitial();
        await recordTopperArticleOpen();
      }
      stackNavigation.navigate('TopperArticle', { contentId });
    },
    [isPremium, stackNavigation],
  );

  const onToggleTheme = useCallback(() => {
    const nextTheme = resolvedScheme === 'dark' ? 'light' : 'dark';
    setPreference(nextTheme);
    void updateSettings({ themePreference: nextTheme }).then((result) => {
      if (!result.success) {
        Toast.show({ type: 'error', text1: 'Theme update failed', text2: result.error });
      }
    });
  }, [resolvedScheme, setPreference, updateSettings]);

  const todaysStudyMinutes = useMemo(() => {
    const base = todayLogs.reduce((acc, log) => acc + (log.duration_minutes ?? 0), 0);
    return base + (isFocusRunning ? elapsedSeconds / 60 : 0);
  }, [elapsedSeconds, isFocusRunning, todayLogs]);

  const weekMinutes = useMemo(
    () => weeklyStats.totalMinutes + (isFocusRunning ? elapsedSeconds / 60 : 0),
    [elapsedSeconds, isFocusRunning, weeklyStats.totalMinutes],
  );

  const tasksCompletedToday = useMemo(() => todayTasks.filter((t) => t.completed).length, [todayTasks]);
  const streak = user?.streak_count ?? 0;
  const bestStreak = Math.max(streak, user?.streak_count ?? 0);
  const atRisk = useMemo(() => {
    if (!user?.streak_last_date) return true;
    return !isSameDay(parseISO(user.streak_last_date), new Date());
  }, [user?.streak_last_date]);

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top, flex: 1 }]}>
      <View style={styles.topBar}>
        <View>
          <Text style={[styles.greetingMain, { color: colors.text }]}>{greeting}, {displayName}!</Text>
          <Text style={[styles.greetingSub, { color: colors.textMuted }]}>Let&apos;s make today count.</Text>
        </View>
        <View style={styles.topActions}>
          <Pressable style={[styles.iconCircle, { backgroundColor: colors.card }]} onPress={onToggleTheme}>
            {resolvedScheme === 'dark' ? <Sun size={18} color={colors.text} /> : <Moon size={18} color={colors.text} />}
          </Pressable>
          <Pressable
            style={[styles.iconCircle, { backgroundColor: colors.card }]}
            onPress={navigateToNotificationSettingsModal}
          >
            <Bell size={18} color={colors.text} />
            {notificationCount > 0 ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{notificationCount > 9 ? '9+' : notificationCount}</Text>
              </View>
            ) : null}
          </Pressable>
          <Pressable
            style={[styles.iconCircle, { backgroundColor: colors.card }]}
            onPress={() => tabNavigation.navigate('ProfileTab', { screen: 'Settings' })}
          >
            <Settings size={18} color={colors.text} />
          </Pressable>
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: 120 + insets.bottom + (isPremium ? 0 : 56) },
        ]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
      >
        {initialLoading ? (
          <HomeSkeleton colors={colors} />
        ) : (
          <>
            <View>
              <SectionHeader title="Exam Countdowns" colors={colors} />
              <FlatList
                horizontal
                data={userExams}
                keyExtractor={(item) => item.id}
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 12, paddingRight: 12 }}
                renderItem={({ item }) => (
                  <ExamCountdownCard
                    exam={item}
                    onPressCta={() => tabNavigation.navigate('FocusTab', { screen: 'FocusSetup' })}
                    onPressCard={() => {
                      if (!item.exam_id) {
                        Toast.show({
                          type: 'error',
                          text1: 'Exam details unavailable',
                          text2: 'Please edit or re-add this exam.',
                        });
                        return;
                      }
                      stackNavigation.navigate('ExamDetail', { examId: item.exam_id });
                    }}
                  />
                )}
                ListFooterComponent={<AddExamCard onPress={() => stackNavigation.navigate('AddExam')} />}
              />
              {examsLoading ? (
                <View style={[styles.skeletonBlock, { height: 20, marginTop: 8, backgroundColor: colors.border }]} />
              ) : null}
            </View>

            <TodayTasksWidget
              tasks={todayTasks}
              loading={tasksLoading}
              onToggle={onToggleTask}
              onSeeAll={() => tabNavigation.navigate('PlannerTab', { screen: 'Planner' })}
              onAddTask={() => tabNavigation.navigate('PlannerTab', { screen: 'AddTask' })}
            />

            <StudyStreakWidget streak={streak} bestStreak={bestStreak} activeDays={weekActiveDays} atRisk={atRisk} />

            {!isPremium ? <NativeAdCard /> : null}

            <QuickStatsWidget
              todaysMinutes={todaysStudyMinutes}
              weekMinutes={weekMinutes}
              topSubject={topSubject}
              tasksDone={tasksCompletedToday}
            />

            <View>
              <SectionHeader
                title="Daily Quote"
                actionLabel="Saved"
                onActionPress={() => stackNavigation.navigate('SavedQuotes')}
                colors={colors}
              />
              <DailyQuoteCard
                quote={dailyQuote}
                saved={isQuoteSaved}
                loading={quoteLoading}
                language={language}
                onSave={onSaveQuote}
                onOpenDetail={() => {
                  if (dailyQuote) navigateToQuoteDetail({ initialQuote: dailyQuote });
                }}
              />
            </View>

            {!isPremium ? <NativeAdCard /> : null}

            <MentorTipsSection
              tips={mentorTips}
              loading={mentorLoading}
              onSeeAll={() => stackNavigation.navigate('TopperStories')}
              onOpenTip={(contentId) => {
                void onOpenTopperArticle(contentId);
              }}
            />
            {logsLoading ? <View style={[styles.skeletonBlock, { height: 1, backgroundColor: colors.border }]} /> : null}
          </>
        )}
      </ScrollView>

      {!isPremium ? (
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: insets.bottom + 52,
            alignItems: 'center',
            zIndex: 4,
          }}
        >
          <BannerAdSlot />
        </View>
      ) : null}

      <View style={{ position: 'absolute', right: 18, bottom: 18 + insets.bottom }}>
        <SpeedDialFab open={fabOpen} onToggle={() => setFabOpen((prev) => !prev)} onAction={onFabAction} />
      </View>
    </View>
  );
}

export function ExamDetailScreen() {
  const { colors, spacing, typography } = useAppTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList, 'ExamDetail'>>();
  const route = useRoute<RouteProp<HomeStackParamList, 'ExamDetail'>>();
  const userExams = useExamStore((s) => s.userExams);
  const allExams = useExamStore((s) => s.allExams);
  const fetchAllExams = useExamStore((s) => s.fetchAllExams);
  const removeExam = useExamStore((s) => s.removeExam);
  const [now, setNow] = useState(() => new Date());
  const [expanded, setExpanded] = useState({
    examDetails: true,
    importantDates: true,
    quickLinks: true,
  });
  const [loadingAllExams, setLoadingAllExams] = useState(false);
  const [savingReminder, setSavingReminder] = useState(false);
  const isExpoGo = Constants.appOwnership === 'expo';
  const [reminderToggles, setReminderToggles] = useState<Record<1 | 3 | 7 | 15 | 30, boolean>>({
    30: false,
    15: false,
    7: false,
    3: false,
    1: false,
  });
  const [scheduledReminderIds, setScheduledReminderIds] = useState<Partial<Record<1 | 3 | 7 | 15 | 30, string>>>({});

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (allExams.length > 0) return;
    let active = true;
    const loadExams = async () => {
      setLoadingAllExams(true);
      await fetchAllExams();
      if (active) {
        setLoadingAllExams(false);
      }
    };
    void loadExams();
    return () => {
      active = false;
    };
  }, [allExams.length, fetchAllExams]);

  const userExam = useMemo(
    () => userExams.find((item) => item.exam_id === route.params.examId),
    [route.params.examId, userExams],
  );
  const exam = userExam?.exam ?? allExams.find((item) => item.id === route.params.examId) ?? null;
  const examDateRaw = userExam?.custom_exam_date ?? exam?.exam_date ?? null;
  const examDate = examDateRaw ? parseISO(examDateRaw) : null;
  const totalMs = examDate ? Math.max(0, examDate.getTime() - now.getTime()) : 0;
  const totalSeconds = Math.floor(totalMs / 1000);
  const days = Math.floor(totalSeconds / (24 * 60 * 60));
  const months = Math.floor(days / 30);
  const dayRemainder = days % 30;
  const hours = Math.floor((totalSeconds % (24 * 60 * 60)) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const shareMessage = `Only ${days} days left for ${exam?.name ?? 'your exam'}! 💪 #ExamReady`;

  const timelineItems = useMemo(() => {
    const rows = [
      { key: 'registration_start', label: 'Registration Start', date: exam?.registration_start ?? null },
      { key: 'registration_end', label: 'Registration End', date: exam?.registration_end ?? null },
      { key: 'admit_card_date', label: 'Admit Card', date: exam?.admit_card_date ?? null },
      { key: 'exam_date', label: 'Exam Date', date: examDateRaw },
      { key: 'result_date', label: 'Result Date', date: exam?.result_date ?? null },
    ];
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const currentIndex = rows.findIndex((item) => {
      if (!item.date) return false;
      const dt = parseISO(item.date);
      const normalized = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
      return normalized >= today;
    });
    return rows.map((item, index) => {
      if (!item.date) {
        return { ...item, status: 'pending' as const };
      }
      const dt = parseISO(item.date);
      const normalized = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate()).getTime();
      if (normalized < today) {
        return { ...item, status: 'completed' as const };
      }
      if (index === currentIndex) {
        return { ...item, status: 'current' as const };
      }
      return { ...item, status: 'upcoming' as const };
    });
  }, [exam?.admit_card_date, exam?.registration_end, exam?.registration_start, exam?.result_date, examDateRaw, now]);

  const quickLinks = useMemo(() => {
    const name = exam?.name ?? 'exam';
    return [
      { key: 'official', label: 'Official Website', url: exam?.official_website ?? null },
      {
        key: 'pyq',
        label: 'Previous Year Papers',
        url: `https://www.google.com/search?q=${encodeURIComponent(`${name} previous year papers pdf`)}`,
      },
      {
        key: 'books',
        label: 'Recommended Books',
        url: `https://www.google.com/search?q=${encodeURIComponent(`best books for ${name}`)}`,
      },
    ];
  }, [exam?.name, exam?.official_website]);

  const openLink = useCallback(async (url: string | null) => {
    if (!url) return;
    const canOpen = await Linking.canOpenURL(url);
    if (canOpen) {
      await Linking.openURL(url);
    }
  }, []);

  const onShareCountdown = useCallback(async () => {
    const encoded = encodeURIComponent(shareMessage);
    const whatsappUrl = `whatsapp://send?text=${encoded}`;
    const canOpenWhatsApp = await Linking.canOpenURL(whatsappUrl);
    if (canOpenWhatsApp) {
      await Linking.openURL(whatsappUrl);
      return;
    }
    await Share.share({ message: shareMessage });
  }, [shareMessage]);

  const onToggleReminder = useCallback(
    async (dayBefore: 1 | 3 | 7 | 15 | 30, enabled: boolean) => {
      setReminderToggles((prev) => ({ ...prev, [dayBefore]: enabled }));

      if (isExpoGo) {
        if (enabled) {
          setReminderToggles((prev) => ({ ...prev, [dayBefore]: false }));
          Toast.show({
            type: 'error',
            text1: 'Reminders need a development build',
            text2: 'Expo Go on Android does not support notification reminders.',
          });
        }
        return;
      }

      if (!examDate) {
        if (enabled) {
          setReminderToggles((prev) => ({ ...prev, [dayBefore]: false }));
          Toast.show({
            type: 'info',
            text1: 'Exam date unavailable',
            text2: 'Set an exam date first to schedule reminders.',
          });
        }
        return;
      }

      setSavingReminder(true);
      try {
        if (!enabled) {
          const idToCancel = scheduledReminderIds[dayBefore];
          if (idToCancel) {
            await Notifications.cancelScheduledNotificationAsync(idToCancel);
          }
          setScheduledReminderIds((prev) => ({ ...prev, [dayBefore]: undefined }));
          return;
        }

        const permission = await Notifications.getPermissionsAsync();
        if (permission.status !== 'granted') {
          const requested = await Notifications.requestPermissionsAsync();
          if (requested.status !== 'granted') {
            setReminderToggles((prev) => ({ ...prev, [dayBefore]: false }));
            Toast.show({
              type: 'info',
              text1: 'Notification permission needed',
              text2: 'Enable notifications to receive exam reminders.',
            });
            return;
          }
        }

        const reminderDate = new Date(examDate);
        reminderDate.setDate(reminderDate.getDate() - dayBefore);
        reminderDate.setHours(9, 0, 0, 0);
        const secondsUntil = Math.floor((reminderDate.getTime() - Date.now()) / 1000);

        if (secondsUntil <= 60) {
          setReminderToggles((prev) => ({ ...prev, [dayBefore]: false }));
          Toast.show({
            type: 'info',
            text1: 'Reminder time has passed',
            text2: `The ${dayBefore}-day reminder can no longer be scheduled for this exam date.`,
          });
          return;
        }

        const notificationId = await Notifications.scheduleNotificationAsync({
          content: {
            title: `${exam?.name ?? 'Exam'} Reminder`,
            body: `${dayBefore} day${dayBefore > 1 ? 's' : ''} left. Stay consistent!`,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: secondsUntil,
            repeats: false,
          },
        });

        setScheduledReminderIds((prev) => ({ ...prev, [dayBefore]: notificationId }));
        Toast.show({
          type: 'success',
          text1: 'Reminder set',
          text2: `${dayBefore} day${dayBefore > 1 ? 's' : ''} before exam at 9:00 AM.`,
        });
      } finally {
        setSavingReminder(false);
      }
    },
    [exam?.name, examDate, isExpoGo, scheduledReminderIds],
  );

  const onRemoveExam = useCallback(() => {
    if (!userExam) return;
    Alert.alert('Remove Exam', `Remove ${exam?.name ?? 'this exam'} from your list?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            const result = await removeExam(userExam.id);
            if (result.success) {
              navigation.goBack();
            }
          })();
        },
      },
    ]);
  }, [exam?.name, navigation, removeExam, userExam]);

  const timelineColor = useCallback(
    (status: 'completed' | 'upcoming' | 'current' | 'pending') => {
      if (status === 'completed') return colors.success;
      if (status === 'current') return '#F59E0B';
      if (status === 'upcoming') return colors.primary;
      return colors.border;
    },
    [colors.border, colors.primary, colors.success],
  );

  const examAccent = exam?.color ?? colors.primary;

  if (!exam && loadingAllExams) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }]}>
        <Text style={{ color: colors.textMuted }}>Loading exam details...</Text>
      </View>
    );
  }

  if (!exam) {
    return (
      <View style={[styles.root, { backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }]}>
        <Text style={{ color: colors.text }}>Exam not found.</Text>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.examDetailHeader,
          {
            paddingTop: Math.max(insets.top, spacing.md),
            paddingHorizontal: spacing.lg,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <Pressable onPress={() => navigation.goBack()} style={styles.headerIcon}>
          <Text style={{ color: colors.text, fontSize: typography.size.lg }}>{'<'}</Text>
        </Pressable>
        <Text numberOfLines={1} style={{ color: colors.text, fontSize: typography.size.lg, fontWeight: '800', flex: 1 }}>
          {exam.name}
        </Text>
        <Pressable onPress={() => void onShareCountdown()} style={styles.headerIcon}>
          <Share2 size={18} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: 180 + insets.bottom }}>
        <LinearGradient
          colors={[`${examAccent}22`, `${colors.background}`]}
          style={{ margin: spacing.lg, borderRadius: 20, padding: spacing.lg }}
        >
          <View
            style={[
              styles.countdownCircle,
              {
                borderColor: `${examAccent}55`,
                backgroundColor: `${examAccent}12`,
              },
            ]}
          >
            <Text style={{ color: colors.text, fontSize: 48, fontWeight: '800' }}>{days}</Text>
            <Text style={{ color: colors.textMuted, fontSize: typography.size.sm }}>Days Left</Text>
          </View>
          <View style={[styles.countdownSplitRow, { marginTop: spacing.md }]}>
            {[
              { label: 'Months', value: months },
              { label: 'Days', value: dayRemainder },
              { label: 'Hours', value: hours },
              { label: 'Minutes', value: minutes },
              { label: 'Seconds', value: seconds },
            ].map((item) => (
              <View key={item.label} style={[styles.countdownCell, { backgroundColor: colors.card }]}>
                <Text style={{ color: colors.text, fontWeight: '800' }}>{String(item.value).padStart(2, '0')}</Text>
                <Text style={{ color: colors.textMuted, fontSize: typography.size.xs }}>{item.label}</Text>
              </View>
            ))}
          </View>
        </LinearGradient>

        <View style={{ paddingHorizontal: spacing.lg, gap: spacing.md }}>
          <View style={[styles.sectionCard, { backgroundColor: colors.card }]}>
            <Pressable
              style={styles.sectionToggle}
              onPress={() => setExpanded((prev) => ({ ...prev, examDetails: !prev.examDetails }))}
            >
              <Text style={{ color: colors.text, fontSize: typography.size.md, fontWeight: '700' }}>Exam Details</Text>
              {expanded.examDetails ? <ChevronUp size={18} color={colors.textMuted} /> : <ChevronDown size={18} color={colors.textMuted} />}
            </Pressable>
            {expanded.examDetails ? (
              <View style={[styles.detailsGrid, { marginTop: spacing.sm }]}>
                {[
                  { label: 'Conducting Body', value: exam.conducting_body ?? 'TBA' },
                  { label: 'Mode', value: exam.mode ?? 'TBA' },
                  { label: 'Total Marks', value: exam.total_marks ? String(exam.total_marks) : 'TBA' },
                  { label: 'Duration', value: formatDurationMinutes(exam.duration_minutes) },
                  {
                    label: 'Negative Marking',
                    value: exam.negative_marking ? `Yes (${exam.negative_mark_value ?? 0})` : 'No',
                  },
                  { label: 'Number of Questions', value: exam.total_marks ? String(exam.total_marks) : 'TBA' },
                ].map((item) => (
                  <View key={item.label} style={styles.detailRow}>
                    <Text style={{ color: colors.textMuted }}>{item.label}</Text>
                    <Text style={{ color: colors.text, fontWeight: '600' }}>{item.value}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>

          <View style={[styles.sectionCard, { backgroundColor: colors.card }]}>
            <Pressable
              style={styles.sectionToggle}
              onPress={() => setExpanded((prev) => ({ ...prev, importantDates: !prev.importantDates }))}
            >
              <Text style={{ color: colors.text, fontSize: typography.size.md, fontWeight: '700' }}>Important Dates</Text>
              {expanded.importantDates ? (
                <ChevronUp size={18} color={colors.textMuted} />
              ) : (
                <ChevronDown size={18} color={colors.textMuted} />
              )}
            </Pressable>
            {expanded.importantDates ? (
              <View style={{ marginTop: spacing.md }}>
                {timelineItems.map((item, idx) => {
                  const color = timelineColor(item.status);
                  return (
                    <View key={item.key} style={styles.timelineRow}>
                      <View style={styles.timelineTrack}>
                        <View style={[styles.timelineDot, { backgroundColor: color }]} />
                        {idx !== timelineItems.length - 1 ? (
                          <View style={[styles.timelineLine, { backgroundColor: color }]} />
                        ) : null}
                      </View>
                      <View style={{ flex: 1, paddingBottom: spacing.md }}>
                        <Text style={{ color: colors.text, fontWeight: '600' }}>{item.label}</Text>
                        <Text style={{ color: colors.textMuted }}>{formatDateLabel(item.date)}</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            ) : null}
          </View>

          <View style={[styles.sectionCard, { backgroundColor: colors.card }]}>
            <Pressable
              style={styles.sectionToggle}
              onPress={() => setExpanded((prev) => ({ ...prev, quickLinks: !prev.quickLinks }))}
            >
              <Text style={{ color: colors.text, fontSize: typography.size.md, fontWeight: '700' }}>Quick Links</Text>
              {expanded.quickLinks ? <ChevronUp size={18} color={colors.textMuted} /> : <ChevronDown size={18} color={colors.textMuted} />}
            </Pressable>
            {expanded.quickLinks ? (
              <View style={{ marginTop: spacing.sm, gap: spacing.sm }}>
                {quickLinks.map((link) => (
                  <Pressable
                    key={link.key}
                    onPress={() => void openLink(link.url)}
                    style={[styles.linkRow, { borderColor: colors.border }]}
                  >
                    <Text style={{ color: colors.text, fontWeight: '600' }}>{link.label}</Text>
                    <ExternalLink size={16} color={colors.primary} />
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>

          <View style={[styles.sectionCard, { backgroundColor: colors.card }]}>
            <Text style={{ color: colors.text, fontSize: typography.size.md, fontWeight: '700' }}>Custom Reminders</Text>
            <View style={{ marginTop: spacing.sm, gap: spacing.sm }}>
              {[30, 15, 7, 3, 1].map((day) => (
                <View key={day} style={styles.reminderRow}>
                  <Text style={{ color: colors.text }}>{day} days before</Text>
                  <Switch
                    value={reminderToggles[day as 1 | 3 | 7 | 15 | 30]}
                    onValueChange={(value) => void onToggleReminder(day as 1 | 3 | 7 | 15 | 30, value)}
                    trackColor={{ false: colors.border, true: `${colors.primary}88` }}
                    thumbColor={reminderToggles[day as 1 | 3 | 7 | 15 | 30] ? colors.primary : '#F3F4F6'}
                  />
                </View>
              ))}
              {savingReminder ? <Text style={{ color: colors.textMuted, fontSize: typography.size.sm }}>Updating reminders...</Text> : null}
            </View>
          </View>
        </View>
      </ScrollView>

      <View
        style={[
          styles.examDetailActions,
          {
            borderTopColor: colors.border,
            backgroundColor: colors.background,
            paddingBottom: Math.max(insets.bottom, spacing.md),
            paddingHorizontal: spacing.lg,
          },
        ]}
      >
        <Pressable
          onPress={() => (navigation.getParent() as any)?.navigate('FocusTab', { screen: 'FocusSetup' })}
          style={({ pressed }) => [
            styles.primaryActionButton,
            { backgroundColor: colors.primary, opacity: pressed ? 0.86 : 1 },
          ]}
        >
          <Text style={styles.primaryActionLabel}>Start Studying</Text>
        </Pressable>
        <Pressable
          onPress={() => (navigation.getParent() as any)?.navigate('ProfileTab', { screen: 'SyllabusTracker' })}
          style={({ pressed }) => [
            styles.outlineActionButton,
            { borderColor: colors.primary, opacity: pressed ? 0.86 : 1 },
          ]}
        >
          <Text style={{ color: colors.primary, fontWeight: '700' }}>View Syllabus</Text>
        </Pressable>
        <Pressable style={styles.removeActionButton} onPress={onRemoveExam}>
          <Trash2 size={16} color={colors.danger} />
          <Text style={{ color: colors.danger, fontWeight: '700' }}>Remove Exam</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 8,
  },
  greetingSub: { fontSize: 12, fontWeight: '500' },
  greetingMain: { fontSize: 24, fontWeight: '700' },
  topActions: { flexDirection: 'row', gap: 10 },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#FF3D3D',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '700' },
  content: { paddingHorizontal: 18, gap: 16, paddingTop: 8 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  sectionTitle: { fontSize: 18, fontWeight: '700' },
  sectionAction: { fontSize: 13, fontWeight: '600' },
  skeletonBlock: { borderRadius: 14 },
  examCard: {
    width: COUNTDOWN_CARD_WIDTH,
    height: COUNTDOWN_CARD_HEIGHT,
    borderWidth: 2,
    borderRadius: 16,
    padding: 14,
    justifyContent: 'space-between',
  },
  examName: { fontSize: 16, fontWeight: '700' },
  daysWrap: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  daysCount: { fontSize: 48, fontWeight: '800', lineHeight: 52 },
  daysLabel: { fontSize: 14, fontWeight: '500', marginBottom: 10 },
  ticker: { fontSize: 15, fontWeight: '600' },
  examDate: { fontSize: 13 },
  startButton: {
    alignSelf: 'flex-start',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  startButtonLabel: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  addExamCard: {
    width: COUNTDOWN_CARD_WIDTH,
    height: COUNTDOWN_CARD_HEIGHT,
    borderRadius: 16,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  addExamLabel: { fontSize: 14, fontWeight: '700' },
  widgetCard: {
    borderRadius: 16,
    padding: 14,
  },
  progressText: { fontSize: 13, marginBottom: 8 },
  progressBarTrack: { height: 8, borderRadius: 999, overflow: 'hidden' },
  progressBarFill: { height: '100%', borderRadius: 999 },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  subjectDot: { width: 8, height: 8, borderRadius: 4 },
  taskTextCol: { flex: 1 },
  taskTitleWrap: { justifyContent: 'center' },
  taskTitle: { fontSize: 14, fontWeight: '600' },
  taskStrike: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '50%',
    height: 1.5,
    transformOrigin: 'left',
  },
  taskMeta: { fontSize: 12, marginTop: 2 },
  emptyText: { fontSize: 13, paddingVertical: 10 },
  secondaryButton: {
    marginTop: 10,
    borderWidth: 1.2,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  secondaryButtonLabel: { fontSize: 13, fontWeight: '700' },
  streakHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  streakEmoji: { fontSize: 22 },
  streakTitle: { fontSize: 20, fontWeight: '800' },
  weekRow: {
    marginTop: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dayDotWrap: { alignItems: 'center', gap: 5 },
  dayLabel: { fontSize: 11 },
  dayDot: { width: 10, height: 10, borderRadius: 5 },
  streakSub: { marginTop: 12, fontSize: 13 },
  warningBadge: {
    marginTop: 10,
    borderRadius: 999,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  warningText: { fontSize: 12, fontWeight: '700', color: '#B45309' },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  statCard: {
    width: '48.5%',
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    minHeight: 102,
  },
  statValue: { marginTop: 10, fontSize: 19, fontWeight: '800' },
  statLabel: { marginTop: 4, fontSize: 12 },
  quoteText: {
    fontSize: 16,
    lineHeight: 23,
    fontStyle: 'italic',
    marginTop: 6,
  },
  quoteAuthor: { marginTop: 8, fontSize: 13, fontWeight: '600' },
  quoteActions: {
    marginTop: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  iconAction: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 6,
  },
  iconActionText: { fontSize: 12, fontWeight: '600' },
  mentorCard: {
    width: 240,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginRight: 12,
    minHeight: 132,
  },
  mentorHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mentorImage: { width: 28, height: 28, borderRadius: 14 },
  mentorImagePlaceholder: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mentorName: { fontSize: 13, fontWeight: '700' },
  mentorTip: { marginTop: 10, fontSize: 13, lineHeight: 19 },
  readMore: { marginTop: 8, fontSize: 12, fontWeight: '700' },
  fabWrap: { alignItems: 'flex-end', gap: 10 },
  fabMain: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },
  fabAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  fabActionIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabActionLabel: {
    backgroundColor: '#111827',
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
  },
  examDetailHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: 1,
    paddingBottom: 12,
  },
  headerIcon: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
  },
  countdownCircle: {
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 10,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  countdownSplitRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  countdownCell: {
    borderRadius: 10,
    flex: 1,
    minHeight: 54,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionCard: {
    borderRadius: 14,
    padding: 14,
  },
  sectionToggle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detailsGrid: {
    gap: 8,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  timelineRow: {
    flexDirection: 'row',
    gap: 10,
  },
  timelineTrack: {
    width: 16,
    alignItems: 'center',
  },
  timelineDot: {
    width: 11,
    height: 11,
    borderRadius: 6,
    marginTop: 3,
  },
  timelineLine: {
    width: 2,
    flex: 1,
    marginTop: 2,
  },
  linkRow: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reminderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  examDetailActions: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopWidth: 1,
    paddingTop: 10,
    gap: 10,
  },
  primaryActionButton: {
    minHeight: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryActionLabel: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 15,
  },
  outlineActionButton: {
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeActionButton: {
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 8,
  },
});
