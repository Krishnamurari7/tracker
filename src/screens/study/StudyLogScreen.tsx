import DateTimePicker from '@react-native-community/datetimepicker';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { format, parseISO, startOfDay, subDays, isBefore, isAfter } from 'date-fns';
import { Check, ChevronDown, Star, Trash2 } from 'lucide-react-native';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Swipeable } from 'react-native-gesture-handler';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { supabase } from '@/lib/supabase';
import type { RootStackParamList } from '@/navigation/types';
import { useExamStore } from '@/stores/examStore';
import { useStudyLogStore } from '@/stores/studyLogStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { Chapter, StudyLog, Subject } from '@/types/database.types';

const SUBJECT_COLORS = ['#6C63FF', '#00C48C', '#FF8C00', '#FF6584', '#00B2FF'];

const DURATION_QUICK = [
  { label: '30m', minutes: 30 },
  { label: '1h', minutes: 60 },
  { label: '1.5h', minutes: 90 },
  { label: '2h', minutes: 120 },
  { label: '3h', minutes: 180 },
] as const;

const HOUR_OPTS = Array.from({ length: 13 }, (_, i) => i);
const MINUTE_OPTS = Array.from({ length: 12 }, (_, i) => i * 5);

const QUALITY_LABELS: Record<number, string> = {
  1: "Didn't understand",
  2: 'Partially understood',
  3: 'Average',
  4: 'Good understanding',
  5: 'Mastered it',
};

type SubjectOption = {
  subject: Subject;
  examId: string;
  examName: string;
};

type SheetKey = 'subject' | 'chapter' | 'hour' | 'minute' | null;

function toDateKey(d: Date): string {
  return format(d, 'yyyy-MM-dd');
}

function subjectDotColor(name: string): string {
  const hash = [...name].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return SUBJECT_COLORS[hash % SUBJECT_COLORS.length];
}

function clampStudyDate(d: Date): Date {
  const today = startOfDay(new Date());
  const min = subDays(today, 3);
  let x = startOfDay(d);
  if (isBefore(x, min)) x = min;
  if (isAfter(x, today)) x = today;
  return x;
}

