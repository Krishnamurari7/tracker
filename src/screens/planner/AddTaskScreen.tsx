import DateTimePicker from '@react-native-community/datetimepicker';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { addDays, format, getISODay, parseISO, startOfWeek } from 'date-fns';
import { ChevronDown } from 'lucide-react-native';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { mergeSyllabusWithPreset } from '@/data/taskSyllabusCatalog';
import { mergeWithLocalSyllabus } from '@/lib/customSyllabus';
import { sendDebugLog } from '@/lib/debugLogger';
import { supabase } from '@/lib/supabase';
import type { PlannerStackParamList } from '@/navigation/types';
import { createAddTaskScreenStyles } from '@/screens/planner/AddTaskScreen.styles';
import { useExamStore } from '@/stores/examStore';
import { useCustomSyllabusStore } from '@/stores/customSyllabusStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useTaskStore } from '@/stores/taskStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { Chapter, Subject } from '@/types/database.types';
import {
  dateFromMinutes,
  decodeRecurrence,
  defaultStartMinutesForDate,
  DURATION_PRESETS,
  emptyWeeklyPreview,
  encodeRecurrence,
  formatMinutesAsTime,
  FREE_TASKS_PER_DAY,
  ISO_DAYS,
  minutesFromMidnight,
  nextDateForIsoDay,
  normalizePriority,
  OTHER_CHAPTER_ID,
  OTHER_SUBJECT_ID,
  type Priority,
  type RecurrenceKind,
  roundToNearest5Minutes,
  type SheetKey,
  TIMELINE_START_MIN,
  TITLE_MAX,
  toDateKey,
  WEEKDAY_LABELS,
  WEEKDAY_SHORT,
  type WeeklyPlanPreviewSlot,
  type WeeklyPlanSlot,
  subjectDotColor,
} from '@/screens/planner/addTaskScreenUtils';

function normalizeSubjectKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function AddTaskScreen() {
  const { colors, spacing, typography } = useAppTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<PlannerStackParamList, 'AddTask'>>();
  const route = useRoute<RouteProp<PlannerStackParamList, 'AddTask'>>();

  const editingTask = route.params?.task;
  const isEdit = Boolean(editingTask?.id);

  const userExams = useExamStore((s) => s.userExams);
  const selectedExamGlobal = useExamStore((s) => s.selectedExam);
  const fetchUserExams = useExamStore((s) => s.fetchUserExams);
  const customSyllabusByExamId = useCustomSyllabusStore((s) => s.byExamId);

  const isPremium = useSubscriptionStore((s) => s.isPremium);

  const addTask = useTaskStore((s) => s.addTask);
  const addTasksBulk = useTaskStore((s) => s.addTasksBulk);
  const updateTask = useTaskStore((s) => s.updateTask);
  const deleteTask = useTaskStore((s) => s.deleteTask);
  const countTasksOnDate = useTaskStore((s) => s.countTasksOnDate);
  const fetchTasksInRange = useTaskStore((s) => s.fetchTasksInRange);
  const fetchTasks = useTaskStore((s) => s.fetchTasks);
  const loadingMutate = useTaskStore((s) => s.loading.mutate);

  const today = useMemo(() => new Date(), []);
  const initialDateKey = route.params?.date ?? (editingTask?.date ? editingTask.date : toDateKey(today));

  const [title, setTitle] = useState(editingTask?.title ?? '');
  const [dateKey, setDateKey] = useState(initialDateKey);
  const [startMinutes, setStartMinutes] = useState(() => {
    if (editingTask?.start_minutes != null) return editingTask.start_minutes;
    if (route.params?.startMinutes != null) return roundToNearest5Minutes(route.params.startMinutes);
    return defaultStartMinutesForDate(initialDateKey);
  });

  const [examId, setExamId] = useState<string | null>(
    editingTask?.exam_id ?? selectedExamGlobal?.id ?? userExams[0]?.exam_id ?? null,
  );

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [loadingSyllabus, setLoadingSyllabus] = useState(false);
  const [syllabusLoadError, setSyllabusLoadError] = useState<string | null>(null);
  const [syllabusReloadToken, setSyllabusReloadToken] = useState(0);

  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [customSubject, setCustomSubject] = useState('');
  const [chapterId, setChapterId] = useState<string | null>(null);
  const [customChapter, setCustomChapter] = useState('');
  const [topic, setTopic] = useState<string | null>(editingTask?.topic ?? null);

  const [priority, setPriority] = useState<Priority>(normalizePriority(editingTask?.priority));

  const initialDur = editingTask?.duration_minutes ?? 60;
  const presetMatch = DURATION_PRESETS.find((p) => p.minutes === initialDur);
  const [durationMode, setDurationMode] = useState<'preset' | 'custom'>(presetMatch ? 'preset' : 'custom');
  const [durationMinutes, setDurationMinutes] = useState(initialDur);
  const [customDurationInput, setCustomDurationInput] = useState(
    presetMatch ? '' : String(initialDur),
  );

  const [notes, setNotes] = useState(editingTask?.notes ?? '');
  const [addForNextWeek, setAddForNextWeek] = useState(false);
  const [weeklyMode] = useState(!isEdit);
  const [selectedIsoDay, setSelectedIsoDay] = useState<number>(() => {
    const d = parseISO(`${initialDateKey}T12:00:00`);
    if (Number.isNaN(d.getTime())) return 1;
    return getISODay(d);
  });
  const [weeklyPlanSlots, setWeeklyPlanSlots] = useState<WeeklyPlanSlot[]>([]);
  const [editingWeeklySlotId, setEditingWeeklySlotId] = useState<string | null>(null);
  const [weeklyPlanVisible, setWeeklyPlanVisible] = useState(false);
  const [loadingWeeklyPlan, setLoadingWeeklyPlan] = useState(false);
  const [savedWeeklyPlanByDay, setSavedWeeklyPlanByDay] = useState<Record<number, WeeklyPlanPreviewSlot[]>>(
    emptyWeeklyPreview,
  );

  const [repeatOn, setRepeatOn] = useState(Boolean(editingTask?.is_recurring));
  const decoded = decodeRecurrence(editingTask?.recurrence_pattern);
  const [recurrenceKind, setRecurrenceKind] = useState<RecurrenceKind>(decoded.kind);
  const [customIsoDays, setCustomIsoDays] = useState<number[]>(decoded.days);

  const [sheet, setSheet] = useState<SheetKey>(null);
  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [timePickerVisible, setTimePickerVisible] = useState(false);
  const [pickerDate, setPickerDate] = useState(() => parseISO(`${initialDateKey}T12:00:00`));

  const [tasksOnDateCount, setTasksOnDateCount] = useState<number | null>(null);

  const showExamPicker = userExams.length > 1;

  useLayoutEffect(() => {
    navigation.setOptions({ title: isEdit ? 'Edit task' : 'Add task' });
  }, [navigation, isEdit]);

  useFocusEffect(
    useCallback(() => {
      // #region agent log
      console.warn('[agent-debug][H1] AddTask focus', { isEdit, dateKey, startMinutes, weeklyMode, hasExamId: Boolean(examId) });
      sendDebugLog({
        runId: 'pre-fix',
        hypothesisId: 'H1',
        location: 'src/screens/planner/AddTaskScreen.tsx:useFocusEffect(fetchUserExams)',
        message: 'AddTask screen focused after refactor',
        data: { isEdit, dateKey, startMinutes, weeklyMode, hasExamId: Boolean(examId) },
      });
      // #endregion
      void fetchUserExams();
    }, [fetchUserExams]),
  );

  useEffect(() => {
    if (!editingTask || subjects.length === 0) return;
    const subjName = editingTask.subject?.trim();
    if (!subjName) {
      setSubjectId(OTHER_SUBJECT_ID);
      setCustomSubject('');
      return;
    }
    const match = subjects.find((s) => s.name.trim().toLowerCase() === subjName.toLowerCase());
    if (match) {
      setSubjectId(match.id);
      setCustomSubject('');
    } else {
      setSubjectId(OTHER_SUBJECT_ID);
      setCustomSubject(subjName);
    }
  }, [editingTask, subjects]);

  useEffect(() => {
    if (!editingTask?.chapter || chapters.length === 0) return;
    const chapterName = editingTask.chapter.trim();
    if (!chapterName) return;
    const ch = chapters.find((c) => c.name.trim().toLowerCase() === chapterName.toLowerCase());
    if (ch) {
      setChapterId(ch.id);
      setCustomChapter('');
    } else {
      setChapterId(OTHER_CHAPTER_ID);
      setCustomChapter(chapterName);
    }
  }, [editingTask?.chapter, chapters]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!examId) {
        setSubjects([]);
        setChapters([]);
        setSyllabusLoadError(null);
        return;
      }
      setLoadingSyllabus(true);
      setSyllabusLoadError(null);
      try {
        const { data: subjRows, error: sErr } = await supabase
          .from('subjects')
          .select('*')
          .eq('exam_id', examId)
          .order('sort_order', { ascending: true });
        if (sErr || cancelled) {
          if (!cancelled) {
            setSubjects([]);
            setChapters([]);
            setSyllabusLoadError('Could not load syllabus right now. Please retry.');
          }
          return;
        }
        const dbSubjects = subjRows ?? [];
        const subjIds = dbSubjects.map((s) => s.id);
        let dbChapters: Chapter[] = [];
        if (!subjIds.length) {
          dbChapters = [];
        } else {
          const { data: chRows, error: cErr } = await supabase
            .from('chapters')
            .select('*')
            .in('subject_id', subjIds)
            .order('sort_order', { ascending: true });
          if (cErr || cancelled) {
            if (!cancelled) {
              dbChapters = [];
              setSyllabusLoadError('Subjects loaded, but chapter list could not load. You can still save with custom chapter.');
            }
          } else {
            dbChapters = chRows ?? [];
          }
        }

        if (!cancelled) {
          const merged = mergeSyllabusWithPreset(examId, dbSubjects, dbChapters);
          const mergedWithLocal = mergeWithLocalSyllabus(
            examId,
            merged.subjects,
            merged.chapters,
            customSyllabusByExamId[examId] ?? [],
          );
          setSubjects(mergedWithLocal.subjects);
          setChapters(mergedWithLocal.chapters);
        }
      } catch (_error) {
        if (!cancelled) {
          setSubjects([]);
          setChapters([]);
          setSyllabusLoadError('Could not load syllabus right now. Please check connection and retry.');
        }
      } finally {
        if (!cancelled) setLoadingSyllabus(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [customSyllabusByExamId, examId, syllabusReloadToken]);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void (async () => {
        const c = await countTasksOnDate(dateKey);
        if (active) setTasksOnDateCount(c);
      })();
      return () => {
        active = false;
      };
    }, [countTasksOnDate, dateKey]),
  );

  useEffect(() => {
    if (examId) return;
    if (userExams.length === 1 && userExams[0].exam_id) {
      setExamId(userExams[0].exam_id);
    }
  }, [examId, userExams]);

  const selectedSubject = useMemo(
    () => (subjectId && subjectId !== OTHER_SUBJECT_ID ? subjects.find((s) => s.id === subjectId) ?? null : null),
    [subjectId, subjects],
  );

  const chaptersForSubject = useMemo(() => {
    if (!selectedSubject) return [];
    return chapters.filter((c) => c.subject_id === selectedSubject.id);
  }, [chapters, selectedSubject]);

  const selectedChapter = useMemo(
    () =>
      chapterId && chapterId !== OTHER_CHAPTER_ID ? chapters.find((c) => c.id === chapterId) ?? null : null,
    [chapterId, chapters],
  );

  const topicsForChapter = useMemo(() => {
    const raw = selectedChapter?.topics;
    if (!raw?.length) return [];
    return [...raw];
  }, [selectedChapter?.topics]);

  const resolvedSubjectName = useMemo(() => {
    if (subjectId === OTHER_SUBJECT_ID) return customSubject.trim();
    return selectedSubject?.name.trim() ?? '';
  }, [subjectId, customSubject, selectedSubject?.name]);

  const resolvedChapterName = useMemo(() => {
    if (chapterId === OTHER_CHAPTER_ID) return customChapter.trim();
    return selectedChapter?.name.trim() ?? '';
  }, [chapterId, customChapter, selectedChapter?.name]);

  const displayTaskCount = useMemo(() => {
    if (isPremium || tasksOnDateCount == null) return null;
    return tasksOnDateCount;
  }, [isPremium, tasksOnDateCount]);

  const setDateQuick = (which: 'today' | 'tomorrow') => {
    const base = which === 'today' ? new Date() : addDays(new Date(), 1);
    const key = toDateKey(base);
    // #region agent log
    console.warn('[agent-debug][H2] setDateQuick', { which, nextDateKey: key, editingDate: editingTask?.date ?? null, isEdit });
    sendDebugLog({
      runId: 'pre-fix',
      hypothesisId: 'H2',
      location: 'src/screens/planner/AddTaskScreen.tsx:setDateQuick',
      message: 'Date quick-select triggered',
      data: { which, nextDateKey: key, editingDate: editingTask?.date ?? null, isEdit },
    });
    // #endregion
    setDateKey(key);
    setPickerDate(base);
    if (key !== editingTask?.date || !isEdit) {
      setStartMinutes(defaultStartMinutesForDate(key));
    }
  };

  const onPickDateChange = (_: unknown, d?: Date) => {
    if (Platform.OS === 'android') setDatePickerVisible(false);
    if (!d) return;
    setPickerDate(d);
    const key = toDateKey(d);
    setDateKey(key);
    if (key !== editingTask?.date || !isEdit) {
      setStartMinutes(defaultStartMinutesForDate(key));
    }
  };

  const timeBase = useMemo(() => parseISO(`${dateKey}T12:00:00`), [dateKey]);

  const onTimeChange = (_: unknown, d?: Date) => {
    if (Platform.OS === 'android') setTimePickerVisible(false);
    if (!d) return;
    const m = minutesFromMidnight(d);
    setStartMinutes(roundToNearest5Minutes(Math.max(m, TIMELINE_START_MIN)));
  };

  const endTimeLabel = useMemo(() => {
    const end = Math.min(startMinutes + Math.max(durationMinutes, 5), 24 * 60 - 1);
    return format(dateFromMinutes(end, timeBase), 'h:mm a');
  }, [durationMinutes, startMinutes, timeBase]);

  const selectDurationPreset = (minutes: number | null) => {
    if (minutes == null) {
      setDurationMode('custom');
      setCustomDurationInput(String(durationMinutes));
      return;
    }
    setDurationMode('preset');
    setDurationMinutes(minutes);
    setCustomDurationInput('');
  };

  const toggleIsoDay = (day: number) => {
    setCustomIsoDays((prev) => (prev.includes(day) ? prev.filter((x) => x !== day) : [...prev, day].sort((a, b) => a - b)));
  };

  const refreshPlannerRange = async (key: string) => {
    const d = parseISO(`${key}T12:00:00`);
    const monday = startOfWeek(d, { weekStartsOn: 1 });
    const sunday = addDays(monday, 6);
    await fetchTasksInRange(format(monday, 'yyyy-MM-dd'), format(sunday, 'yyyy-MM-dd'));
    await fetchTasks(new Date());
  };

  const assertDailyLimit = async (): Promise<boolean> => {
    if (isPremium) return true;
    const total = await countTasksOnDate(dateKey);
    let effective = total;
    if (isEdit && editingTask && editingTask.date === dateKey) {
      effective -= 1;
    }
    if (effective >= FREE_TASKS_PER_DAY) {
      Toast.show({
        type: 'error',
        text1: 'Daily task limit',
        text2: `Free plan allows ${FREE_TASKS_PER_DAY} tasks per day. Upgrade for unlimited tasks.`,
      });
      return false;
    }
    return true;
  };

  const assertDailyLimitForDate = async (targetDateKey: string): Promise<boolean> => {
    if (isPremium) return true;
    const total = await countTasksOnDate(targetDateKey);
    if (total >= FREE_TASKS_PER_DAY) {
      Toast.show({
        type: 'error',
        text1: 'Daily task limit',
        text2: `Free plan allows ${FREE_TASKS_PER_DAY} tasks per day. ${targetDateKey} already reached limit.`,
      });
      return false;
    }
    return true;
  };

  const onSave = async () => {
    // #region agent log
    console.warn('[agent-debug][H3] onSave start', {
      isEdit,
      weeklyMode,
      dateKey,
      titleLength: title.trim().length,
      hasSubject: Boolean(resolvedSubjectName),
      durationMode,
      durationMinutes,
      repeatOn,
      recurrenceKind,
      weeklySlots: weeklyPlanSlots.length,
    });
    sendDebugLog({
      runId: 'pre-fix',
      hypothesisId: 'H3',
      location: 'src/screens/planner/AddTaskScreen.tsx:onSave(start)',
      message: 'Save action started',
      data: {
        isEdit,
        weeklyMode,
        dateKey,
        titleLength: title.trim().length,
        hasSubject: Boolean(resolvedSubjectName),
        durationMode,
        durationMinutes,
        repeatOn,
        recurrenceKind,
        weeklySlots: weeklyPlanSlots.length,
      },
    });
    // #endregion
    const t = title.trim();
    if (!weeklyMode && !t) {
      Toast.show({ type: 'error', text1: 'Title required' });
      return;
    }
    if (!weeklyMode && t.length > TITLE_MAX) {
      Toast.show({ type: 'error', text1: `Title max ${TITLE_MAX} characters` });
      return;
    }
    if (!examId) {
      Toast.show({
        type: 'error',
        text1: 'Exam required',
        text2: 'Select an exam before saving this task.',
      });
      return;
    }
    if (!resolvedSubjectName) {
      Toast.show({ type: 'error', text1: 'Subject required' });
      return;
    }

    let dur = durationMinutes;
    if (durationMode === 'custom') {
      const parsed = parseInt(customDurationInput.trim(), 10);
      if (Number.isNaN(parsed) || parsed < 5 || parsed > 24 * 60) {
        Toast.show({ type: 'error', text1: 'Enter duration in minutes (5–1440)' });
        return;
      }
      dur = parsed;
    }

    const chapterName = resolvedChapterName || null;
    const recurrencePattern = repeatOn
      ? isPremium
        ? encodeRecurrence(recurrenceKind, customIsoDays)
        : 'weekly'
      : null;

    if (!weeklyMode && !(await assertDailyLimit())) return;

    const payload = {
      title: t,
      subject: resolvedSubjectName,
      chapter: chapterName,
      topic: topic ?? null,
      date: dateKey,
      start_minutes: startMinutes,
      duration_minutes: dur,
      priority,
      exam_id: examId,
      notes: notes.trim() || null,
      is_recurring: repeatOn,
      recurrence_pattern: recurrencePattern,
    };

    if (!isEdit && weeklyMode) {
      if (!weeklyPlanSlots.length) {
        Toast.show({ type: 'error', text1: 'Add at least one day slot first' });
        return;
      }
      for (const slot of weeklyPlanSlots) {
        const nextDate = nextDateForIsoDay(slot.isoDay);
        const ok = await assertDailyLimitForDate(nextDate);
        if (!ok) return;
      }
      const bulkRows = weeklyPlanSlots.map((slot) => ({
        title: slot.title,
        subject: slot.subject,
        chapter: slot.chapter,
        topic: slot.topic,
        date: nextDateForIsoDay(slot.isoDay),
        start_minutes: slot.startMinutes,
        duration_minutes: slot.durationMinutes,
        priority: slot.priority,
        exam_id: slot.examId,
        notes: slot.notes,
        completed: false,
        is_recurring: true,
        recurrence_pattern: 'weekly',
      }));
      const bulkResult = await addTasksBulk(bulkRows);
      if (!bulkResult.success) {
        Toast.show({ type: 'error', text1: bulkResult.error });
        return;
      }
      await refreshPlannerRange(dateKey);
      Toast.show({ type: 'success', text1: 'Weekly plan saved', text2: 'Plan repeats every week until changed.' });
      navigation.goBack();
      return;
    }

    if (isEdit && editingTask) {
      const r = await updateTask(editingTask.id, payload);
      if (!r.success) {
        Toast.show({ type: 'error', text1: r.error });
        return;
      }
    } else {
      if (addForNextWeek) {
        const base = parseISO(`${dateKey}T12:00:00`);
        const targetDates = Array.from({ length: 7 }, (_, i) => toDateKey(addDays(base, i)));
        for (const dk of targetDates) {
          const ok = await assertDailyLimitForDate(dk);
          if (!ok) return;
        }
        const bulkRows = targetDates.map((dk) => ({
          ...payload,
          date: dk,
          completed: false,
          is_recurring: true,
          recurrence_pattern: 'weekly',
        }));
        const bulkResult = await addTasksBulk(bulkRows);
        if (!bulkResult.success) {
          Toast.show({ type: 'error', text1: bulkResult.error });
          return;
        }
      } else {
      const uid = (await supabase.auth.getUser()).data.user?.id;
      if (!uid) {
        Toast.show({ type: 'error', text1: 'Not signed in' });
        return;
      }
      const { data: sortRows } = await supabase
        .from('tasks')
        .select('sort_order')
        .eq('user_id', uid)
        .eq('date', dateKey)
        .order('sort_order', { ascending: false })
        .limit(1);
      const nextSort = (sortRows?.[0]?.sort_order ?? -1) + 1;

      const r = await addTask({ ...payload, sort_order: nextSort, completed: false });
      if (!r.success) {
        Toast.show({ type: 'error', text1: r.error });
        return;
      }
      }
    }

    await refreshPlannerRange(dateKey);
    Toast.show({
      type: 'success',
      text1: isEdit ? 'Task updated' : weeklyMode ? 'Weekly plan saved' : addForNextWeek ? 'Tasks saved for next 7 days' : 'Task saved',
    });
    navigation.goBack();
  };

  const onDelete = () => {
    if (!editingTask) return;
    Alert.alert('Delete task', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const r = await deleteTask(editingTask.id);
          if (!r.success) {
            Toast.show({ type: 'error', text1: r.error });
            return;
          }
          await refreshPlannerRange(editingTask.date);
          Toast.show({ type: 'success', text1: 'Task deleted' });
          navigation.goBack();
        },
      },
    ]);
  };

  const subjectLabel =
    subjectId === OTHER_SUBJECT_ID
      ? customSubject.trim() || 'Other (custom)'
      : selectedSubject?.name ?? 'Select subject';
  const selectedWeekdayLabel = WEEKDAY_LABELS[selectedIsoDay] ?? 'Mon';
  const selectedExamName = userExams.find((u) => u.exam_id === examId)?.exam?.name ?? 'Current exam';
  const syllabusSubjects = useMemo(() => {
    const uniqueByName = new Map<string, Subject>();
    subjects.forEach((subject) => {
      const key = normalizeSubjectKey(subject.name);
      if (!key || uniqueByName.has(key)) return;
      uniqueByName.set(key, subject);
    });
    return [...uniqueByName.values()];
  }, [subjects]);
  const coveredWeeklySubjectKeys = useMemo(() => {
    const keys = new Set<string>();
    weeklyPlanSlots.forEach((slot) => {
      const key = normalizeSubjectKey(slot.subject);
      if (key) keys.add(key);
    });
    return keys;
  }, [weeklyPlanSlots]);
  const coveredSyllabusSubjects = useMemo(
    () => syllabusSubjects.filter((subject) => coveredWeeklySubjectKeys.has(normalizeSubjectKey(subject.name))),
    [coveredWeeklySubjectKeys, syllabusSubjects],
  );
  const uncoveredSyllabusSubjects = useMemo(
    () => syllabusSubjects.filter((subject) => !coveredWeeklySubjectKeys.has(normalizeSubjectKey(subject.name))),
    [coveredWeeklySubjectKeys, syllabusSubjects],
  );
  const weeklyCoveragePercent =
    syllabusSubjects.length === 0 ? 0 : Math.round((coveredSyllabusSubjects.length / syllabusSubjects.length) * 100);
  const selectedDaySlots = useMemo(
    () =>
      weeklyPlanSlots
        .filter((slot) => slot.isoDay === selectedIsoDay)
        .sort((a, b) => a.startMinutes - b.startMinutes),
    [selectedIsoDay, weeklyPlanSlots],
  );
  const weeklySlotsByDay = useMemo(() => {
    const grouped: Record<number, WeeklyPlanSlot[]> = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 7: [] };
    weeklyPlanSlots.forEach((slot) => {
      grouped[slot.isoDay] = [...grouped[slot.isoDay], slot].sort((a, b) => a.startMinutes - b.startMinutes);
    });
    return grouped;
  }, [weeklyPlanSlots]);
  const subjectColorByName = useMemo(() => {
    const map = new Map<string, string>();
    subjects.forEach((subject) => {
      const key = normalizeSubjectKey(subject.name);
      if (!key) return;
      map.set(key, subjectDotColor(subject));
    });
    return map;
  }, [subjects]);

  const onEditWeeklySlot = useCallback(
    (slot: WeeklyPlanSlot) => {
      setEditingWeeklySlotId(slot.id);
      setSelectedIsoDay(slot.isoDay);
      setDateKey(nextDateForIsoDay(slot.isoDay));
      setTitle(slot.title);
      setExamId(slot.examId);
      setTopic(slot.topic ?? null);
      setStartMinutes(slot.startMinutes);
      setPriority(slot.priority);
      setNotes(slot.notes ?? '');

      const subjectName = slot.subject.trim();
      const subjectMatch = subjects.find((s) => s.name.trim().toLowerCase() === subjectName.toLowerCase());
      if (subjectMatch) {
        setSubjectId(subjectMatch.id);
        setCustomSubject('');
      } else {
        setSubjectId(OTHER_SUBJECT_ID);
        setCustomSubject(subjectName);
      }

      const chapterName = slot.chapter?.trim() ?? '';
      if (!chapterName) {
        setChapterId(null);
        setCustomChapter('');
      } else {
        const chapterCandidates = subjectMatch
          ? chapters.filter((c) => c.subject_id === subjectMatch.id)
          : chapters;
        const chapterMatch = chapterCandidates.find(
          (c) => c.name.trim().toLowerCase() === chapterName.toLowerCase(),
        );
        if (chapterMatch) {
          setChapterId(chapterMatch.id);
          setCustomChapter('');
        } else {
          setChapterId(OTHER_CHAPTER_ID);
          setCustomChapter(chapterName);
        }
      }

      const presetMatch = DURATION_PRESETS.find((p) => p.minutes === slot.durationMinutes);
      if (presetMatch) {
        setDurationMode('preset');
        setDurationMinutes(slot.durationMinutes);
        setCustomDurationInput('');
      } else {
        setDurationMode('custom');
        setDurationMinutes(slot.durationMinutes);
        setCustomDurationInput(String(slot.durationMinutes));
      }

      Toast.show({ type: 'info', text1: `Editing ${WEEKDAY_LABELS[slot.isoDay]} slot` });
    },
    [chapters, subjects],
  );

  const removeWeeklySlot = useCallback((slotId: string) => {
    setWeeklyPlanSlots((prev) => prev.filter((x) => x.id !== slotId));
    setEditingWeeklySlotId((prev) => (prev === slotId ? null : prev));
  }, []);

  const addCurrentToWeeklyPlan = useCallback(() => {
    const subjectName = resolvedSubjectName.trim();
    if (!examId) {
      Toast.show({ type: 'error', text1: 'Exam required' });
      return;
    }
    if (!subjectName) {
      Toast.show({ type: 'error', text1: 'Subject required' });
      return;
    }
    let dur = durationMinutes;
    if (durationMode === 'custom') {
      const parsed = parseInt(customDurationInput.trim(), 10);
      if (Number.isNaN(parsed) || parsed < 5 || parsed > 24 * 60) {
        Toast.show({ type: 'error', text1: 'Enter duration in minutes (5–1440)' });
        return;
      }
      dur = parsed;
    }
    const generatedTitle = title.trim() || [subjectName, topic?.trim()].filter(Boolean).join(' - ') || 'Study Task';
    const slot: WeeklyPlanSlot = {
      id: editingWeeklySlotId ?? `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      isoDay: selectedIsoDay,
      title: generatedTitle,
      examId,
      subject: subjectName,
      chapter: resolvedChapterName.trim() || null,
      topic: topic?.trim() || null,
      startMinutes,
      durationMinutes: dur,
      priority,
      notes: notes.trim() || null,
    };
    setWeeklyPlanSlots((prev) => {
      if (!editingWeeklySlotId) return [...prev, slot];
      return prev.map((existing) => (existing.id === editingWeeklySlotId ? slot : existing));
    });
    setTopic(null);
    setCustomChapter('');
    setChapterId(null);
    setEditingWeeklySlotId(null);
    Toast.show({ type: 'success', text1: editingWeeklySlotId ? `${selectedWeekdayLabel} slot updated` : `${selectedWeekdayLabel} slot added` });
  }, [
    customDurationInput,
    durationMinutes,
    durationMode,
    editingWeeklySlotId,
    examId,
    notes,
    priority,
    resolvedChapterName,
    resolvedSubjectName,
    selectedIsoDay,
    selectedWeekdayLabel,
    startMinutes,
    title,
    topic,
  ]);

  const openSavedWeeklyPlan = useCallback(async () => {
    setWeeklyPlanVisible(true);
    setLoadingWeeklyPlan(true);
    setSavedWeeklyPlanByDay(emptyWeeklyPreview());

    try {
      const uid = (await supabase.auth.getUser()).data.user?.id;
      if (!uid) {
        Toast.show({ type: 'error', text1: 'Not signed in' });
        return;
      }
      const monday = startOfWeek(new Date(), { weekStartsOn: 1 });
      const sunday = addDays(monday, 6);
      const from = toDateKey(monday);
      const to = toDateKey(sunday);

      const { data, error } = await supabase
        .from('tasks')
        .select('id, date, title, exam_id, subject, topic, start_minutes, duration_minutes')
        .eq('user_id', uid)
        .eq('is_recurring', true)
        .gte('date', from)
        .lte('date', to)
        .order('date', { ascending: true })
        .order('start_minutes', { ascending: true });

      if (error) {
        Toast.show({ type: 'error', text1: error.message || 'Could not load weekly plan' });
        return;
      }

      const grouped = emptyWeeklyPreview();
      (data ?? []).forEach((row) => {
        const isoDay = getISODay(parseISO(`${row.date}T12:00:00`));
        grouped[isoDay] = [
          ...grouped[isoDay],
          {
            id: row.id,
            date: row.date,
            title: row.title ?? 'Study Task',
            examId: row.exam_id,
            subject: row.subject ?? 'Subject',
            topic: row.topic ?? null,
            startMinutes: row.start_minutes ?? TIMELINE_START_MIN,
            durationMinutes: row.duration_minutes ?? 60,
          },
        ];
      });
      setSavedWeeklyPlanByDay(grouped);
    } finally {
      setLoadingWeeklyPlan(false);
    }
  }, []);

  const styles = useMemo(
    () => createAddTaskScreenStyles(colors, spacing, typography, insets.bottom),
    [colors, spacing, typography, insets.bottom],
  );

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        {!isPremium && displayTaskCount != null ? (
          <View style={[styles.countPill, styles.fieldGap]}>
            <Text style={styles.countText}>
              {displayTaskCount}/{FREE_TASKS_PER_DAY} tasks
            </Text>
          </View>
        ) : null}
        {!isEdit ? (
          <Pressable style={styles.weeklyPlanButton} onPress={() => void openSavedWeeklyPlan()}>
            <Text style={styles.weeklyPlanButtonTitle}>View Saved Weekly Plan</Text>
            <Text style={styles.muted}>Tap to see full Monday to Sunday plan.</Text>
          </Pressable>
        ) : null}

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Task basics</Text>

          {weeklyMode ? (
            <>
              <Text style={styles.label}>Day *</Text>
              <View style={[styles.row, styles.fieldGap]}>
                {([1, 2, 3, 4, 5, 6, 7] as const).map((day) => (
                  <Pressable
                    key={day}
                    onPress={() => {
                      setSelectedIsoDay(day);
                      setDateKey(nextDateForIsoDay(day));
                    }}
                    style={[styles.chip, selectedIsoDay === day && styles.chipOn]}
                  >
                    <Text style={styles.chipLabel}>{WEEKDAY_LABELS[day]}</Text>
                  </Pressable>
                ))}
              </View>
            </>
          ) : null}

          <Text style={styles.label}>Task title *</Text>
          <View style={styles.fieldGap}>
            <TextInput
              style={styles.input}
              placeholder="e.g., Practice Newton's Laws problems"
              placeholderTextColor={colors.textMuted}
              value={title}
              onChangeText={(x) => setTitle(x.slice(0, TITLE_MAX))}
              maxLength={TITLE_MAX}
            />
            <Text style={[styles.muted, { marginTop: 4 }]}>{title.length}/{TITLE_MAX}</Text>
          </View>

          {showExamPicker ? (
            <>
              <Text style={styles.label}>Exam</Text>
              <Pressable style={[styles.select, styles.fieldGap]} onPress={() => setSheet('exam')}>
                <Text style={styles.selectText} numberOfLines={1}>
                  {userExams.find((u) => u.exam_id === examId)?.exam?.name ?? 'Select exam'}
                </Text>
                <ChevronDown size={18} color={colors.textMuted} />
              </Pressable>
            </>
          ) : null}

          <Text style={styles.label}>Subject *</Text>
          <Pressable style={[styles.select, styles.fieldGap]} onPress={() => setSheet('subject')}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 }}>
              {selectedSubject ? (
                <View style={[styles.dot, { backgroundColor: subjectDotColor(selectedSubject) }]} />
              ) : subjectId === OTHER_SUBJECT_ID && customSubject ? (
                <View style={[styles.dot, { backgroundColor: colors.primary }]} />
              ) : null}
              <Text style={styles.selectText} numberOfLines={1}>
                {subjectLabel}
              </Text>
            </View>
            <ChevronDown size={18} color={colors.textMuted} />
          </Pressable>
          {weeklyMode && syllabusSubjects.length ? (
            <>
              <Text style={[styles.helper, { marginBottom: spacing.xs }]}>Quick pick subject</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.sm }}>
                <View style={{ flexDirection: 'row', gap: spacing.sm, paddingVertical: 2 }}>
                  {syllabusSubjects.map((subject) => {
                    const isSelected = subjectId === subject.id;
                    return (
                      <Pressable
                        key={subject.id}
                        onPress={() => {
                          setSubjectId(subject.id);
                          setChapterId(null);
                          setCustomChapter('');
                          setTopic(null);
                        }}
                        style={[styles.chip, isSelected && styles.chipOn]}
                      >
                        <View style={styles.subjectQuickChipInner}>
                          <View style={[styles.dot, { backgroundColor: subjectDotColor(subject) }]} />
                          <Text style={styles.chipLabel}>{subject.name}</Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </ScrollView>
            </>
          ) : null}

          {!loadingSyllabus && subjects.length === 0 ? (
            <Text style={[styles.helper, { marginBottom: spacing.sm }]}>
              No syllabus subjects found for this exam. You can still use "Other" subject.
            </Text>
          ) : null}
          {syllabusLoadError ? (
            <View style={{ marginBottom: spacing.sm }}>
              <Text style={[styles.helper, { color: colors.danger }]}>{syllabusLoadError}</Text>
              <Pressable hitSlop={8} onPress={() => setSyllabusReloadToken((prev) => prev + 1)}>
                <Text style={[styles.helper, { color: colors.primary, fontWeight: '700' }]}>Retry loading syllabus</Text>
              </Pressable>
            </View>
          ) : null}

          {subjectId === OTHER_SUBJECT_ID ? (
            <>
              <Text style={styles.label}>Custom subject name</Text>
              <TextInput
                style={[styles.input, styles.fieldGap]}
                placeholder="Subject name"
                placeholderTextColor={colors.textMuted}
                value={customSubject}
                onChangeText={setCustomSubject}
              />
            </>
          ) : null}

          <Text style={styles.label}>Chapter (optional)</Text>
          <Pressable
            style={[styles.select, styles.fieldGap, (!selectedSubject || subjectId === OTHER_SUBJECT_ID) && { opacity: 0.6 }]}
            onPress={() => {
              if (!selectedSubject || subjectId === OTHER_SUBJECT_ID) {
                Toast.show({ type: 'info', text1: 'Pick a syllabus subject first' });
                return;
              }
              setSheet('chapter');
            }}
          >
            <Text style={styles.selectText} numberOfLines={1}>
              {chapterId === OTHER_CHAPTER_ID ? customChapter.trim() || 'Other (custom)' : selectedChapter?.name ?? 'Select chapter'}
            </Text>
            <ChevronDown size={18} color={colors.textMuted} />
          </Pressable>

          {chapterId === OTHER_CHAPTER_ID ? (
            <>
              <Text style={styles.label}>Custom chapter</Text>
              <TextInput
                style={[styles.input, styles.fieldGap]}
                placeholder="Chapter name"
                placeholderTextColor={colors.textMuted}
                value={customChapter}
                onChangeText={setCustomChapter}
              />
            </>
          ) : null}

          <Pressable
            style={[styles.select, styles.fieldGap, (!selectedChapter || chapterId === OTHER_CHAPTER_ID) && { opacity: 0.6 }]}
            onPress={() => {
              if (!selectedChapter || chapterId === OTHER_CHAPTER_ID) {
                Toast.show({ type: 'info', text1: 'Select a chapter first' });
                return;
              }
              if (!topicsForChapter.length) {
                Toast.show({ type: 'info', text1: 'No topics for this chapter' });
                return;
              }
              setSheet('topic');
            }}
          >
            <Text style={styles.selectText} numberOfLines={1}>
              {topic ?? 'Select topic'}
            </Text>
            <ChevronDown size={18} color={colors.textMuted} />
          </Pressable>

          {loadingSyllabus ? <ActivityIndicator color={colors.primary} style={{ marginBottom: spacing.xs }} /> : null}
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>Schedule</Text>
          {weeklyMode ? (
            <Text style={[styles.muted, { marginBottom: spacing.md }]}>
              Selected day: {selectedWeekdayLabel} (next: {format(parseISO(`${dateKey}T12:00:00`), 'EEE, d MMM yyyy')})
            </Text>
          ) : (
            <>
              <Text style={styles.label}>Date</Text>
              <View style={[styles.row, styles.fieldGap]}>
                {(['today', 'tomorrow'] as const).map((k) => (
                  <Pressable
                    key={k}
                    onPress={() => setDateQuick(k)}
                    style={[styles.chip, dateKey === toDateKey(k === 'today' ? new Date() : addDays(new Date(), 1)) && styles.chipOn]}
                  >
                    <Text style={styles.chipLabel}>{k === 'today' ? 'Today' : 'Tomorrow'}</Text>
                  </Pressable>
                ))}
                <Pressable
                  style={styles.chip}
                  onPress={() => {
                    setPickerDate(parseISO(`${dateKey}T12:00:00`));
                    setDatePickerVisible(true);
                  }}
                >
                  <Text style={styles.chipLabel}>Pick date</Text>
                </Pressable>
              </View>
              <Text style={[styles.muted, { marginBottom: spacing.md }]}>
                {format(parseISO(`${dateKey}T12:00:00`), 'EEE, d MMM yyyy')}
              </Text>
            </>
          )}

          <Text style={styles.label}>Start time (5-min steps)</Text>
          <Pressable
            style={[styles.select, styles.fieldGap]}
            onPress={() => {
              setTimePickerVisible(true);
            }}
          >
            <Text style={styles.selectText}>{format(dateFromMinutes(startMinutes, timeBase), 'h:mm a')}</Text>
            <ChevronDown size={18} color={colors.textMuted} />
          </Pressable>

          <Text style={styles.label}>Duration</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.sm }}>
            <View style={{ flexDirection: 'row', gap: spacing.sm, paddingVertical: 4 }}>
              {DURATION_PRESETS.map((p) => {
                const on =
                  p.minutes == null
                    ? durationMode === 'custom'
                    : durationMode === 'preset' && durationMinutes === p.minutes;
                return (
                  <Pressable
                    key={p.label}
                    onPress={() => selectDurationPreset(p.minutes)}
                    style={[styles.chip, on && styles.chipOn]}
                  >
                    <Text style={styles.chipLabel}>{p.label}</Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
          {durationMode === 'custom' ? (
            <TextInput
              style={[styles.input, styles.fieldGap]}
              keyboardType="number-pad"
              placeholder="Minutes"
              placeholderTextColor={colors.textMuted}
              value={customDurationInput}
              onChangeText={setCustomDurationInput}
            />
          ) : null}
          <Text style={[styles.helper, { marginBottom: spacing.sm }]}>This task will end around {endTimeLabel}.</Text>

          {!isEdit && !weeklyMode ? (
            <>
              <Text style={styles.label}>Quick repeat</Text>
              <View style={[styles.row, styles.fieldGap]}>
                <Pressable
                  onPress={() => setAddForNextWeek((v) => !v)}
                  style={[styles.chip, addForNextWeek && styles.chipOn]}
                >
                  <Text style={styles.chipLabel}>
                    {addForNextWeek ? '✓ Seed next 7 days + keep weekly repeat' : 'Seed next 7 days + keep weekly repeat'}
                  </Text>
                </Pressable>
              </View>
            </>
          ) : null}

          {!isEdit && weeklyMode ? (
            <>
              {editingWeeklySlotId ? (
                <View style={styles.editingNotice}>
                  <Text style={styles.muted}>Editing existing slot. Update values and save slot.</Text>
                  <Pressable onPress={() => setEditingWeeklySlotId(null)}>
                    <Text style={styles.editingCancelText}>Cancel edit</Text>
                  </Pressable>
                </View>
              ) : null}
              <Pressable style={styles.primaryBtn} onPress={() => addCurrentToWeeklyPlan()} disabled={loadingMutate}>
                <Text style={styles.primaryLabel}>
                  {editingWeeklySlotId ? `Update Slot In ${selectedWeekdayLabel}` : `Add Slot To ${selectedWeekdayLabel}`}
                </Text>
              </Pressable>
              <Text style={[styles.helper, { marginTop: spacing.sm }]}>
                Add multiple slots for same day with different exam, subject, and timing.
              </Text>
            </>
          ) : null}

          <Text style={styles.label}>Priority</Text>
          <View style={[styles.row, styles.fieldGap]}>
            {(
              [
                { key: 'high' as const, label: '🔴 High' },
                { key: 'medium' as const, label: '🟡 Medium' },
                { key: 'low' as const, label: '🟢 Low' },
              ] as const
            ).map(({ key, label }) => (
              <Pressable key={key} onPress={() => setPriority(key)} style={[styles.chip, priority === key && styles.chipOn]}>
                <Text style={styles.chipLabel}>{label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>More options</Text>
          <Text style={styles.label}>Notes (optional)</Text>
          <TextInput
            style={[styles.input, styles.multiline, styles.fieldGap]}
            placeholder="Any additional notes..."
            placeholderTextColor={colors.textMuted}
            value={notes}
            onChangeText={setNotes}
            multiline
          />

          <Text style={styles.label}>Recurring</Text>
          <Pressable
            style={[styles.select, styles.fieldGap]}
            onPress={() => {
              setRepeatOn((v) => !v);
            }}
          >
            <Text style={styles.selectText}>Repeat this task</Text>
            <Text style={{ color: colors.textMuted, fontWeight: '600' }}>{repeatOn ? 'On' : 'Off'}</Text>
          </Pressable>
          {!isPremium ? <Text style={styles.muted}>Free plan: repeats weekly on the same weekday.</Text> : null}
          {isPremium && repeatOn ? (
            <View style={[styles.row, { marginTop: spacing.sm }]}>
              {(
                [
                  { k: 'daily' as const, label: 'Daily' },
                  { k: 'weekdays' as const, label: 'Weekdays' },
                  { k: 'weekly' as const, label: 'Weekly' },
                  { k: 'custom' as const, label: 'Custom days' },
                ] as const
              ).map(({ k, label }) => (
                <Pressable key={k} onPress={() => setRecurrenceKind(k)} style={[styles.chip, recurrenceKind === k && styles.chipOn]}>
                  <Text style={styles.chipLabel}>{label}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {isPremium && repeatOn && recurrenceKind === 'custom' ? (
            <View style={[styles.row, { marginTop: spacing.sm }]}>
              {ISO_DAYS.map((day, i) => (
                <Pressable
                  key={day}
                  onPress={() => toggleIsoDay(day)}
                  style={[styles.chip, customIsoDays.includes(day) && styles.chipOn]}
                >
                  <Text style={styles.chipLabel}>{WEEKDAY_SHORT[i]}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        {weeklyMode ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Weekly Subject Coverage</Text>
            {syllabusSubjects.length ? (
              <>
                <Text style={[styles.muted, { marginBottom: spacing.xs }]}>
                  {coveredSyllabusSubjects.length}/{syllabusSubjects.length} syllabus subjects covered for {selectedExamName}
                </Text>
                <View style={[styles.coverageTrack, styles.fieldGap]}>
                  <View style={[styles.coverageFill, { width: `${weeklyCoveragePercent}%` }]} />
                </View>
              </>
            ) : (
              <Text style={[styles.helper, styles.fieldGap]}>
                Syllabus subjects not available yet. You can still add slots with custom subject.
              </Text>
            )}

            <Text style={styles.label}>Still to cover</Text>
            {!syllabusSubjects.length ? (
              <Text style={[styles.helper, styles.fieldGap]}>Add syllabus subjects to track coverage automatically.</Text>
            ) : !uncoveredSyllabusSubjects.length ? (
              <Text style={[styles.helper, styles.fieldGap]}>Great! All syllabus subjects are covered this week.</Text>
            ) : (
              <View style={[styles.row, styles.fieldGap]}>
                {uncoveredSyllabusSubjects.map((subject) => (
                  <Pressable
                    key={`missing-${subject.id}`}
                    onPress={() => {
                      setSubjectId(subject.id);
                      setChapterId(null);
                      setCustomChapter('');
                      setTopic(null);
                    }}
                    style={[styles.subjectStatusChip, styles.subjectStatusChipMissing]}
                  >
                    <Text style={styles.subjectStatusLabel}>{subject.name}</Text>
                  </Pressable>
                ))}
              </View>
            )}

            <Text style={styles.label}>Covered</Text>
            {!coveredSyllabusSubjects.length ? (
              <Text style={styles.helper}>No syllabus subject covered yet. Add first slot to get started.</Text>
            ) : (
              <View style={styles.row}>
                {coveredSyllabusSubjects.map((subject) => (
                  <View key={`covered-${subject.id}`} style={[styles.subjectStatusChip, styles.subjectStatusChipCovered]}>
                    <Text style={styles.subjectStatusLabel}>✓ {subject.name}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : null}

        {weeklyMode ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Weekly Timetable View</Text>
            <Text style={[styles.muted, { marginBottom: spacing.sm }]}>
              Day-wise layout for quick scan of covered subjects and timing.
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.weekGridRow}>
                {ISO_DAYS.map((day) => {
                  const daySlots = weeklySlotsByDay[day] ?? [];
                  return (
                    <View key={`timeline-${day}`} style={styles.weekGridDayColumn}>
                      <View style={styles.weekGridDayHeader}>
                        <Text style={styles.weekGridDayTitle}>{WEEKDAY_LABELS[day]}</Text>
                        <Text style={styles.weekGridDayCount}>{daySlots.length}</Text>
                      </View>
                      {!daySlots.length ? (
                        <Text style={styles.weekGridEmpty}>No slot</Text>
                      ) : (
                        daySlots.map((slot) => {
                          const color =
                            subjectColorByName.get(normalizeSubjectKey(slot.subject)) ?? colors.primary;
                          return (
                            <Pressable
                              key={`timeline-slot-${slot.id}`}
                              onPress={() => onEditWeeklySlot(slot)}
                              style={[
                                styles.weekGridSlotCard,
                                { borderLeftColor: color },
                                editingWeeklySlotId === slot.id && styles.weekGridSlotCardActive,
                              ]}
                            >
                              <Text style={styles.weekGridSlotTime}>
                                {formatMinutesAsTime(slot.startMinutes)} - {slot.durationMinutes}m
                              </Text>
                              <Text style={styles.weekGridSlotSubject} numberOfLines={1}>
                                {slot.subject}
                              </Text>
                              <Text style={styles.weekGridSlotTitle} numberOfLines={2}>
                                {slot.title}
                              </Text>
                            </Pressable>
                          );
                        })
                      )}
                    </View>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        ) : null}

        {weeklyMode ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Weekly Plan Slots</Text>
            {!weeklyPlanSlots.length ? (
              <Text style={styles.muted}>No slot added yet. Add day-wise slots first.</Text>
            ) : (
              <View style={{ gap: spacing.sm }}>
                <Text style={styles.muted}>
                  Total: {weeklyPlanSlots.length} slot{weeklyPlanSlots.length === 1 ? '' : 's'}
                </Text>
                <Text style={styles.muted}>
                  {selectedWeekdayLabel}: {selectedDaySlots.length} slot{selectedDaySlots.length === 1 ? '' : 's'}
                </Text>
                {selectedDaySlots.map((slot) => {
                  const examName = userExams.find((u) => u.exam_id === slot.examId)?.exam?.name ?? 'Exam';
                  return (
                    <Pressable
                      key={slot.id}
                      style={[styles.select, { paddingVertical: spacing.sm }]}
                      onPress={() => onEditWeeklySlot(slot)}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: colors.text, fontWeight: '700' }}>
                          {WEEKDAY_LABELS[slot.isoDay]} - {slot.title}
                        </Text>
                        <Text style={{ color: colors.textMuted, marginTop: 2 }}>
                          {examName} - {slot.subject}
                          {slot.topic ? ` - ${slot.topic}` : ''} - {format(dateFromMinutes(slot.startMinutes, timeBase), 'h:mm a')} - {slot.durationMinutes}m
                        </Text>
                      </View>
                      <Pressable onPress={() => removeWeeklySlot(slot.id)}>
                        <Text style={{ color: colors.danger, fontWeight: '700' }}>Remove</Text>
                      </Pressable>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        ) : null}

        <Pressable style={styles.primaryBtn} onPress={() => void onSave()} disabled={loadingMutate}>
          <Text style={styles.primaryLabel}>{loadingMutate ? 'Saving…' : weeklyMode ? 'Save Weekly Plan' : 'Save task'}</Text>
        </Pressable>

        {isEdit ? (
          <Pressable style={styles.dangerBtn} onPress={onDelete}>
            <Text style={styles.dangerLabel}>Delete task</Text>
          </Pressable>
        ) : null}
      </ScrollView>

      {datePickerVisible ? (
        <DateTimePicker
          value={pickerDate}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={onPickDateChange}
        />
      ) : null}
      {Platform.OS === 'ios' && datePickerVisible ? (
        <Pressable style={{ padding: spacing.md, alignItems: 'center' }} onPress={() => setDatePickerVisible(false)}>
          <Text style={{ color: colors.primary, fontWeight: '600' }}>Done</Text>
        </Pressable>
      ) : null}

      {timePickerVisible ? (
        <DateTimePicker
          value={dateFromMinutes(startMinutes, timeBase)}
          mode="time"
          minuteInterval={5}
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={onTimeChange}
        />
      ) : null}

      <Modal visible={weeklyPlanVisible} transparent animationType="slide" onRequestClose={() => setWeeklyPlanVisible(false)}>
        <Pressable style={styles.modalOverlay} onPress={() => setWeeklyPlanVisible(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Saved Weekly Plan</Text>
              <Pressable onPress={() => setWeeklyPlanVisible(false)} hitSlop={12}>
                <Text style={{ color: colors.primary, fontWeight: '600' }}>Close</Text>
              </Pressable>
            </View>
            {loadingWeeklyPlan ? (
              <View style={{ padding: spacing.lg }}>
                <ActivityIndicator color={colors.primary} />
              </View>
            ) : (
              <ScrollView style={{ maxHeight: 420 }} contentContainerStyle={{ padding: spacing.md }}>
                {ISO_DAYS.map((day) => {
                  const daySlots = savedWeeklyPlanByDay[day] ?? [];
                  return (
                    <View key={day} style={styles.weeklyDayBlock}>
                      <Text style={{ color: colors.text, fontWeight: '700', marginBottom: spacing.xs }}>
                        {WEEKDAY_LABELS[day]}
                      </Text>
                      {!daySlots.length ? (
                        <Text style={styles.muted}>No slot</Text>
                      ) : (
                        <View style={{ gap: spacing.xs }}>
                          {daySlots.map((slot) => {
                            const examName = userExams.find((u) => u.exam_id === slot.examId)?.exam?.name ?? 'Exam';
                            return (
                              <View key={slot.id} style={[styles.select, { paddingVertical: spacing.sm }]}>
                                <View style={{ flex: 1 }}>
                                  <Text style={{ color: colors.text, fontWeight: '600' }}>{slot.title}</Text>
                                  <Text style={styles.muted}>
                                    {examName} - {slot.subject}
                                    {slot.topic ? ` - ${slot.topic}` : ''} - {formatMinutesAsTime(slot.startMinutes)} -{' '}
                                    {slot.durationMinutes}m
                                  </Text>
                                </View>
                              </View>
                            );
                          })}
                        </View>
                      )}
                    </View>
                  );
                })}
              </ScrollView>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={sheet !== null} transparent animationType="slide" onRequestClose={() => setSheet(null)}>
        <Pressable style={styles.modalOverlay} onPress={() => setSheet(null)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                {sheet === 'subject' ? 'Subject' : sheet === 'chapter' ? 'Chapter' : sheet === 'topic' ? 'Topic' : 'Exam'}
              </Text>
              <Pressable onPress={() => setSheet(null)} hitSlop={12}>
                <Text style={{ color: colors.primary, fontWeight: '600' }}>Done</Text>
              </Pressable>
            </View>
            <ScrollView>
              {sheet === 'exam'
                ? userExams.map((ue) => (
                    <Pressable
                      key={ue.id}
                      style={styles.sheetRow}
                      onPress={() => {
                        setExamId(ue.exam_id);
                        setSubjectId(null);
                        setChapterId(null);
                        setTopic(null);
                        setSheet(null);
                      }}
                    >
                      <Text style={{ fontSize: typography.size.md, color: colors.text, flex: 1 }}>
                        {ue.exam?.name ?? 'Exam'}
                      </Text>
                    </Pressable>
                  ))
                : null}
              {sheet === 'subject' ? (
                <>
                  {subjects.map((s) => (
                    <Pressable
                      key={s.id}
                      style={styles.sheetRow}
                      onPress={() => {
                        setSubjectId(s.id);
                        setChapterId(null);
                        setCustomChapter('');
                        setTopic(null);
                        setSheet(null);
                      }}
                    >
                      <View style={[styles.dot, { backgroundColor: subjectDotColor(s) }]} />
                      <Text style={{ fontSize: typography.size.md, color: colors.text }}>{s.name}</Text>
                    </Pressable>
                  ))}
                  <Pressable
                    style={styles.sheetRow}
                    onPress={() => {
                      setSubjectId(OTHER_SUBJECT_ID);
                      setChapterId(null);
                      setCustomChapter('');
                      setTopic(null);
                      setSheet(null);
                    }}
                  >
                    <View style={[styles.dot, { backgroundColor: colors.textMuted }]} />
                    <Text style={{ fontSize: typography.size.md, color: colors.text }}>Other</Text>
                  </Pressable>
                </>
              ) : null}
              {sheet === 'chapter' ? (
                <>
                  {chaptersForSubject.map((c) => (
                    <Pressable
                      key={c.id}
                      style={styles.sheetRow}
                      onPress={() => {
                        setChapterId(c.id);
                        setCustomChapter('');
                        setTopic(null);
                        setSheet(null);
                      }}
                    >
                      <Text style={{ fontSize: typography.size.md, color: colors.text }}>{c.name}</Text>
                    </Pressable>
                  ))}
                  <Pressable
                    style={styles.sheetRow}
                    onPress={() => {
                      setChapterId(OTHER_CHAPTER_ID);
                      setTopic(null);
                      setSheet(null);
                    }}
                  >
                    <Text style={{ fontSize: typography.size.md, color: colors.text }}>Other</Text>
                  </Pressable>
                </>
              ) : null}
              {sheet === 'topic'
                ? topicsForChapter.map((t) => (
                    <Pressable
                      key={t}
                      style={styles.sheetRow}
                      onPress={() => {
                        setTopic(t);
                        setSheet(null);
                      }}
                    >
                      <Text style={{ fontSize: typography.size.md, color: colors.text }}>{t}</Text>
                    </Pressable>
                  ))
                : null}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
