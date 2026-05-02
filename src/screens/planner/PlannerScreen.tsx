import {
  addDays,
  addMonths,
  endOfMonth,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useState } from 'react';
import DateTimePicker from '@react-native-community/datetimepicker';
import {
  Alert,
  Dimensions,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  NestableDraggableFlatList,
  NestableScrollContainer,
  ScaleDecorator,
} from 'react-native-draggable-flatlist';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import {
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Plus,
  Sparkles,
} from 'lucide-react-native';

import { TaskCard } from '@/components/tasks/TaskCard';
import { taskSubjectColor } from '@/components/tasks/taskSubjectColor';
import { navigateToStudyLog } from '@/navigation/navigationRef';
import { completeTaskWithSideEffects, applyBulkCompletionAdCounter } from '@/services/taskCompletionService';
import { useAuthStore } from '@/stores/authStore';
import { useExamStore } from '@/stores/examStore';
import { useStudyLogStore } from '@/stores/studyLogStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useTaskStore } from '@/stores/taskStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { PlannerStackParamList } from '@/navigation/types';
import type { Task } from '@/types/database.types';

const TIMELINE_START_MIN = 6 * 60;
const TIMELINE_END_MIN = 24 * 60;
const HOUR_HEIGHT = 48;
const SNAP_MINUTES = 15;
const TIME_GUTTER = 52;

type ViewMode = 'daily' | 'weekly' | 'monthly';
type DailyLayoutMode = 'simple' | 'timeline';

type TaskFilter = 'all' | 'incomplete' | 'completed' | 'high';

function sortTasksForDisplay(tasks: Task[]): Task[] {
  const incomplete = tasks
    .filter((t) => !t.completed)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  const complete = tasks
    .filter((t) => t.completed)
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  return [...incomplete, ...complete];
}

function applyTaskFilter(tasks: Task[], f: TaskFilter): Task[] {
  switch (f) {
    case 'all':
      return tasks;
    case 'incomplete':
      return tasks.filter((t) => !t.completed);
    case 'completed':
      return tasks.filter((t) => t.completed);
    case 'high':
      return tasks.filter((t) => (t.priority ?? '').toLowerCase() === 'high');
    default:
      return tasks;
  }
}