function formatDur(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

export function StudyLogScreen() {
  const { colors, spacing, typography } = useAppTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'StudyLog'>>();
  const prefill = route.params;

  const userExams = useExamStore((s) => s.userExams);
  const fetchUserExams = useExamStore((s) => s.fetchUserExams);
  const selectedExamGlobal = useExamStore((s) => s.selectedExam);

  const todayLogs = useStudyLogStore((s) => s.todayLogs);
  const fetchLogs = useStudyLogStore((s) => s.fetchLogs);
  const logStudy = useStudyLogStore((s) => s.logStudy);
  const updateStudyLog = useStudyLogStore((s) => s.updateStudyLog);
  const deleteStudyLog = useStudyLogStore((s) => s.deleteStudyLog);
  const mutating = useStudyLogStore((s) => s.loading.mutate);

  const [subjectOptions, setSubjectOptions] = useState<SubjectOption[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [loadingSyllabus, setLoadingSyllabus] = useState(false);

  const todayStart = useMemo(() => startOfDay(new Date()), []);
  const minDate = useMemo(() => subDays(todayStart, 3), [todayStart]);

  const [dateKey, setDateKey] = useState(() => toDateKey(new Date()));
  const [pickerDate, setPickerDate] = useState(() => new Date());
  const [datePickerOpen, setDatePickerOpen] = useState(false);

  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [chapterId, setChapterId] = useState<string | null>(null);
  const [topic, setTopic] = useState('');
  const [durationMode, setDurationMode] = useState<'quick' | 'custom'>('quick');
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [customHours, setCustomHours] = useState(1);
  const [customMinutes, setCustomMinutes] = useState(0);
  const [quality, setQuality] = useState(3);
  const [notes, setNotes] = useState('');
  const [sheet, setSheet] = useState<SheetKey>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const successScale = useRef(new Animated.Value(0)).current;

  const selectedSubjectOpt = useMemo(
    () => subjectOptions.find((o) => o.subject.id === subjectId) ?? null,
    [subjectId, subjectOptions],
  );

  const chaptersForSubject = useMemo(() => {
    if (!selectedSubjectOpt) return [];
    return chapters.filter((c) => c.subject_id === selectedSubjectOpt.subject.id);
  }, [chapters, selectedSubjectOpt]);

  const selectedChapter = useMemo(
    () => (chapterId ? chapters.find((c) => c.id === chapterId) ?? null : null),
    [chapterId, chapters],
  );

  const resolvedMinutes = useMemo(() => {
    if (durationMode === 'quick') return durationMinutes;
    return customHours * 60 + customMinutes;
  }, [customHours, customMinutes, durationMode, durationMinutes]);

  const resetFormForNew = useCallback(() => {
    setEditingId(null);
    setDateKey(toDateKey(new Date()));
    setPickerDate(new Date());
    setChapterId(null);
    setTopic('');
    setDurationMode('quick');
    setDurationMinutes(60);
    setCustomHours(1);
    setCustomMinutes(0);
    setQuality(3);
    setNotes('');
  }, []);

  const prefillAppliedRef = useRef(false);

  const applyPrefill = useCallback((p: typeof prefill, options: SubjectOption[]) => {
    if (!p) return;
    if (p.initialDate && /^\d{4}-\d{2}-\d{2}$/.test(p.initialDate)) {
      const d = clampStudyDate(parseISO(`${p.initialDate}T12:00:00`));
      setDateKey(toDateKey(d));
      setPickerDate(d);
    }
    if (p.topic) setTopic(p.topic);
    const subjName = p.subject?.trim();
    if (subjName && options.length) {
      const match = options.find((o) => o.subject.name.trim().toLowerCase() === subjName.toLowerCase());
      if (match) setSubjectId(match.subject.id);
    }
  }, []);

  useEffect(() => {
    void fetchUserExams();
    void fetchLogs(new Date());
  }, [fetchLogs, fetchUserExams]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const examIds = [...new Set(userExams.map((ue) => ue.exam_id).filter(Boolean) as string[])];
      if (!examIds.length) {
        setSubjectOptions([]);
        setChapters([]);
        return;
      }
      setLoadingSyllabus(true);
      const { data: subjRows, error: sErr } = await supabase
        .from('subjects')
        .select('*, exam:exams(name)')
        .in('exam_id', examIds)
        .order('sort_order', { ascending: true });
      if (sErr || cancelled) {
        if (!cancelled) setSubjectOptions([]);
        setLoadingSyllabus(false);
        return;
      }
      const list = (subjRows ?? []) as (Subject & { exam: { name: string } | { name: string }[] | null })[];
      const opts: SubjectOption[] = list.map((row) => {
        const ex = row.exam;
        const examName = Array.isArray(ex) ? (ex[0]?.name ?? '') : (ex?.name ?? '');
        return { subject: row, examId: row.exam_id ?? examIds[0], examName };
      });
      setSubjectOptions(opts);
      const subjIds = opts.map((o) => o.subject.id);
      if (!subjIds.length) {
        setChapters([]);
        setLoadingSyllabus(false);
        return;
      }
      const { data: chRows, error: cErr } = await supabase
        .from('chapters')
        .select('*')
        .in('subject_id', subjIds)
        .order('sort_order', { ascending: true });
      if (!cancelled) {
        if (cErr) setChapters([]);
        else setChapters(chRows ?? []);
      }
      setLoadingSyllabus(false);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [userExams]);

  useEffect(() => {
    if (prefillAppliedRef.current || !prefill || subjectOptions.length === 0) return;
    applyPrefill(prefill, subjectOptions);
    prefillAppliedRef.current = true;
  }, [applyPrefill, prefill, subjectOptions]);

  useEffect(() => {
    const chName = prefill?.chapter?.trim();
    if (!chName || !subjectId || chapters.length === 0) return;
    const subj = subjectOptions.find((o) => o.subject.id === subjectId)?.subject;
    if (!subj) return;
    const ch = chapters.find(
      (c) => c.subject_id === subj.id && c.name.trim().toLowerCase() === chName.toLowerCase(),
    );
    if (ch) setChapterId(ch.id);
  }, [chapters, prefill?.chapter, subjectId, subjectOptions]);

  useEffect(() => {
    if (subjectId && !selectedSubjectOpt) {
      setSubjectId(null);
      setChapterId(null);
    }
  }, [selectedSubjectOpt, subjectId]);

  useEffect(() => {
    if (!editingId) return;
    const log = todayLogs.find((l) => l.id === editingId);
    if (!log) return;
    setDateKey(log.date);
    setPickerDate(clampStudyDate(parseISO(`${log.date}T12:00:00`)));
    setTopic(log.topic ?? '');
    setNotes(log.notes ?? '');
    setQuality(log.quality_rating ?? 3);
    const match = subjectOptions.find((o) => o.subject.name.trim().toLowerCase() === log.subject.trim().toLowerCase());
    if (match) {
      setSubjectId(match.subject.id);
      if (log.chapter?.trim()) {
        const ch = chapters.find(
          (c) =>
            c.subject_id === match.subject.id && c.name.trim().toLowerCase() === log.chapter!.trim().toLowerCase(),
        );
        setChapterId(ch?.id ?? null);
      } else {
        setChapterId(null);
      }
    } else {
      setSubjectId(null);
      setChapterId(null);
    }
    const preset = DURATION_QUICK.find((q) => q.minutes === log.duration_minutes);
    if (preset) {
      setDurationMode('quick');
      setDurationMinutes(log.duration_minutes);
    } else {
      setDurationMode('custom');
      setCustomHours(Math.floor(log.duration_minutes / 60));
      setCustomMinutes(log.duration_minutes % 60);
    }
  }, [chapters, editingId, subjectOptions, todayLogs]);

  const onPickDate = (_: unknown, d?: Date) => {
    if (Platform.OS === 'android') setDatePickerOpen(false);
    if (!d) return;
    const clamped = clampStudyDate(d);
    setPickerDate(clamped);
    setDateKey(toDateKey(clamped));
  };

  const playSuccess = useCallback(() => {
    successScale.setValue(0);
    Animated.sequence([
      Animated.spring(successScale, { toValue: 1, friction: 6, tension: 120, useNativeDriver: true }),
      Animated.timing(successScale, { toValue: 0, duration: 280, delay: 420, useNativeDriver: true }),
    ]).start();
  }, [successScale]);

  const onSubmit = async () => {
    const uid = (await supabase.auth.getUser()).data.user?.id;
    if (!uid) {
      Toast.show({ type: 'error', text1: 'Sign in required' });
      return;
    }
    const subjName = selectedSubjectOpt?.subject.name.trim();
    if (!subjName) {
      Toast.show({ type: 'error', text1: 'Choose a subject' });
      return;
    }
    if (resolvedMinutes <= 0) {
      Toast.show({ type: 'error', text1: 'Set a duration' });
      return;
    }
    const examId = selectedSubjectOpt?.examId ?? selectedExamGlobal?.id ?? userExams[0]?.exam_id ?? null;
    const chapterName = selectedChapter?.name ?? null;

    if (editingId) {
      const r = await updateStudyLog(editingId, {
        date: dateKey,
        subject: subjName,
        chapter: chapterName,
        topic: topic.trim() || null,
        duration_minutes: resolvedMinutes,
        quality_rating: quality,
        notes: notes.trim() || null,
        exam_id: examId,
      });
      if (!r.success) {
        Toast.show({ type: 'error', text1: r.error });
        return;
      }
      playSuccess();
      Toast.show({ type: 'success', text1: 'Study log updated' });
      resetFormForNew();
      return;
    }

    const r = await logStudy({
      date: dateKey,
      subject: subjName,
      chapter: chapterName,
      topic: topic.trim() || null,
      duration_minutes: resolvedMinutes,
      quality_rating: quality,
      notes: notes.trim() || null,
      log_type: 'manual',
      exam_id: examId,
    });
    if (!r.success) {
      Toast.show({ type: 'error', text1: r.error });
      return;
    }
    playSuccess();
    Toast.show({ type: 'success', text1: 'Study session logged' });
    resetFormForNew();
  };

  const onDeleteLog = (log: StudyLog) => {
    Alert.alert('Delete session?', 'Remove this study log?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const r = await deleteStudyLog(log.id);
          if (!r.success) {
            Toast.show({ type: 'error', text1: r.error });
            return;
          }
          if (editingId === log.id) resetFormForNew();
          Toast.show({ type: 'success', text1: 'Log removed' });
        },
      },
    ]);
  };

  const openEdit = (log: StudyLog) => {
    setEditingId(log.id);
  };

  useLayoutEffect(() => {
    navigation.setOptions({
      title: editingId ? 'Edit study log' : 'Log study',
      headerRight: editingId
        ? () => (
            <Pressable
              onPress={() => {
                setEditingId(null);
                resetFormForNew();
              }}
              hitSlop={10}
            >
              <Text style={{ color: colors.primary, fontWeight: '600' }}>Cancel</Text>
            </Pressable>
          )
        : undefined,
    });
  }, [colors.primary, editingId, navigation, resetFormForNew]);

  const subjectLabel = selectedSubjectOpt
    ? selectedSubjectOpt.examName
      ? `${selectedSubjectOpt.subject.name} · ${selectedSubjectOpt.examName}`
      : selectedSubjectOpt.subject.name
    : 'Select subject';

  const chapterLabel = selectedChapter?.name ?? 'Chapter (optional)';

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing.xl * 2 + insets.bottom,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Session</Text>

        <Text style={[styles.label, { color: colors.textMuted }]}>Date</Text>
        <Pressable
          onPress={() => setDatePickerOpen(true)}
          style={[styles.selectRow, { borderColor: colors.border, backgroundColor: colors.card }]}
        >
          <Text style={{ color: colors.text, fontWeight: '600' }}>
            {format(parseISO(`${dateKey}T12:00:00`), 'EEE, d MMM yyyy')}
          </Text>
          <ChevronDown size={18} color={colors.textMuted} />
        </Pressable>
        {datePickerOpen ? (
          <DateTimePicker
            value={pickerDate}
            mode="date"
            display={Platform.OS === 'ios' ? 'spinner' : 'default'}
            minimumDate={minDate}
            maximumDate={todayStart}
            onChange={onPickDate}
          />
        ) : null}
        {Platform.OS === 'ios' && datePickerOpen ? (
          <Pressable onPress={() => setDatePickerOpen(false)} style={{ alignSelf: 'flex-end', marginTop: 8 }}>
            <Text style={{ color: colors.primary, fontWeight: '600' }}>Done</Text>
          </Pressable>
        ) : null}

        <Text style={[styles.label, { color: colors.textMuted, marginTop: spacing.md }]}>Subject</Text>
        {!loadingSyllabus && subjectOptions.length === 0 ? (
          <Text style={{ color: colors.textMuted, marginBottom: 8 }}>
            Add an exam in Home to load subjects for logging.
          </Text>
        ) : null}
        <Pressable
          onPress={() => (subjectOptions.length ? setSheet('subject') : null)}
          style={[styles.selectRow, { borderColor: colors.border, backgroundColor: colors.card }]}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            {selectedSubjectOpt ? (
              <View
                style={[
                  styles.dot,
                  { backgroundColor: selectedSubjectOpt.subject.color ?? subjectDotColor(selectedSubjectOpt.subject.name) },
                ]}
              />
            ) : null}
            <Text style={{ color: colors.text, fontWeight: '600', flex: 1 }} numberOfLines={1}>
              {subjectLabel}
            </Text>
          </View>
          <ChevronDown size={18} color={colors.textMuted} />
        </Pressable>

        <Text style={[styles.label, { color: colors.textMuted, marginTop: spacing.md }]}>Chapter</Text>
        <Pressable
          onPress={() => (selectedSubjectOpt ? setSheet('chapter') : null)}
          style={[
            styles.selectRow,
            {
              borderColor: colors.border,
              backgroundColor: colors.card,
              opacity: selectedSubjectOpt ? 1 : 0.45,
            },
          ]}
        >
          <Text style={{ color: colors.text, fontWeight: '600' }} numberOfLines={1}>
            {chapterLabel}
          </Text>
          <ChevronDown size={18} color={colors.textMuted} />
        </Pressable>

        <Text style={[styles.label, { color: colors.textMuted, marginTop: spacing.md }]}>Topic (optional)</Text>
        <TextInput
          value={topic}
          onChangeText={setTopic}
          placeholder="e.g. kinematics problems"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            { borderColor: colors.border, backgroundColor: colors.card, color: colors.text },
          ]}
        />

        <Text style={[styles.label, { color: colors.textMuted, marginTop: spacing.md }]}>Duration</Text>
        <View style={styles.quickRow}>
          {DURATION_QUICK.map((q) => {
            const active = durationMode === 'quick' && durationMinutes === q.minutes;
            return (
              <Pressable
                key={q.label}
                onPress={() => {
                  setDurationMode('quick');
                  setDurationMinutes(q.minutes);
                }}
                style={[
                  styles.quickChip,
                  {
                    borderColor: active ? colors.primary : colors.border,
                    backgroundColor: active ? `${colors.primary}22` : colors.card,
                  },
                ]}
              >
                <Text style={{ color: colors.text, fontWeight: '700', fontSize: 13 }}>{q.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Pressable
          onPress={() => setDurationMode('custom')}
          style={{ marginTop: 10 }}
        >
          <Text style={{ color: durationMode === 'custom' ? colors.primary : colors.textMuted, fontWeight: '600' }}>
            Custom duration
          </Text>
        </Pressable>
        {durationMode === 'custom' ? (
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 10 }}>
            <Pressable
              onPress={() => setSheet('hour')}
              style={[styles.selectRow, { borderColor: colors.border, backgroundColor: colors.card, flex: 1 }]}
            >
              <Text style={{ color: colors.text, fontWeight: '600' }}>{customHours} h</Text>
              <ChevronDown size={18} color={colors.textMuted} />
            </Pressable>
            <Pressable
              onPress={() => setSheet('minute')}
              style={[styles.selectRow, { borderColor: colors.border, backgroundColor: colors.card, flex: 1 }]}
            >
              <Text style={{ color: colors.text, fontWeight: '600' }}>{customMinutes} min</Text>
              <ChevronDown size={18} color={colors.textMuted} />
            </Pressable>
          </View>
        ) : null}

        <Text style={[styles.label, { color: colors.textMuted, marginTop: spacing.md }]}>How well did you understand?</Text>
        <View style={styles.starRow}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} onPress={() => setQuality(n)} hitSlop={6}>
              <Star
                size={28}
                color={n <= quality ? '#FFB800' : colors.border}
                fill={n <= quality ? '#FFB800' : 'transparent'}
              />
            </Pressable>
          ))}
        </View>
        <Text style={[styles.qualityHint, { color: colors.textMuted }]}>{QUALITY_LABELS[quality]}</Text>

        <Text style={[styles.label, { color: colors.textMuted, marginTop: spacing.md }]}>Notes (optional)</Text>
        <TextInput
          value={notes}
          onChangeText={setNotes}
          placeholder="Key learnings, doubts, etc."
          placeholderTextColor={colors.textMuted}
          multiline
          style={[
            styles.input,
            styles.textArea,
            { borderColor: colors.border, backgroundColor: colors.card, color: colors.text },
          ]}
        />

        <View style={{ alignItems: 'center', marginTop: spacing.lg, minHeight: 56, justifyContent: 'center' }}>
          <Animated.View
            style={{
              position: 'absolute',
              transform: [{ scale: successScale.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }],
              opacity: successScale,
            }}
          >
            <View style={[styles.successBubble, { backgroundColor: colors.success }]}>
              <Check size={32} color="#FFFFFF" strokeWidth={3} />
            </View>
          </Animated.View>
          <Pressable
            onPress={() => void onSubmit()}
            disabled={mutating || loadingSyllabus}
            style={[
              styles.primaryBtn,
              { backgroundColor: colors.primary, opacity: mutating || loadingSyllabus ? 0.6 : 1 },
            ]}
          >
            {mutating ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryBtnLabel}>{editingId ? 'Update session' : 'Log Study Session'}</Text>
            )}
          </Pressable>
        </View>

        <Text style={[styles.sectionTitle, { color: colors.text, marginTop: spacing.xl }]}>Today's Study Log</Text>
        {todayLogs.length === 0 ? (
          <Text style={{ color: colors.textMuted, marginTop: 8 }}>No sessions logged today yet.</Text>
        ) : (
          <View style={{ marginTop: 12, gap: 8 }}>
            {todayLogs.map((log) => (
              <Swipeable
                key={log.id}
                overshootRight={false}
                renderRightActions={() => (
                  <Pressable
                    onPress={() => onDeleteLog(log)}
                    style={[styles.swipeDelete, { backgroundColor: '#FF3D3D' }]}
                  >
                    <Trash2 size={22} color="#FFFFFF" />
                  </Pressable>
                )}
              >
                <Pressable
                  onPress={() => openEdit(log)}
                  style={[styles.logRow, { backgroundColor: colors.card, borderColor: colors.border }]}
                >
                  <View style={[styles.dot, { backgroundColor: subjectDotColor(log.subject) }]} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontWeight: '700' }} numberOfLines={1}>
                      {log.subject}
                    </Text>
                    <Text style={{ color: colors.textMuted, fontSize: 13 }} numberOfLines={1}>
                      {log.chapter ?? '—'}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={{ color: colors.text, fontWeight: '600' }}>{formatDur(log.duration_minutes)}</Text>
                    <View style={{ flexDirection: 'row', marginTop: 4 }}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star
                          key={n}
                          size={12}
                          color={log.quality_rating != null && n <= log.quality_rating ? '#FFB800' : colors.border}
                          fill={log.quality_rating != null && n <= log.quality_rating ? '#FFB800' : 'transparent'}
                        />
                      ))}
                    </View>
                  </View>
                </Pressable>
              </Swipeable>
            ))}
          </View>
        )}
      </ScrollView>

      <Modal visible={sheet !== null} transparent animationType="fade">
        <Pressable style={styles.modalBackdrop} onPress={() => setSheet(null)} />
        <View style={[styles.sheet, { backgroundColor: colors.card, paddingBottom: insets.bottom + spacing.md }]}>
          <Text style={[styles.sheetTitle, { color: colors.text }]}>
            {sheet === 'subject' ? 'Subject' : sheet === 'chapter' ? 'Chapter' : sheet === 'hour' ? 'Hours' : 'Minutes'}
          </Text>
          <ScrollView style={{ maxHeight: 320 }}>
            {sheet === 'subject'
              ? subjectOptions.map((o) => (
                  <Pressable
                    key={o.subject.id}
                    onPress={() => {
                      setSubjectId(o.subject.id);
                      setChapterId(null);
                      setSheet(null);
                    }}
                    style={styles.sheetRow}
                  >
                    <View style={[styles.dot, { backgroundColor: o.subject.color ?? subjectDotColor(o.subject.name) }]} />
                    <Text style={{ color: colors.text, flex: 1 }}>
                      {o.subject.name}
                      {o.examName ? ` · ${o.examName}` : ''}
                    </Text>
                  </Pressable>
                ))
              : null}
            {sheet === 'chapter' ? (
              <>
                <Pressable
                  onPress={() => {
                    setChapterId(null);
                    setSheet(null);
                  }}
                  style={styles.sheetRow}
                >
                  <Text style={{ color: colors.textMuted }}>None</Text>
                </Pressable>
                {chaptersForSubject.map((c) => (
                  <Pressable
                    key={c.id}
                    onPress={() => {
                      setChapterId(c.id);
                      setSheet(null);
                    }}
                    style={styles.sheetRow}
                  >
                    <Text style={{ color: colors.text }}>{c.name}</Text>
                  </Pressable>
                ))}
              </>
            ) : null}
            {sheet === 'hour'
              ? HOUR_OPTS.map((h) => (
                  <Pressable
                    key={h}
                    onPress={() => {
                      setCustomHours(h);
                      setSheet(null);
                    }}
                    style={styles.sheetRow}
                  >
                    <Text style={{ color: colors.text }}>{h} hours</Text>
                  </Pressable>
                ))
              : null}
            {sheet === 'minute'
              ? MINUTE_OPTS.map((m) => (
                  <Pressable
                    key={m}
                    onPress={() => {
                      setCustomMinutes(m);
                      setSheet(null);
                    }}
                    style={styles.sheetRow}
                  >
                    <Text style={{ color: colors.text }}>{m} min</Text>
                  </Pressable>
                ))
              : null}
          </ScrollView>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  sectionTitle: { fontSize: 18, fontWeight: '800', marginBottom: 8 },
  label: { fontSize: 12, fontWeight: '600', marginBottom: 6, textTransform: 'uppercase', letterSpacing: 0.6 },
  selectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  textArea: { minHeight: 96, textAlignVertical: 'top' },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  quickChip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  starRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  qualityHint: { marginTop: 8, fontSize: 14, fontWeight: '600' },
  primaryBtn: {
    width: '100%',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnLabel: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  successBubble: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  swipeDelete: {
    justifyContent: 'center',
    alignItems: 'center',
    width: 72,
    borderRadius: 14,
    marginLeft: 8,
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheet: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 40,
    borderRadius: 16,
    padding: 16,
    maxHeight: '70%',
  },
  sheetTitle: { fontSize: 17, fontWeight: '800', marginBottom: 12 },
  sheetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(128,128,128,0.25)',
  },
});
