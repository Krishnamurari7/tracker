import Slider from '@react-native-community/slider';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  addDays,
  differenceInCalendarDays,
  format,
  getISOWeek,
  getISOWeekYear,
  parseISO,
  startOfDay,
} from 'date-fns';
import { ChevronLeft, Crown, Lock, Sparkles, Trash2 } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { NestableDraggableFlatList, NestableScrollContainer, ScaleDecorator } from 'react-native-draggable-flatlist';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { taskSubjectColor } from '@/components/tasks/taskSubjectColor';
import { Button } from '@/components/ui/Button';
import { supabase } from '@/lib/supabase';
import { navigateToPremiumUpgrade } from '@/navigation/navigationRef';
import type { PlannerStackParamList } from '@/navigation/types';
import {
  averageChapterWeightBySubject,
  generateLocalStudyPlan,
  type AIStudyPlanInput,
  type PreferredSlot,
  type StudyPlanSlot,
} from '@/services/aiStudyPlanService';
import { useExamStore } from '@/stores/examStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useTaskStore } from '@/stores/taskStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { Subject } from '@/types/database.types';

const WEEKDAY_HOURS = { min: 2, max: 12 };
const WEEKEND_HOURS = { min: 2, max: 14 };
const DAY_COL_W = Math.min(118, Math.floor((Dimensions.get('window').width - 48) / 3));

const SLOT_LABELS: { id: PreferredSlot; label: string }[] = [
  { id: 'morning', label: 'Morning' },
  { id: 'afternoon', label: 'Afternoon' },
  { id: 'evening', label: 'Evening' },
  { id: 'night', label: 'Night' },
];

function PremiumLocked() {
  const { colors, typography, spacing } = useAppTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.lockedRoot, { paddingTop: insets.top + spacing.lg, backgroundColor: colors.background }]}>
      <View
        style={[
          styles.lockedCard,
          { backgroundColor: colors.card, borderColor: colors.border, padding: spacing.lg },
        ]}
      >
        <Crown size={40} color="#F59E0B" />
        <Lock size={22} color={colors.textMuted} style={{ position: 'absolute', top: spacing.md, right: spacing.md }} />
        <Text style={[styles.lockedTitle, { color: colors.text, fontSize: typography.size.xl, marginTop: spacing.md }]}>
          AI Study Planner
        </Text>
        <Text
          style={{
            color: colors.textMuted,
            fontSize: typography.size.sm,
            textAlign: 'center',
            marginTop: spacing.sm,
          }}
        >
          Personalized week-by-week plans from your syllabus and study style — unlock with Premium.
        </Text>
        <View style={{ marginTop: spacing.lg, width: '100%' }}>
          <Button title="Upgrade to unlock" onPress={navigateToPremiumUpgrade} />
        </View>
      </View>
    </View>
  );
}

function groupDateKeysByIsoWeek(dateKeys: string[]): string[][] {
  const sorted = [...new Set(dateKeys)].sort();
  const groups: string[][] = [];
  for (const k of sorted) {
    const d = parseISO(`${k}T12:00:00`);
    const y = getISOWeekYear(d);
    const w = getISOWeek(d);
    const tag = `${y}-W${w}`;
    const prev = groups[groups.length - 1];
    if (!prev?.length) {
      groups.push([k]);
      continue;
    }
    const pd = parseISO(`${prev[0]}T12:00:00`);
    const pTag = `${getISOWeekYear(pd)}-W${getISOWeek(pd)}`;
    if (pTag === tag) prev.push(k);
    else groups.push([k]);
  }
  return groups;
}

function resequenceSlotsForDay(ordered: StudyPlanSlot[]): StudyPlanSlot[] {
  if (!ordered.length) return ordered;
  let t = ordered[0].startMinutes;
  return ordered.map((s) => {
    const next = { ...s, startMinutes: t };
    t += s.durationMinutes;
    return next;
  });
}

function formatTime(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  const d = new Date(2000, 0, 1, h, m);
  return format(d, 'h:mm a');
}