function formatDurationMinutes(value: number | null | undefined): string {
  if (!value) return '1h';
  const hrs = Math.floor(value / 60);
  const mins = value % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins}m`;
}

function formatTimeLabel(minutesFromMidnight: number): string {
  const h = Math.floor(minutesFromMidnight / 60);
  const m = minutesFromMidnight % 60;
  const d = new Date(2000, 0, 1, h, m);
  return format(d, 'h:mm a');
}

function layoutDayTasks(tasks: Task[]): { task: Task; startMin: number; duration: number }[] {
  const sorted = [...tasks].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  let cursor = TIMELINE_START_MIN;
  const out: { task: Task; startMin: number; duration: number }[] = [];
  for (const task of sorted) {
    const dur = Math.max(task.duration_minutes ?? 60, SNAP_MINUTES);
    let start = task.start_minutes;
    if (start == null) {
      start = cursor;
      cursor = start + dur;
    } else {
      start = Math.max(TIMELINE_START_MIN, Math.min(start, TIMELINE_END_MIN - dur));
      cursor = Math.max(cursor, start + dur);
    }
    out.push({ task, startMin: start, duration: dur });
  }
  return out;
}

function heatmapBackground(hours: number, dark: boolean): string {
  if (hours <= 0) return dark ? '#2D2D44' : '#E5E7EB';
  if (hours < 3) return dark ? '#064E3B' : '#D1FAE5';
  if (hours < 6) return dark ? '#047857' : '#6EE7B7';
  return dark ? '#065F46' : '#059669';
}

type TimelineTaskProps = {
  task: Task;
  top: number;
  height: number;
  width: number;
  accent: string;
  textColor: string;
  mutedColor: string;
  fillColor: string;
  onPress: () => void;
  onDragEnd: (deltaY: number) => void;
};

function TimelineTaskBlock({
  task,
  top,
  height,
  width,
  accent,
  textColor,
  mutedColor,
  fillColor,
  onPress,
  onDragEnd,
}: TimelineTaskProps) {
  const translateY = useSharedValue(0);

  const pan = Gesture.Pan()
    .activateAfterLongPress(450)
    .onStart(() => {
      runOnJS(Haptics.impactAsync)(Haptics.ImpactFeedbackStyle.Medium);
    })
    .onUpdate((e) => {
      translateY.value = e.translationY;
    })
    .onEnd(() => {
      const dy = translateY.value;
      translateY.value = withTiming(0, { duration: 180 });
      runOnJS(onDragEnd)(dy);
    });

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        style={[
          styles.taskBlock,
          {
            top,
            height: Math.max(height, 28),
            width,
            left: TIME_GUTTER + 6,
            borderLeftColor: accent,
            backgroundColor: fillColor,
            zIndex: 10,
          },
          animStyle,
        ]}
      >
        <Pressable onPress={onPress} style={styles.taskBlockInner}>
          <Text style={[styles.taskTitle, { color: textColor }]} numberOfLines={2}>
            {task.title}
          </Text>
          <Text style={[styles.taskDuration, { color: mutedColor }]}>
            {formatDurationMinutes(task.duration_minutes)}
          </Text>
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

export function PlannerScreen() {
  const { colors, typography, spacing, resolvedScheme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<PlannerStackParamList>>();
  const route = useRoute<RouteProp<PlannerStackParamList, 'Planner'>>();

  const weekTasks = useTaskStore((s) => s.weekTasks);
  const fetchTasksInRange = useTaskStore((s) => s.fetchTasksInRange);
  const updateTask = useTaskStore((s) => s.updateTask);
  const copyPreviousWeekTasks = useTaskStore((s) => s.copyPreviousWeekTasks);
  const deleteTask = useTaskStore((s) => s.deleteTask);
  const toggleComplete = useTaskStore((s) => s.toggleComplete);
  const reorderTasks = useTaskStore((s) => s.reorderTasks);
  const applyLocalTaskRow = useTaskStore((s) => s.applyLocalTaskRow);
  const userExams = useExamStore((s) => s.userExams);
  const fetchUserExams = useExamStore((s) => s.fetchUserExams);
  const isPremium = useSubscriptionStore((s) => s.isPremium);
  const fetchLogs = useStudyLogStore((s) => s.fetchLogs);
  const refreshSession = useAuthStore((s) => s.refreshSession);

  const [viewMode, setViewMode] = useState<ViewMode>('daily');
  const [dailyLayoutMode, setDailyLayoutMode] = useState<DailyLayoutMode>('simple');
  const [cursorDate, setCursorDate] = useState(() => startOfDay(new Date()));
  const [refreshing, setRefreshing] = useState(false);
  const [nowTick, setNowTick] = useState(() => new Date());
  const [taskFilter, setTaskFilter] = useState<TaskFilter>('incomplete');
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [moveModalOpen, setMoveModalOpen] = useState(false);
  const [movePickDate, setMovePickDate] = useState(() => new Date());
  const [iosMovePickerVisible, setIosMovePickerVisible] = useState(false);
  const [bulkActionLoading, setBulkActionLoading] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setNowTick(new Date()), 60000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const p = route.params;
    if (p?.focusDate) {
      setCursorDate(startOfDay(parseISO(p.focusDate)));
    }
    if (p?.view) {
      setViewMode(p.view);
    }
  }, [route.params?.focusDate, route.params?.view]);

  const range = useMemo(() => {
    const from = format(startOfMonth(addMonths(cursorDate, -1)), 'yyyy-MM-dd');
    const to = format(endOfMonth(addMonths(cursorDate, 1)), 'yyyy-MM-dd');
    return { from, to };
  }, [cursorDate]);

  const load = useCallback(async () => {
    const r = await fetchTasksInRange(range.from, range.to);
    if (!r.success) {
      Toast.show({ type: 'error', text1: r.error });
    }
  }, [fetchTasksInRange, range.from, range.to]);

  useFocusEffect(
    useCallback(() => {
      void load();
      void fetchUserExams();
    }, [load, fetchUserExams]),
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const weekStart = useMemo(
    () => startOfWeek(cursorDate, { weekStartsOn: 1 }),
    [cursorDate],
  );

  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)), [weekStart]);

  const dayKey = format(cursorDate, 'yyyy-MM-dd');
  const tasksForDay = weekTasks.get(dayKey) ?? [];

  useEffect(() => {
    setTaskFilter('incomplete');
    setSelectionMode(false);
    setSelectedIds([]);
  }, [dayKey]);

  const listTasks = useMemo(
    () => applyTaskFilter(sortTasksForDisplay(tasksForDay), taskFilter),
    [tasksForDay, taskFilter],
  );

  const reorderEnabled = taskFilter === 'all' && !selectionMode;
  const pendingCount = tasksForDay.filter((t) => !t.completed).length;
  const completedCount = tasksForDay.filter((t) => t.completed).length;
  const totalCount = tasksForDay.length;

  const pixelsPerMinute = HOUR_HEIGHT / 60;
  const timelineHeight = (TIMELINE_END_MIN - TIMELINE_START_MIN) * pixelsPerMinute;
  const layouts = useMemo(() => layoutDayTasks(tasksForDay), [tasksForDay]);

  const examDateSet = useMemo(() => {
    const set = new Set<string>();
    for (const ue of userExams) {
      const raw = ue.custom_exam_date ?? ue.exam?.exam_date;
      if (raw) {
        try {
          set.add(format(parseISO(raw), 'yyyy-MM-dd'));
        } catch {
          /* ignore */
        }
      }
    }
    return set;
  }, [userExams]);

  const headerLabel = useMemo(() => {
    if (viewMode === 'daily') {
      return format(cursorDate, 'EEEE, d MMMM yyyy');
    }
    if (viewMode === 'weekly') {
      const weekEnd = addDays(weekStart, 6);
      if (isSameMonth(weekStart, weekEnd)) {
        return `${format(weekStart, 'd')}–${format(weekEnd, 'd MMMM yyyy')}`;
      }
      return `${format(weekStart, 'd MMM')} – ${format(weekEnd, 'd MMM yyyy')}`;
    }
    return format(cursorDate, 'MMMM yyyy');
  }, [cursorDate, viewMode, weekStart]);

  const shiftPrev = () => {
    void Haptics.selectionAsync();
    if (viewMode === 'daily') setCursorDate((d) => addDays(d, -1));
    else if (viewMode === 'weekly') setCursorDate((d) => addDays(d, -7));
    else setCursorDate((d) => addMonths(d, -1));
  };

  const shiftNext = () => {
    void Haptics.selectionAsync();
    if (viewMode === 'daily') setCursorDate((d) => addDays(d, 1));
    else if (viewMode === 'weekly') setCursorDate((d) => addDays(d, 7));
    else setCursorDate((d) => addMonths(d, 1));
  };

  const goToday = () => {
    void Haptics.selectionAsync();
    setCursorDate(startOfDay(new Date()));
  };

  const timelineWidth = Dimensions.get('window').width - spacing.lg * 2;

  const nowMinutes = nowTick.getHours() * 60 + nowTick.getMinutes();
  const showNowLine =
    viewMode === 'daily' &&
    isSameDay(cursorDate, nowTick) &&
    nowMinutes >= TIMELINE_START_MIN &&
    nowMinutes <= TIMELINE_END_MIN;
  const nowLineY = (nowMinutes - TIMELINE_START_MIN) * pixelsPerMinute;

  const openAddTask = (date: string, startMinutes: number) => {
    navigation.navigate('AddTask', { date, startMinutes });
  };

  const onCommitDrag = async (task: Task, startMin: number, duration: number, deltaY: number) => {
    const deltaMin = deltaY / pixelsPerMinute;
    const raw = startMin + deltaMin;
    const snapped = Math.round(raw / SNAP_MINUTES) * SNAP_MINUTES;
    const clamped = Math.max(TIMELINE_START_MIN, Math.min(snapped, TIMELINE_END_MIN - duration));
    const r = await updateTask(task.id, { start_minutes: clamped });
    if (!r.success) {
      Toast.show({ type: 'error', text1: r.error });
      return;
    }
    await load();
  };

  const weeklyTotals = useMemo(() => {
    return weekDays.map((d) => {
      const key = format(d, 'yyyy-MM-dd');
      const list = weekTasks.get(key) ?? [];
      const minutes = list.reduce((a, t) => a + (t.duration_minutes ?? 0), 0);
      return { date: d, key, list, minutes, hours: minutes / 60 };
    });
  }, [weekDays, weekTasks]);

  const monthGrid = useMemo(() => {
    const monthStart = startOfMonth(cursorDate);
    const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
    return Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  }, [cursorDate]);

  const monthDayStats = useCallback(
    (d: Date) => {
      const key = format(d, 'yyyy-MM-dd');
      const list = weekTasks.get(key) ?? [];
      const minutes = list.reduce((a, t) => a + (t.duration_minutes ?? 0), 0);
      return { key, list, hours: minutes / 60 };
    },
    [weekTasks],
  );

  const isViewEmpty = useMemo(() => {
    if (viewMode === 'daily') return tasksForDay.length === 0;
    if (viewMode === 'weekly') return weeklyTotals.every((w) => w.list.length === 0);
    return monthGrid
      .filter((d) => isSameMonth(d, cursorDate))
      .every((d) => (weekTasks.get(format(d, 'yyyy-MM-dd')) ?? []).length === 0);
  }, [viewMode, tasksForDay, weeklyTotals, monthGrid, cursorDate, weekTasks]);
  const isFilteredEmpty =
    viewMode === 'daily' && !isViewEmpty && listTasks.length === 0 && taskFilter !== 'all';

  const onCopyLastWeek = () => {
    Alert.alert(
      'Copy last week?',
      'All tasks from the previous week will be duplicated into this week with new dates.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Copy',
          onPress: async () => {
            const r = await copyPreviousWeekTasks(format(weekStart, 'yyyy-MM-dd'));
            if (!r.success) {
              Toast.show({ type: 'error', text1: r.error });
              return;
            }
            Toast.show({ type: 'success', text1: 'Week copied' });
            await load();
          },
        },
      ],
    );
  };

  const onCompleteTask = useCallback(
    async (t: Task) => {
      const r = await toggleComplete(t.id, true);
      if (!r.success) {
        Toast.show({ type: 'error', text1: r.error });
        return;
      }
      Toast.show({
        type: 'success',
        text1: 'Task done',
        text2: 'Tap to log extra study time',
        visibilityTime: 4500,
        onPress: () => {
          navigateToStudyLog({
            initialDate: t.date,
            subject: t.subject?.trim() ? t.subject : undefined,
            chapter: t.chapter,
            topic: t.topic,
          });
        },
      });
    },
    [toggleComplete],
  );

  const onDeleteTask = useCallback(
    async (t: Task) => {
      const r = await deleteTask(t.id);
      if (!r.success) {
        Toast.show({ type: 'error', text1: r.error });
      }
    },
    [deleteTask],
  );

  const onTaskListDragEnd = useCallback(
    ({ data }: { data: Task[] }) => {
      const orderedIds = data.map((task) => task.id);
      void (async () => {
        const r = await reorderTasks(orderedIds, dayKey);
        if (!r.success) {
          Toast.show({ type: 'error', text1: r.error });
        }
      })();
    },
    [dayKey, reorderTasks],
  );

  const toggleTaskSelected = useCallback((id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, []);

  const onBulkComplete = useCallback(async () => {
    if (bulkActionLoading) return;
    const tasks = selectedIds
      .map((id) => tasksForDay.find((x) => x.id === id))
      .filter((x): x is Task => x != null && !x.completed);
    if (!tasks.length) {
      Toast.show({
        type: 'info',
        text1: 'Nothing to complete',
        text2: 'Selected tasks are already completed.',
      });
      setSelectionMode(false);
      setSelectedIds([]);
      return;
    }
    setBulkActionLoading(true);
    try {
      let ok = 0;
      const earnedNames: string[] = [];
      for (const t of tasks) {
        const r = await completeTaskWithSideEffects(t, {
          isPremium,
          skipInterstitial: true,
          skipCounterIncrement: true,
          skipProfileRefresh: true,
        });
        if (r.success) {
          ok += 1;
          applyLocalTaskRow(r.task);
          r.newAchievements.forEach((a) => earnedNames.push(a.name));
        }
      }
      await applyBulkCompletionAdCounter(isPremium, ok);
      void fetchLogs(new Date());
      void refreshSession();
      if (ok > 0) {
        Toast.show({
          type: 'success',
          text1: `${ok} task${ok > 1 ? 's' : ''} completed`,
        });
      }
      if (earnedNames.length) {
        Toast.show({
          type: 'success',
          text1: 'Achievements unlocked',
          text2: [...new Set(earnedNames)].join(', '),
        });
      }
      setSelectedIds([]);
      setSelectionMode(false);
    } finally {
      setBulkActionLoading(false);
    }
  }, [
    applyLocalTaskRow,
    bulkActionLoading,
    fetchLogs,
    isPremium,
    refreshSession,
    selectedIds,
    tasksForDay,
  ]);

  const onBulkDelete = useCallback(() => {
    if (!selectedIds.length || bulkActionLoading) return;
    Alert.alert('Delete tasks', `Remove ${selectedIds.length} tasks? This cannot be undone.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          setBulkActionLoading(true);
          try {
            let deleted = 0;
            for (const id of selectedIds) {
              const r = await deleteTask(id);
              if (!r.success) {
                Toast.show({ type: 'error', text1: r.error });
              } else {
                deleted += 1;
              }
            }
            if (deleted > 0) {
              Toast.show({
                type: 'success',
                text1: `${deleted} task${deleted > 1 ? 's' : ''} deleted`,
              });
            }
            setSelectedIds([]);
            setSelectionMode(false);
          } finally {
            setBulkActionLoading(false);
          }
        },
      },
    ]);
  }, [bulkActionLoading, deleteTask, selectedIds]);

  const confirmBulkMove = useCallback(async () => {
    if (bulkActionLoading) return;
    const nextKey = format(movePickDate, 'yyyy-MM-dd');
    setMoveModalOpen(false);
    setIosMovePickerVisible(false);
    setBulkActionLoading(true);
    try {
      let moved = 0;
      for (const id of selectedIds) {
        const r = await updateTask(id, { date: nextKey });
        if (!r.success) {
          Toast.show({ type: 'error', text1: r.error });
        } else {
          moved += 1;
        }
      }
      if (moved > 0) {
        Toast.show({
          type: 'success',
          text1: `${moved} task${moved > 1 ? 's' : ''} moved`,
          text2: `Updated to ${format(movePickDate, 'd MMM yyyy')}`,
        });
      }
      setSelectedIds([]);
      setSelectionMode(false);
      await load();
    } finally {
      setBulkActionLoading(false);
    }
  }, [bulkActionLoading, load, movePickDate, selectedIds, updateTask]);

  const hoursRange = useMemo(() => {
    const out: number[] = [];
    for (let h = 6; h <= 23; h += 1) out.push(h);
    return out;
  }, []);

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top + spacing.sm }]}>
      <View style={[styles.headerRow, { paddingHorizontal: spacing.lg }]}>
        <Pressable onPress={shiftPrev} hitSlop={10} style={[styles.navBtn, { backgroundColor: colors.card }]}>
          <ChevronLeft size={22} color={colors.text} />
        </Pressable>
        <View style={styles.headerCenter}>
          <Text style={[styles.headerDate, { color: colors.text, fontSize: typography.size.md }]} numberOfLines={2}>
            {headerLabel}
          </Text>
          <Pressable onPress={goToday} style={[styles.todayBtn, { borderColor: colors.primary }]}>
            <Text style={[styles.todayBtnText, { color: colors.primary, fontSize: typography.size.sm }]}>Today</Text>
          </Pressable>
        </View>
        <Pressable onPress={shiftNext} hitSlop={10} style={[styles.navBtn, { backgroundColor: colors.card }]}>
          <ChevronRight size={22} color={colors.text} />
        </Pressable>
      </View>

      <View style={[styles.pillRow, { paddingHorizontal: spacing.lg, gap: spacing.xs, marginTop: spacing.md }]}>
        {(['daily', 'weekly', 'monthly'] as const).map((m) => {
          const active = viewMode === m;
          return (
            <Pressable
              key={m}
              onPress={() => {
                void Haptics.selectionAsync();
                setViewMode(m);
              }}
              style={[
                styles.pill,
                {
                  backgroundColor: active ? colors.primary : colors.card,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
            >
              <Text
                style={{
                  fontWeight: '600',
                  fontSize: typography.size.sm,
                  color: active ? '#FFFFFF' : colors.text,
                  textTransform: 'capitalize',
                }}
              >
                {m}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={{ paddingHorizontal: spacing.lg, marginTop: spacing.sm }}>
        <Pressable
          onPress={() => {
            void Haptics.selectionAsync();
            navigation.navigate('AIPlanner');
          }}
          style={[
            styles.aiPlannerRow,
            {
              backgroundColor: isPremium ? colors.primary + '18' : colors.card,
              borderColor: isPremium ? colors.primary + '55' : colors.border,
            },
          ]}
        >
          <Sparkles size={20} color={isPremium ? colors.primary : colors.textMuted} />
          <View style={{ flex: 1, marginLeft: spacing.sm }}>
            <Text style={{ color: colors.text, fontWeight: '800', fontSize: typography.size.sm }}>
              AI Study Planner {isPremium ? '🤖' : '🔒'}
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, marginTop: 2 }}>
              {isPremium ? 'Build a personalized plan from your syllabus' : 'Premium — personalized AI study plans'}
            </Text>
          </View>
          <Text style={{ color: isPremium ? colors.primary : colors.textMuted, fontWeight: '700', fontSize: typography.size.xs }}>
            Open
          </Text>
        </Pressable>
      </View>

      {viewMode === 'daily' ? (
        <View style={[styles.dailyModeRow, { paddingHorizontal: spacing.lg, marginTop: spacing.md }]}>
          {(
            [
              { key: 'simple' as const, label: 'Simple' },
              { key: 'timeline' as const, label: 'Timeline' },
            ] as const
          ).map(({ key, label }) => {
            const active = dailyLayoutMode === key;
            return (
              <Pressable
                key={key}
                onPress={() => {
                  void Haptics.selectionAsync();
                  setDailyLayoutMode(key);
                }}
                style={[
                  styles.pill,
                  {
                    backgroundColor: active ? colors.primary : colors.card,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    fontWeight: '600',
                    fontSize: typography.size.sm,
                    color: active ? '#FFFFFF' : colors.text,
                  }}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}

      {viewMode === 'daily' && !isViewEmpty ? (
        <NestableScrollContainer
          style={styles.scroll}
          contentContainerStyle={{
            paddingHorizontal: spacing.lg,
            paddingBottom: insets.bottom + 100,
            paddingTop: spacing.md,
            flexGrow: 1,
          }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        >
          {dailyLayoutMode === 'timeline' ? (
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <View style={{ position: 'relative', minHeight: timelineHeight }}>
                {hoursRange.map((h) => {
                  const slotStart = h * 60;
                  const label = format(new Date(2000, 0, 1, h, 0), 'h a');
                  return (
                    <View key={h} style={[styles.hourRow, { height: HOUR_HEIGHT }]}>
                      <Text style={[styles.hourLabel, { color: colors.textMuted, width: TIME_GUTTER }]}>{label}</Text>
                      <Pressable
                        onPress={() => openAddTask(dayKey, slotStart)}
                        style={[
                          styles.hourSlot,
                          { borderBottomColor: colors.border, width: timelineWidth - TIME_GUTTER },
                        ]}
                      >
                        <Text style={[styles.addSlotHint, { color: colors.textMuted }]}>
                          + Add task at {formatTimeLabel(slotStart)}
                        </Text>
                      </Pressable>
                    </View>
                  );
                })}

                {showNowLine ? (
                  <View
                    pointerEvents="none"
                    style={[
                      styles.nowLine,
                      {
                        top: nowLineY,
                        width: timelineWidth - TIME_GUTTER,
                        left: TIME_GUTTER,
                      },
                    ]}
                  >
                    <View style={styles.nowDot} />
                    <View style={styles.nowLineBar} />
                  </View>
                ) : null}

                {layouts.map(({ task, startMin, duration }) => {
                  const top = (startMin - TIMELINE_START_MIN) * pixelsPerMinute;
                  const height = duration * pixelsPerMinute;
                  return (
                    <TimelineTaskBlock
                      key={task.id}
                      task={task}
                      top={top}
                      height={height}
                      width={timelineWidth - TIME_GUTTER - 12}
                      accent={taskSubjectColor(task.subject)}
                      textColor={colors.text}
                      mutedColor={colors.textMuted}
                      fillColor={`${colors.primary}26`}
                      onPress={() => navigation.navigate('TaskDetail', { taskId: task.id })}
                      onDragEnd={(dy) => void onCommitDrag(task, startMin, duration, dy)}
                    />
                  );
                })}
              </View>
            </View>
          ) : null}

          <View style={[styles.quickStatsRow, { marginTop: spacing.md }]}>
            <View style={[styles.quickStatPill, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.quickStatText, { color: colors.text }]}>Pending: {pendingCount}</Text>
            </View>
            <View style={[styles.quickStatPill, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.quickStatText, { color: colors.text }]}>Done: {completedCount}</Text>
            </View>
            <View style={[styles.quickStatPill, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={[styles.quickStatText, { color: colors.text }]}>Total: {totalCount}</Text>
            </View>
          </View>

          <View style={[styles.filterRow, { marginTop: spacing.md }]}>
            <ScrollView
              horizontal
              style={{ flex: 1 }}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterChipsScroll}
            >
              {(
                [
                  { key: 'all' as const, label: 'All' },
                  { key: 'incomplete' as const, label: 'Incomplete' },
                  { key: 'completed' as const, label: 'Completed' },
                  { key: 'high' as const, label: 'High priority' },
                ] as const
              ).map(({ key, label }) => {
                const on = taskFilter === key;
                return (
                  <Pressable
                    key={key}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setTaskFilter(key);
                    }}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: on ? colors.primary : colors.card,
                        borderColor: on ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontWeight: '600',
                        fontSize: typography.size.sm,
                        color: on ? '#FFFFFF' : colors.text,
                      }}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Pressable
              onPress={() => {
                void Haptics.selectionAsync();
                if (selectionMode) {
                  setSelectionMode(false);
                  setSelectedIds([]);
                } else {
                  setSelectionMode(true);
                }
              }}
              style={[styles.selectModeBtn, { borderColor: colors.primary, backgroundColor: colors.card }]}
            >
              <Text style={{ color: colors.primary, fontWeight: '700', fontSize: typography.size.sm }}>
                {selectionMode ? 'Cancel' : 'Select'}
              </Text>
            </Pressable>
          </View>
          {isFilteredEmpty ? (
            <View style={[styles.filteredEmptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Text style={{ color: colors.textMuted, textAlign: 'center' }}>
                No tasks match the current filter.
              </Text>
              <Pressable
                onPress={() => {
                  void Haptics.selectionAsync();
                  setTaskFilter('all');
                }}
                style={styles.filteredEmptyAction}
              >
                <Text style={{ color: colors.primary, fontWeight: '700' }}>Show all tasks</Text>
              </Pressable>
            </View>
          ) : null}

          <NestableDraggableFlatList
            data={listTasks}
            keyExtractor={(item) => item.id}
            onDragEnd={onTaskListDragEnd}
            scrollEnabled={false}
            activationDistance={14}
            renderItem={({ item, drag }) => (
              <ScaleDecorator>
                <TaskCard
                  task={item}
                  subjectTint={taskSubjectColor(item.subject)}
                  textColor={colors.text}
                  mutedColor={colors.textMuted}
                  cardBackground={colors.card}
                  borderColor={colors.border}
                  selectionMode={selectionMode}
                  selected={selectedIds.includes(item.id)}
                  reorderEnabled={reorderEnabled}
                  onToggleSelect={() => toggleTaskSelected(item.id)}
                  onPressRow={() => navigation.navigate('TaskDetail', { taskId: item.id })}
                  onLongPressRow={() => {
                    setSelectionMode(true);
                    setSelectedIds((p) => (p.includes(item.id) ? p : [...p, item.id]));
                  }}
                  onComplete={() => void onCompleteTask(item)}
                  onDelete={() => {
                    Alert.alert('Delete task', 'This cannot be undone.', [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Delete',
                        style: 'destructive',
                        onPress: () => void onDeleteTask(item),
                      },
                    ]);
                  }}
                  drag={drag}
                />
              </ScaleDecorator>
            )}
          />
        </NestableScrollContainer>
      ) : (
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={{
            paddingHorizontal: spacing.lg,
            paddingBottom: insets.bottom + 100,
            paddingTop: spacing.md,
            flexGrow: 1,
          }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />}
        >
          {isViewEmpty ? (
            <View style={styles.emptyWrap}>
              <View style={[styles.emptyIcon, { backgroundColor: colors.card }]}>
                <CalendarRange size={56} color={colors.primary} strokeWidth={1.5} />
              </View>
              <Text style={[styles.emptyTitle, { color: colors.text, fontSize: typography.size.lg }]}>
                No tasks yet. Start planning!
              </Text>
              <Pressable
                onPress={() => openAddTask(dayKey, TIMELINE_START_MIN)}
                style={[styles.emptyCta, { backgroundColor: colors.primary }]}
              >
                <Text style={[styles.emptyCtaText, { fontSize: typography.size.md }]}>Add Task</Text>
              </Pressable>
            </View>
          ) : null}

        {!isViewEmpty && viewMode === 'weekly' ? (
          <View>
            <Pressable
              onPress={onCopyLastWeek}
              style={[styles.copyWeekBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            >
              <Text style={{ color: colors.primary, fontWeight: '600', fontSize: typography.size.sm }}>
                Copy Last Week
              </Text>
            </Pressable>
            <View style={styles.weekGrid}>
              {weeklyTotals.map(({ date, key, list, hours }) => {
                const active = isSameDay(date, cursorDate);
                return (
                  <Pressable
                    key={key}
                    onPress={() => {
                      setCursorDate(startOfDay(date));
                      setViewMode('daily');
                    }}
                    style={[
                      styles.weekCol,
                      {
                        backgroundColor: colors.card,
                        borderColor: active ? colors.primary : colors.border,
                        borderWidth: active ? 2 : 1,
                      },
                    ]}
                  >
                    <Text style={[styles.weekDayName, { color: colors.textMuted }]}>{format(date, 'EEE')}</Text>
                    <Text style={[styles.weekDayNum, { color: colors.text }]}>{format(date, 'd')}</Text>
                    <View style={[styles.badge, { backgroundColor: colors.primary + '22' }]}>
                      <Text style={[styles.badgeText, { color: colors.primary }]}>{list.length}</Text>
                    </View>
                    <View style={styles.dotsCol}>
                      {list.slice(0, 3).map((t) => (
                        <View
                          key={t.id}
                          style={[styles.weekBar, { backgroundColor: taskSubjectColor(t.subject) }]}
                        />
                      ))}
                    </View>
                    <Text style={[styles.weekHours, { color: colors.textMuted }]}>
                      {hours < 0.05 ? '—' : `${hours.toFixed(1)}h`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {!isViewEmpty && viewMode === 'monthly' ? (
          <View style={[styles.monthCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.monthWeekHeader}>
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l, i) => (
                <Text key={`${l}-${i}`} style={[styles.monthWeekLabel, { color: colors.textMuted }]}>
                  {l}
                </Text>
              ))}
            </View>
            {Array.from({ length: 6 }, (_, row) => (
              <View key={row} style={styles.monthRow}>
                {monthGrid.slice(row * 7, row * 7 + 7).map((d) => {
                  const inMonth = isSameMonth(d, cursorDate);
                  const { list, hours } = monthDayStats(d);
                  const dk = format(d, 'yyyy-MM-dd');
                  const isExam = examDateSet.has(dk);
                  const heat = heatmapBackground(hours, resolvedScheme === 'dark');
                  return (
                    <Pressable
                      key={dk}
                      onPress={() => {
                        if (!inMonth) return;
                        setCursorDate(startOfDay(d));
                        setViewMode('daily');
                      }}
                      style={[
                        styles.monthCell,
                        {
                          backgroundColor: heat,
                          borderColor: colors.border,
                          opacity: inMonth ? 1 : 0.35,
                        },
                      ]}
                    >
                      <View style={styles.monthCellTop}>
                        <Text style={[styles.monthCellDay, { color: inMonth ? colors.text : colors.textMuted }]}>
                          {format(d, 'd')}
                        </Text>
                        {isExam ? <Text style={styles.examIcon}>{'\u{1F3AF}'}</Text> : null}
                      </View>
                      <View style={styles.monthDots}>
                        {list.slice(0, 3).map((t) => (
                          <View key={t.id} style={[styles.monthDot, { backgroundColor: taskSubjectColor(t.subject) }]} />
                        ))}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            ))}
          </View>
        ) : null}
        </ScrollView>
      )}

      {selectionMode && selectedIds.length > 0 ? (
        <View
          style={[
            styles.bulkBar,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              bottom: insets.bottom + 72,
            },
          ]}
        >
          <Pressable
            onPress={() => void onBulkComplete()}
            disabled={bulkActionLoading}
            style={[styles.bulkBarBtn, { backgroundColor: '#00C48C' }]}
          >
            <Text style={styles.bulkBarBtnLabel}>{bulkActionLoading ? 'Working…' : 'Complete selected'}</Text>
          </Pressable>
          <Pressable
            onPress={onBulkDelete}
            disabled={bulkActionLoading}
            style={[styles.bulkBarBtn, { backgroundColor: '#FF3D3D', opacity: bulkActionLoading ? 0.6 : 1 }]}
          >
            <Text style={styles.bulkBarBtnLabel}>Delete</Text>
          </Pressable>
          <Pressable
            onPress={() => {
              if (bulkActionLoading) return;
              setMovePickDate(cursorDate);
              setMoveModalOpen(true);
              if (Platform.OS === 'ios') {
                setIosMovePickerVisible(true);
              }
            }}
            disabled={bulkActionLoading}
            style={[styles.bulkBarBtn, { backgroundColor: colors.primary, opacity: bulkActionLoading ? 0.6 : 1 }]}
          >
            <Text style={styles.bulkBarBtnLabel}>Move date</Text>
          </Pressable>
        </View>
      ) : null}

      <Modal transparent visible={moveModalOpen} animationType="fade">
        <Pressable style={styles.modalBackdrop} onPress={() => setMoveModalOpen(false)}>
          <Pressable
            style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={[styles.modalTitle, { color: colors.text }]}>Move to date</Text>
            {Platform.OS === 'android' ? (
              <DateTimePicker
                value={movePickDate}
                mode="date"
                display="default"
                onChange={(_, d) => {
                  if (d) setMovePickDate(d);
                }}
              />
            ) : null}
            {Platform.OS === 'ios' && iosMovePickerVisible ? (
              <DateTimePicker
                value={movePickDate}
                mode="date"
                display="spinner"
                onChange={(_, d) => {
                  if (d) setMovePickDate(d);
                }}
                themeVariant={resolvedScheme === 'dark' ? 'dark' : 'light'}
              />
            ) : null}
            <View style={styles.modalActions}>
              <Pressable
                onPress={() => {
                  setMoveModalOpen(false);
                  setIosMovePickerVisible(false);
                }}
                style={styles.modalActionBtn}
              >
                <Text style={{ color: colors.textMuted }}>Cancel</Text>
              </Pressable>
              <Pressable onPress={() => void confirmBulkMove()} style={styles.modalActionBtn}>
                <Text style={{ color: colors.primary, fontWeight: '700' }}>Move</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Pressable
        onPress={() => openAddTask(dayKey, TIMELINE_START_MIN)}
        style={[
          styles.fab,
          {
            backgroundColor: colors.primary,
            bottom: insets.bottom + 56,
          },
        ]}
      >
        <Plus size={26} color="#FFFFFF" strokeWidth={2.5} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: { flex: 1, alignItems: 'center', paddingHorizontal: 8 },
  headerDate: { fontWeight: '700', textAlign: 'center' },
  todayBtn: {
    marginTop: 6,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
  },
  todayBtnText: { fontWeight: '600' },
  pillRow: { flexDirection: 'row', justifyContent: 'center' },
  dailyModeRow: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  pill: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  aiPlannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  scroll: { flex: 1 },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  hourRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  hourLabel: {
    fontSize: 11,
    textAlign: 'right',
    paddingRight: 6,
    paddingTop: 2,
  },
  hourSlot: {
    flex: 1,
    borderBottomWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    paddingLeft: 8,
  },
  addSlotHint: { fontSize: 11 },
  taskBlock: {
    position: 'absolute',
    borderRadius: 10,
    borderLeftWidth: 4,
    overflow: 'hidden',
  },
  taskBlockInner: { flex: 1, padding: 8, justifyContent: 'center' },
  taskTitle: { fontWeight: '600', fontSize: 13, color: '#1A1A2E' },
  taskDuration: { fontSize: 11, color: '#6B7280', marginTop: 2 },
  nowLine: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 20,
  },
  nowDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FF3D3D',
    marginLeft: -4,
  },
  nowLineBar: {
    flex: 1,
    height: 2,
    backgroundColor: '#FF3D3D',
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    gap: 16,
  },
  emptyIcon: {
    width: 100,
    height: 100,
    borderRadius: 50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { fontWeight: '700', textAlign: 'center' },
  emptyCta: {
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: 999,
  },
  emptyCtaText: { color: '#FFFFFF', fontWeight: '700' },
  copyWeekBtn: {
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    marginBottom: 12,
  },
  weekGrid: { flexDirection: 'row', gap: 6 },
  weekCol: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
    minWidth: 0,
  },
  weekDayName: { fontSize: 10, fontWeight: '600' },
  weekDayNum: { fontSize: 16, fontWeight: '700', marginTop: 2 },
  badge: {
    marginTop: 6,
    minWidth: 22,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    alignItems: 'center',
  },
  badgeText: { fontSize: 11, fontWeight: '700' },
  dotsCol: { marginTop: 8, gap: 4, width: '100%', alignItems: 'center' },
  weekBar: { width: '80%', height: 4, borderRadius: 2 },
  weekHours: { marginTop: 8, fontSize: 10, fontWeight: '600' },
  monthCard: { borderRadius: 16, borderWidth: 1, padding: 8 },
  monthWeekHeader: { flexDirection: 'row', marginBottom: 4 },
  monthWeekLabel: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600' },
  monthRow: { flexDirection: 'row' },
  monthCell: {
    flex: 1,
    aspectRatio: 1,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 4,
    justifyContent: 'space-between',
    minHeight: 40,
  },
  monthCellTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  monthCellDay: { fontSize: 12, fontWeight: '700' },
  examIcon: { fontSize: 10 },
  monthDots: { flexDirection: 'row', gap: 3, flexWrap: 'wrap' },
  monthDot: { width: 5, height: 5, borderRadius: 2.5 },
  fab: {
    position: 'absolute',
    right: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  filterRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  quickStatsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  quickStatPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  quickStatText: { fontSize: 12, fontWeight: '700' },
  filterChipsScroll: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 8 },
  filterChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  selectModeBtn: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  bulkBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    gap: 8,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    zIndex: 50,
  },
  bulkBarBtn: { flex: 1, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  bulkBarBtnLabel: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  modalBackdrop: { flex: 1, backgroundColor: '#00000088', justifyContent: 'center', padding: 24 },
  modalCard: { borderRadius: 16, padding: 16, borderWidth: 1 },
  modalTitle: { fontWeight: '700', fontSize: 18, marginBottom: 12 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 16, marginTop: 16 },
  modalActionBtn: { paddingVertical: 8, paddingHorizontal: 12 },
  filteredEmptyCard: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  filteredEmptyAction: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
});