type Step = 'form' | 'preview';

export function AIPlannerScreen() {
  const { colors, typography, spacing } = useAppTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<PlannerStackParamList>>();
  const isPremium = useSubscriptionStore((s) => s.isPremium);
  const checkSubscription = useSubscriptionStore((s) => s.checkSubscription);

  const userExams = useExamStore((s) => s.userExams);
  const fetchUserExams = useExamStore((s) => s.fetchUserExams);
  const addTasksBulk = useTaskStore((s) => s.addTasksBulk);
  const fetchTasksInRange = useTaskStore((s) => s.fetchTasksInRange);

  const [step, setStep] = useState<Step>('form');
  const [examId, setExamId] = useState<string | null>(null);
  const [weekdayHours, setWeekdayHours] = useState(4);
  const [weekendHours, setWeekendHours] = useState(5);
  const [strongSubjects, setStrongSubjects] = useState<string[]>([]);
  const [weakSubjects, setWeakSubjects] = useState<string[]>([]);
  const [preferredSlots, setPreferredSlots] = useState<PreferredSlot[]>([
    'morning',
    'afternoon',
    'evening',
  ]);
  const [shortBreak, setShortBreak] = useState<5 | 10 | 15>(10);
  const [longBreakEvery, setLongBreakEvery] = useState<2 | 3 | 4>(3);
  const [includeRevision, setIncludeRevision] = useState(true);

  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [weightByName, setWeightByName] = useState<Record<string, number>>({});
  const [loadingSyllabus, setLoadingSyllabus] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [applying, setApplying] = useState(false);
  const [planSlots, setPlanSlots] = useState<StudyPlanSlot[]>([]);

  const [editSlot, setEditSlot] = useState<StudyPlanSlot | null>(null);
  const [editSubject, setEditSubject] = useState('');
  const [editDuration, setEditDuration] = useState(60);
  const [editStart, setEditStart] = useState(() => new Date(2000, 0, 1, 9, 0));
  const [editTimeOpen, setEditTimeOpen] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void checkSubscription();
      void fetchUserExams();
    }, [checkSubscription, fetchUserExams]),
  );

  useEffect(() => {
    if (!examId && userExams.length === 1 && userExams[0].exam_id) {
      setExamId(userExams[0].exam_id);
    }
  }, [examId, userExams]);

  const selectedUserExam = useMemo(
    () => userExams.find((ue) => ue.exam_id === examId) ?? null,
    [userExams, examId],
  );

  const examDateRaw = selectedUserExam?.custom_exam_date ?? selectedUserExam?.exam?.exam_date ?? null;
  const examDateKey = useMemo(() => {
    if (!examDateRaw) return null;
    try {
      return format(parseISO(examDateRaw), 'yyyy-MM-dd');
    } catch {
      return null;
    }
  }, [examDateRaw]);

  const todayKey = format(startOfDay(new Date()), 'yyyy-MM-dd');
  const daysUntilExam = useMemo(() => {
    if (!examDateKey) return null;
    try {
      return differenceInCalendarDays(parseISO(`${examDateKey}T12:00:00`), startOfDay(new Date()));
    } catch {
      return null;
    }
  }, [examDateKey]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!examId) {
        setSubjects([]);
        setWeightByName({});
        return;
      }
      setLoadingSyllabus(true);
      const { data: subjRows, error: sErr } = await supabase
        .from('subjects')
        .select('*')
        .eq('exam_id', examId)
        .order('sort_order', { ascending: true });
      if (sErr || cancelled) {
        if (!cancelled) {
          setSubjects([]);
          setWeightByName({});
        }
        setLoadingSyllabus(false);
        return;
      }
      const list = (subjRows ?? []) as Subject[];
      setSubjects(list);
      const subjIds = list.map((s) => s.id);
      if (!subjIds.length) {
        setWeightByName({});
        setLoadingSyllabus(false);
        return;
      }
      const { data: chRows, error: cErr } = await supabase
        .from('chapters')
        .select('subject_id, weightage')
        .in('subject_id', subjIds);
      if (cErr || cancelled) {
        if (!cancelled) setWeightByName({});
      } else {
        setWeightByName(
          averageChapterWeightBySubject(
            (chRows ?? []) as { subject_id: string | null; weightage: number | null }[],
            list.map((s) => ({ id: s.id, name: s.name })),
          ),
        );
      }
      setLoadingSyllabus(false);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [examId]);

  const subjectNames = useMemo(() => subjects.map((s) => s.name), [subjects]);

  const toggleStrong = (name: string) => {
    setStrongSubjects((prev) => {
      const on = prev.includes(name);
      const next = on ? prev.filter((x) => x !== name) : [...prev, name];
      if (!on) setWeakSubjects((w) => w.filter((x) => x !== name));
      return next;
    });
  };

  const toggleWeak = (name: string) => {
    setWeakSubjects((prev) => {
      const on = prev.includes(name);
      const next = on ? prev.filter((x) => x !== name) : [...prev, name];
      if (!on) setStrongSubjects((s) => s.filter((x) => x !== name));
      return next;
    });
  };

  const togglePreferred = (id: PreferredSlot) => {
    setPreferredSlots((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const runGenerate = useCallback(() => {
    if (!examId || !examDateKey) {
      Toast.show({ type: 'error', text1: 'Select an exam with a date set' });
      return;
    }
    if (daysUntilExam != null && daysUntilExam < 1) {
      Toast.show({ type: 'error', text1: 'Exam date should be in the future' });
      return;
    }
    setGenerating(true);
    try {
      const input: AIStudyPlanInput = {
        examId,
        weekdayHours,
        weekendHours,
        strongSubjects,
        weakSubjects,
        preferredSlots,
        shortBreakMinutes: shortBreak,
        longBreakEveryNSessions: longBreakEvery,
        includeRevisionDays: includeRevision,
        startDateKey: todayKey,
        examDateKey,
        subjectNames,
        subjectWeightByName: weightByName,
      };
      const slots = generateLocalStudyPlan(input);
      if (!slots.length) {
        Toast.show({ type: 'error', text1: 'Could not build a plan', text2: 'Check exam date and hours.' });
        return;
      }
      setPlanSlots(slots);
      setStep('preview');
    } finally {
      setGenerating(false);
    }
  }, [
    examId,
    examDateKey,
    daysUntilExam,
    weekdayHours,
    weekendHours,
    strongSubjects,
    weakSubjects,
    preferredSlots,
    shortBreak,
    longBreakEvery,
    includeRevision,
    todayKey,
    subjectNames,
    weightByName,
  ]);

  const onDeleteSlot = (localId: string) => {
    setPlanSlots((prev) => prev.filter((s) => s.localId !== localId));
  };

  const openEdit = (slot: StudyPlanSlot) => {
    setEditSlot(slot);
    setEditSubject(slot.subject);
    setEditDuration(slot.durationMinutes);
    const h = Math.floor(slot.startMinutes / 60);
    const m = slot.startMinutes % 60;
    setEditStart(new Date(2000, 0, 1, h, m, 0, 0));
  };

  const saveEdit = () => {
    if (!editSlot) return;
    const sm = editStart.getHours() * 60 + editStart.getMinutes();
    setPlanSlots((prev) =>
      prev.map((s) =>
        s.localId === editSlot.localId
          ? { ...s, subject: editSubject.trim() || s.subject, durationMinutes: editDuration, startMinutes: sm }
          : s,
      ),
    );
    setEditSlot(null);
  };

  const onDragEnd = (dateKey: string, data: StudyPlanSlot[]) => {
    const reseq = resequenceSlotsForDay(data);
    const map = new Map(reseq.map((s) => [s.localId, s] as const));
    setPlanSlots((prev) => prev.map((s) => (s.dateKey === dateKey ? map.get(s.localId) ?? s : s)));
  };

  const weekGroups = useMemo(() => {
    const keys = [...new Set(planSlots.map((s) => s.dateKey))];
    return groupDateKeysByIsoWeek(keys);
  }, [planSlots]);

  const applyPlan = async () => {
    if (!examId) return;
    const taskRows = planSlots
      .filter((s) => s.kind !== 'break')
      .map((s, i) => ({
        title: s.title,
        subject: s.subject,
        date: s.dateKey,
        duration_minutes: s.durationMinutes,
        start_minutes: s.startMinutes,
        exam_id: examId,
        priority: 'medium' as const,
        completed: false,
        sort_order: i,
      }));
    if (!taskRows.length) {
      Toast.show({ type: 'error', text1: 'No study blocks to apply' });
      return;
    }
    setApplying(true);
    try {
      const from = taskRows.reduce((a, t) => (t.date < a ? t.date : a), taskRows[0].date);
      const to = taskRows.reduce((a, t) => (t.date > a ? t.date : a), taskRows[0].date);
      const r = await addTasksBulk(taskRows);
      if (!r.success) {
        Toast.show({ type: 'error', text1: r.error });
        return;
      }
      await fetchTasksInRange(from, to);
      Toast.show({
        type: 'success',
        text1: 'Your study plan is ready!',
        text2: 'Check your Planner tab.',
      });
      navigation.navigate('Planner', { view: 'weekly' });
    } finally {
      setApplying(false);
    }
  };

  if (!isPremium) {
    return <PremiumLocked />;
  }

  const chip = (label: string, on: boolean, onPress: () => void, dotColor?: string) => (
    <Pressable
      key={label}
      onPress={onPress}
      style={[
        styles.chip,
        {
          borderColor: on ? colors.primary : colors.border,
          backgroundColor: on ? colors.primary + '22' : colors.card,
          paddingHorizontal: spacing.sm,
          paddingVertical: spacing.xs,
        },
      ]}
    >
      {dotColor ? <View style={[styles.dot, { backgroundColor: dotColor }]} /> : null}
      <Text style={{ color: on ? colors.primary : colors.text, fontWeight: '600', fontSize: typography.size.sm }}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top + spacing.sm }}>
      {step === 'preview' ? (
        <View style={[styles.previewBar, { paddingHorizontal: spacing.lg }]}>
          <Pressable
            onPress={() => setStep('form')}
            style={[styles.backPill, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <ChevronLeft size={20} color={colors.text} />
            <Text style={{ color: colors.text, fontWeight: '600', marginLeft: 4 }}>Edit inputs</Text>
          </Pressable>
          <Pressable
            onPress={runGenerate}
            style={[styles.backPill, { backgroundColor: colors.card, borderColor: colors.border }]}
          >
            <Sparkles size={18} color={colors.primary} />
            <Text style={{ color: colors.primary, fontWeight: '700', marginLeft: 6 }}>Regenerate</Text>
          </Pressable>
        </View>
      ) : null}

      {step === 'form' ? (
        <ScrollView
          contentContainerStyle={{
            paddingHorizontal: spacing.lg,
            paddingBottom: insets.bottom + spacing.xl * 2,
          }}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={{ color: colors.text, fontSize: typography.size.xxl, fontWeight: '800' }}>
            AI Study Planner 🤖
          </Text>
          <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.xs }}>
            Let AI create a personalized study plan for you
          </Text>

          <Text style={[styles.sectionTitle, { color: colors.text, marginTop: spacing.lg }]}>Exam</Text>
          {!userExams.length ? (
            <Text style={{ color: colors.textMuted, marginTop: spacing.sm }}>
              Add an exam from Home to generate a plan.
            </Text>
          ) : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: spacing.sm }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
              {userExams.map((ue) => {
                const id = ue.exam_id;
                if (!id) return null;
                const name = ue.exam?.name ?? 'Exam';
                const on = examId === id;
                return (
                  <Pressable
                    key={ue.id}
                    onPress={() => setExamId(id)}
                    style={[
                      styles.chip,
                      {
                        borderColor: on ? colors.primary : colors.border,
                        backgroundColor: on ? colors.primary + '22' : colors.card,
                        paddingHorizontal: spacing.md,
                        paddingVertical: spacing.sm,
                      },
                    ]}
                  >
                    <Text style={{ color: on ? colors.primary : colors.text, fontWeight: '600' }}>{name}</Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
          {loadingSyllabus ? <ActivityIndicator color={colors.primary} style={{ marginTop: spacing.md }} /> : null}

          <View style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border, marginTop: spacing.md }]}>
            <Text style={{ color: colors.textMuted, fontSize: typography.size.xs }}>Exam date</Text>
            <Text style={{ color: colors.text, fontWeight: '700', marginTop: 4 }}>
              {examDateKey ? format(parseISO(`${examDateKey}T12:00:00`), 'd MMM yyyy') : 'Set a date on your exam'}
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.sm }}>
              Days until exam:{' '}
              <Text style={{ color: colors.text, fontWeight: '700' }}>
                {daysUntilExam == null ? '—' : `${Math.max(0, daysUntilExam)}`}
              </Text>
            </Text>
          </View>

          <Text style={[styles.sectionTitle, { color: colors.text, marginTop: spacing.lg }]}>
            Available hours per day
          </Text>
          <Text style={{ color: colors.textMuted, fontSize: typography.size.sm }}>
            Weekday: {weekdayHours}h ({WEEKDAY_HOURS.min}–{WEEKDAY_HOURS.max})
          </Text>
          <Slider
            style={{ width: '100%', height: 40 }}
            minimumValue={WEEKDAY_HOURS.min}
            maximumValue={WEEKDAY_HOURS.max}
            step={0.5}
            value={weekdayHours}
            onValueChange={(v) => setWeekdayHours(Math.round(v * 2) / 2)}
            minimumTrackTintColor={colors.primary}
            maximumTrackTintColor={colors.border}
            thumbTintColor={colors.primary}
          />
          <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.sm }}>
            Weekend: {weekendHours}h ({WEEKEND_HOURS.min}–{WEEKEND_HOURS.max})
          </Text>
          <Slider
            style={{ width: '100%', height: 40 }}
            minimumValue={WEEKEND_HOURS.min}
            maximumValue={WEEKEND_HOURS.max}
            step={0.5}
            value={weekendHours}
            onValueChange={(v) => setWeekendHours(Math.round(v * 2) / 2)}
            minimumTrackTintColor={colors.primary}
            maximumTrackTintColor={colors.border}
            thumbTintColor={colors.primary}
          />

          <Text style={[styles.sectionTitle, { color: colors.text, marginTop: spacing.lg }]}>
            Strong subjects — these need less time
          </Text>
          <View style={styles.chipWrap}>
            {subjectNames.map((n) =>
              chip(n, strongSubjects.includes(n), () => toggleStrong(n), taskSubjectColor(n)),
            )}
            {!subjectNames.length ? (
              <Text style={{ color: colors.textMuted, fontSize: typography.size.sm }}>No subjects for this exam yet.</Text>
            ) : null}
          </View>

          <Text style={[styles.sectionTitle, { color: colors.text, marginTop: spacing.lg }]}>
            Weak subjects — these need more focus
          </Text>
          <View style={styles.chipWrap}>
            {subjectNames.map((n) =>
              chip(n, weakSubjects.includes(n), () => toggleWeak(n), taskSubjectColor(n)),
            )}
          </View>

          <Text style={[styles.sectionTitle, { color: colors.text, marginTop: spacing.lg }]}>Preferred study slots</Text>
          <View style={styles.chipWrap}>
            {SLOT_LABELS.map((s) => chip(s.label, preferredSlots.includes(s.id), () => togglePreferred(s.id)))}
          </View>

          <Text style={[styles.sectionTitle, { color: colors.text, marginTop: spacing.lg }]}>Break preferences</Text>
          <Text style={{ color: colors.textMuted, fontSize: typography.size.sm }}>Short breaks</Text>
          <View style={styles.chipWrap}>
            {([5, 10, 15] as const).map((m) =>
              chip(`${m} min`, shortBreak === m, () => setShortBreak(m)),
            )}
          </View>
          <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.sm }}>
            Long break after (sessions)
          </Text>
          <View style={styles.chipWrap}>
            {([2, 3, 4] as const).map((n) =>
              chip(String(n), longBreakEvery === n, () => setLongBreakEvery(n)),
            )}
          </View>

          <View style={[styles.rowBetween, { marginTop: spacing.lg }]}>
            <View style={{ flex: 1, paddingRight: spacing.md }}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>Include revision days</Text>
              <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, marginTop: 4 }}>
                Lighter review days every ~6 sessions
              </Text>
            </View>
            <Switch value={includeRevision} onValueChange={setIncludeRevision} trackColor={{ true: colors.primary }} />
          </View>

          <Pressable
            onPress={runGenerate}
            disabled={generating}
            style={[
              styles.generateBtn,
              {
                backgroundColor: colors.primary,
                marginTop: spacing.xl,
                opacity: generating ? 0.7 : 1,
              },
            ]}
          >
            {generating ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: typography.size.md }}>
                Generate My Plan ✨
              </Text>
            )}
          </Pressable>
        </ScrollView>
      ) : (
        <NestableScrollContainer
          contentContainerStyle={{
            paddingHorizontal: spacing.lg,
            paddingBottom: insets.bottom + 120,
          }}
        >
          <Text style={{ color: colors.text, fontSize: typography.size.lg, fontWeight: '800' }}>Your plan</Text>
          <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.xs }}>
            Tap a block to edit. Drag to reorder within a day. Breaks are not added as planner tasks.
          </Text>

          {weekGroups.map((week) => {
            const label = week.length
              ? `Week of ${format(parseISO(`${week[0]}T12:00:00`), 'd MMM yyyy')}`
              : '';
            return (
              <View key={week.join(',')} style={{ marginTop: spacing.lg }}>
                <Text style={{ color: colors.text, fontWeight: '700', marginBottom: spacing.sm }}>{label}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} nestedScrollEnabled>
                  <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                    {week.map((dateKey) => {
                      const daySlots = planSlots
                        .filter((s) => s.dateKey === dateKey)
                        .sort((a, b) => a.startMinutes - b.startMinutes);
                      const d = parseISO(`${dateKey}T12:00:00`);
                      return (
                        <View
                          key={dateKey}
                          style={[
                            styles.dayCol,
                            { width: DAY_COL_W, backgroundColor: colors.card, borderColor: colors.border },
                          ]}
                        >
                          <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, fontWeight: '700' }}>
                            {format(d, 'EEE')}
                          </Text>
                          <Text style={{ color: colors.text, fontWeight: '800', marginBottom: spacing.sm }}>
                            {format(d, 'd MMM')}
                          </Text>
                          <NestableDraggableFlatList
                            data={daySlots}
                            keyExtractor={(item) => item.localId}
                            scrollEnabled={false}
                            activationDistance={12}
                            onDragEnd={({ data }) => onDragEnd(dateKey, data)}
                            renderItem={({ item, drag, isActive }) => (
                              <ScaleDecorator>
                                <Pressable
                                  onLongPress={drag}
                                  disabled={isActive}
                                  onPress={() => openEdit(item)}
                                  style={[
                                    styles.slotCard,
                                    {
                                      backgroundColor:
                                        item.kind === 'break'
                                          ? colors.background
                                          : taskSubjectColor(item.subject) + '33',
                                      borderColor:
                                        item.kind === 'break' ? colors.border : taskSubjectColor(item.subject),
                                      opacity: isActive ? 0.9 : 1,
                                    },
                                  ]}
                                >
                                  <Text style={{ color: colors.text, fontWeight: '700', fontSize: 11 }} numberOfLines={2}>
                                    {item.kind === 'break' ? item.title : item.subject}
                                  </Text>
                                  <Text style={{ color: colors.textMuted, fontSize: 10, marginTop: 4 }}>
                                    {formatTime(item.startMinutes)} · {item.durationMinutes}m
                                  </Text>
                                  <Pressable
                                    hitSlop={8}
                                    onPress={() => onDeleteSlot(item.localId)}
                                    style={styles.trashHit}
                                  >
                                    <Trash2 size={14} color={colors.textMuted} />
                                  </Pressable>
                                </Pressable>
                              </ScaleDecorator>
                            )}
                          />
                        </View>
                      );
                    })}
                  </View>
                </ScrollView>
              </View>
            );
          })}

          <Pressable
            onPress={applyPlan}
            disabled={applying}
            style={[
              styles.generateBtn,
              { backgroundColor: colors.primary, marginTop: spacing.xl, opacity: applying ? 0.7 : 1 },
            ]}
          >
            {applying ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>Apply This Plan</Text>
            )}
          </Pressable>
        </NestableScrollContainer>
      )}

      <Modal visible={editSlot != null} transparent animationType="fade">
        <Pressable style={styles.modalBackdrop} onPress={() => setEditSlot(null)}>
          <Pressable
            style={[styles.modalCard, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={(e) => e.stopPropagation()}
          >
            <Text style={{ color: colors.text, fontWeight: '800', fontSize: typography.size.lg }}>Edit block</Text>
            <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.xs }}>Subject</Text>
            <TextInput
              value={editSubject}
              onChangeText={setEditSubject}
              placeholder="Subject"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { color: colors.text, borderColor: colors.border, marginTop: spacing.xs },
              ]}
            />
            <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.md }}>
              Duration (minutes)
            </Text>
            <TextInput
              value={String(editDuration)}
              onChangeText={(t) => setEditDuration(parseInt(t.replace(/\D/g, ''), 10) || 15)}
              keyboardType="number-pad"
              style={[
                styles.input,
                { color: colors.text, borderColor: colors.border, marginTop: spacing.xs },
              ]}
            />
            <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.md }}>Start time</Text>
            <Pressable
              onPress={() => setEditTimeOpen(true)}
              style={[styles.input, { borderColor: colors.border, marginTop: spacing.xs, justifyContent: 'center' }]}
            >
              <Text style={{ color: colors.text }}>{format(editStart, 'h:mm a')}</Text>
            </Pressable>
            {editTimeOpen ? (
              <DateTimePicker
                value={editStart}
                mode="time"
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                onChange={(_, date) => {
                  setEditTimeOpen(Platform.OS === 'ios');
                  if (date) setEditStart(date);
                }}
              />
            ) : null}
            <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg }}>
              <Pressable
                onPress={() => setEditSlot(null)}
                style={[styles.modalBtn, { borderColor: colors.border, flex: 1 }]}
              >
                <Text style={{ color: colors.text, fontWeight: '600', textAlign: 'center' }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={saveEdit}
                style={[styles.modalBtn, { backgroundColor: colors.primary, flex: 1, borderColor: colors.primary }]}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '700', textAlign: 'center' }}>Save</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  lockedRoot: { flex: 1, alignItems: 'center', paddingHorizontal: 20 },
  lockedCard: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
  },
  lockedTitle: { fontWeight: '800', textAlign: 'center' },
  sectionTitle: { fontWeight: '800', fontSize: 16 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  chip: { borderRadius: 20, borderWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  infoCard: { borderRadius: 12, borderWidth: 1, padding: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  generateBtn: { borderRadius: 14, paddingVertical: 16, alignItems: 'center', justifyContent: 'center' },
  previewBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  backPill: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  dayCol: { borderRadius: 12, borderWidth: 1, padding: 8, minHeight: 120 },
  slotCard: {
    borderRadius: 10,
    borderWidth: 1,
    padding: 8,
    marginBottom: 8,
    position: 'relative',
  },
  trashHit: { position: 'absolute', top: 6, right: 6 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: { borderRadius: 16, borderWidth: 1, padding: 20 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10 },
  modalBtn: { borderRadius: 12, borderWidth: 1, paddingVertical: 12 },
});
