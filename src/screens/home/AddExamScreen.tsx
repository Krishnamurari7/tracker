import DateTimePicker from '@react-native-community/datetimepicker';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { supabase } from '@/lib/supabase';
import type { HomeStackParamList } from '@/navigation/types';
import { useAuthStore } from '@/stores/authStore';
import { useCustomSyllabusStore } from '@/stores/customSyllabusStore';
import { useExamStore } from '@/stores/examStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { Exam } from '@/types/database.types';

const FREE_EXAM_LIMIT = 3;
const CATEGORY_OPTIONS = ['All', 'Engineering', 'Medical', 'Govt', 'MBA', 'Tech/PG', 'Board Exams'] as const;
const CUSTOM_CATEGORIES = ['Engineering', 'Medical', 'Govt', 'MBA', 'Tech/PG', 'Board Exams'] as const;

type CategoryOption = (typeof CATEGORY_OPTIONS)[number];
type CustomCategory = (typeof CUSTOM_CATEGORIES)[number];
type DatePickerContext = 'selected_exam' | 'custom_exam';

const CATEGORY_ALIASES: Record<Exclude<CategoryOption, 'All'>, string[]> = {
  Engineering: ['engineering', 'engg'],
  Medical: ['medical'],
  Govt: ['government', 'govt', 'civil services', 'ssc', 'upsc'],
  MBA: ['mba', 'management'],
  'Tech/PG': ['tech', 'pg', 'post graduate', 'gate'],
  'Board Exams': ['board exams', 'board', 'cbse', 'icse', 'state board'],
};

function normalize(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

function toDateOnly(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseExamDate(examDate: string | null): Date | null {
  if (!examDate) return null;
  const parsed = new Date(examDate);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function examDateRankMs(exam: Exam): number | null {
  const parsed = parseExamDate(exam.exam_date);
  if (!parsed) return null;
  parsed.setHours(0, 0, 0, 0);
  return parsed.getTime();
}

function sortExamsByNearestDate(list: Exam[]): Exam[] {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayMs = today.getTime();

  return [...list].sort((a, b) => {
    const aMs = examDateRankMs(a);
    const bMs = examDateRankMs(b);

    if (aMs == null && bMs == null) return a.name.localeCompare(b.name);
    if (aMs == null) return 1;
    if (bMs == null) return -1;

    const aDaysLeft = Math.max(0, Math.floor((aMs - todayMs) / (24 * 60 * 60 * 1000)));
    const bDaysLeft = Math.max(0, Math.floor((bMs - todayMs) / (24 * 60 * 60 * 1000)));
    if (aDaysLeft !== bDaysLeft) return aDaysLeft - bDaysLeft;
    if (aMs !== bMs) return aMs - bMs;
    return a.name.localeCompare(b.name);
  });
}

function getTomorrowStart(): Date {
  const today = new Date();
  return new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
}

function isFutureDate(date: Date): boolean {
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const selectedStart = new Date(date);
  selectedStart.setHours(0, 0, 0, 0);
  return selectedStart.getTime() > todayStart.getTime();
}

function formatDateLabel(value: Date | string | null | undefined): string {
  if (!value) return 'No date selected';
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return 'No date selected';
  return parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function matchesCategory(exam: Exam, selected: CategoryOption): boolean {
  if (selected === 'All') return true;
  const categoryValue = normalize(exam.category);
  return CATEGORY_ALIASES[selected].some((alias) => categoryValue.includes(alias));
}

function PriorityStars({
  value,
  onChange,
  colors,
}: {
  value: number;
  onChange: (value: number) => void;
  colors: ReturnType<typeof useAppTheme>['colors'];
}) {
  return (
    <View style={styles.starRow}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Pressable key={star} onPress={() => onChange(star)} hitSlop={8}>
          <Text style={{ fontSize: 26, color: star <= value ? '#FBBF24' : colors.border }}>{star <= value ? '★' : '☆'}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export function AddExamScreen() {
  const { colors, spacing, typography } = useAppTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<HomeStackParamList, 'AddExam'>>();
  const user = useAuthStore((s) => s.user);
  const userExams = useExamStore((s) => s.userExams);
  const fetchUserExams = useExamStore((s) => s.fetchUserExams);
  const setExamSyllabusFromText = useCustomSyllabusStore((s) => s.setExamSyllabusFromText);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [allExams, setAllExams] = useState<Exam[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CategoryOption>('All');
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [targetScoreInput, setTargetScoreInput] = useState('');
  const [priority, setPriority] = useState(3);

  const [customVisible, setCustomVisible] = useState(false);
  const [customExamName, setCustomExamName] = useState('');
  const [customExamDate, setCustomExamDate] = useState<Date | null>(null);
  const [customCategory, setCustomCategory] = useState<CustomCategory>('Engineering');
  const [customSyllabusText, setCustomSyllabusText] = useState('');

  const [datePickerVisible, setDatePickerVisible] = useState(false);
  const [datePickerContext, setDatePickerContext] = useState<DatePickerContext>('selected_exam');
  const [pickerValue, setPickerValue] = useState(getTomorrowStart());

  const isFreePlan = (user?.plan ?? 'free') === 'free';

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      const { data, error } = await supabase.from('exams').select('*').eq('is_active', true).order('name');
      if (!active) return;
      if (error) {
        Toast.show({ type: 'error', text1: 'Unable to load exams', text2: error.message });
      } else {
        setAllExams(sortExamsByNearestDate(data ?? []));
      }
      setLoading(false);
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const filteredExams = useMemo(() => {
    const query = normalize(searchQuery);
    return allExams
      .filter((exam) => {
      if (!matchesCategory(exam, selectedCategory)) return false;
      if (!query) return true;
      const searchable = [exam.name, exam.name_hindi, exam.conducting_body, exam.category].map(normalize).join(' ');
      return searchable.includes(query);
      })
      .sort((a, b) => {
        const aMs = examDateRankMs(a);
        const bMs = examDateRankMs(b);
        if (aMs == null && bMs == null) return a.name.localeCompare(b.name);
        if (aMs == null) return 1;
        if (bMs == null) return -1;
        return aMs - bMs;
      });
  }, [allExams, searchQuery, selectedCategory]);

  const suggestions = useMemo(() => {
    if (!normalize(searchQuery)) return [];
    return filteredExams.slice(0, 6);
  }, [filteredExams, searchQuery]);

  const canAddMore = useMemo(() => {
    if (!isFreePlan) return true;
    return userExams.length < FREE_EXAM_LIMIT;
  }, [isFreePlan, userExams.length]);

  const selectedExamDefaultDate = useMemo(() => parseExamDate(selectedExam?.exam_date ?? null), [selectedExam?.exam_date]);

  const hasDuplicateExamId = (examId: string) => userExams.some((row) => row.exam_id === examId);

  const hasDuplicateCustomName = (name: string) => {
    const normalized = normalize(name);
    return userExams.some((row) => normalize(row.exam?.name).replace(/\s+/g, ' ') === normalized.replace(/\s+/g, ' '));
  };

  const promptUpgrade = () => {
    Alert.alert('Free plan limit reached', 'Free users can add up to 3 exams. Upgrade to add unlimited exams.', [
      { text: 'Not now', style: 'cancel' },
      {
        text: 'Upgrade',
        onPress: () => {
          const rootNav = navigation.getParent()?.getParent() as { navigate?: (name: string) => void } | undefined;
          rootNav?.navigate?.('PremiumUpgradeModal');
        },
      },
    ]);
  };

  const openDatePicker = (context: DatePickerContext, initialDate: Date) => {
    setDatePickerContext(context);
    setPickerValue(initialDate);
    setDatePickerVisible(true);
  };

  const onPickExam = (exam: Exam) => {
    if (!canAddMore) {
      promptUpgrade();
      return;
    }
    if (hasDuplicateExamId(exam.id)) {
      Toast.show({ type: 'info', text1: 'Exam already added', text2: 'This exam is already in your countdown list.' });
      return;
    }

    setSelectedExam(exam);
    setSelectedDate(null);
    setTargetScoreInput('');
    setPriority(3);
    setSheetVisible(true);
  };

  const onConfirmAddExam = async () => {
    if (!selectedExam || saving) return;
    if (!canAddMore) {
      promptUpgrade();
      return;
    }
    if (hasDuplicateExamId(selectedExam.id)) {
      Toast.show({ type: 'error', text1: 'Duplicate exam', text2: 'You already added this exam.' });
      return;
    }
    if (!selectedDate) {
      Toast.show({ type: 'error', text1: 'Exam date required', text2: 'Please choose your exam date first.' });
      return;
    }
    if (!isFutureDate(selectedDate)) {
      Toast.show({ type: 'error', text1: 'Invalid exam date', text2: 'Please select a future date.' });
      return;
    }

    const parsedTarget = targetScoreInput.trim() ? Number(targetScoreInput.trim()) : null;
    if (parsedTarget !== null && (!Number.isFinite(parsedTarget) || parsedTarget <= 0)) {
      Toast.show({ type: 'error', text1: 'Invalid target score', text2: 'Target score must be a positive number.' });
      return;
    }

    const uid = user?.id;
    if (!uid) {
      Toast.show({ type: 'error', text1: 'Sign in required', text2: 'Please sign in to add an exam.' });
      return;
    }

    const officialDate = parseExamDate(selectedExam.exam_date);
    const isUsingOfficialDate = officialDate ? toDateOnly(officialDate) === toDateOnly(selectedDate) : false;

    setSaving(true);
    const { error } = await supabase.from('user_exams').insert({
      user_id: uid,
      exam_id: selectedExam.id,
      target_score: parsedTarget,
      priority,
      custom_exam_date: isUsingOfficialDate ? null : toDateOnly(selectedDate),
    });
    setSaving(false);

    if (error) {
      Toast.show({ type: 'error', text1: 'Could not add exam', text2: error.message });
      return;
    }

    await fetchUserExams();
    setSheetVisible(false);
    Toast.show({ type: 'success', text1: 'Exam added', text2: 'Countdown cards refreshed.' });
    navigation.navigate('Home');
  };

  const onSubmitCustomExam = async () => {
    if (saving) return;
    const name = customExamName.trim();
    if (!name) {
      Toast.show({ type: 'error', text1: 'Exam name required' });
      return;
    }
    if (!customExamDate) {
      Toast.show({ type: 'error', text1: 'Exam date required', text2: 'Please choose your exam date.' });
      return;
    }
    if (!isFutureDate(customExamDate)) {
      Toast.show({ type: 'error', text1: 'Invalid exam date', text2: 'Please select a future date.' });
      return;
    }
    if (!canAddMore) {
      promptUpgrade();
      return;
    }
    if (hasDuplicateCustomName(name)) {
      Toast.show({ type: 'error', text1: 'Duplicate exam', text2: 'An exam with this name already exists in your list.' });
      return;
    }

    const uid = user?.id;
    if (!uid) {
      Toast.show({ type: 'error', text1: 'Sign in required', text2: 'Please sign in to add a custom exam.' });
      return;
    }

    setSaving(true);
    const customExamInsert = await supabase
      .from('exams')
      .insert({
        name,
        category: customCategory,
        conducting_body: 'Custom',
        exam_date: customExamDate.toISOString(),
        date_status: 'confirmed',
        is_active: false,
      })
      .select('id')
      .single();

    if (customExamInsert.error || !customExamInsert.data?.id) {
      setSaving(false);
      Toast.show({ type: 'error', text1: 'Could not create custom exam', text2: customExamInsert.error?.message ?? 'Try again' });
      return;
    }

    const userExamInsert = await supabase.from('user_exams').insert({
      user_id: uid,
      exam_id: customExamInsert.data.id,
      custom_exam_date: toDateOnly(customExamDate),
      priority: 3,
    });

    setSaving(false);
    if (userExamInsert.error) {
      Toast.show({ type: 'error', text1: 'Could not save custom exam', text2: userExamInsert.error.message });
      return;
    }

    await fetchUserExams();
    setExamSyllabusFromText(customExamInsert.data.id, customSyllabusText);
    setCustomVisible(false);
    setCustomExamName('');
    setCustomExamDate(null);
    setCustomSyllabusText('');
    Toast.show({ type: 'success', text1: 'Custom exam added' });
    navigation.navigate('Home');
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.md }}>
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search exams..."
          placeholderTextColor={colors.textMuted}
          style={[
            styles.searchInput,
            {
              borderColor: colors.border,
              backgroundColor: colors.card,
              color: colors.text,
              fontSize: typography.size.md,
            },
          ]}
        />

        {suggestions.length > 0 ? (
          <View style={[styles.suggestBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
            {suggestions.map((exam) => (
              <Pressable key={exam.id} style={styles.suggestItem} onPress={() => onPickExam(exam)}>
                <Text style={{ color: colors.text, fontWeight: '600' }}>{exam.name}</Text>
                <Text style={{ color: colors.textMuted, fontSize: typography.size.sm }}>{exam.category}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.md }}>
          {CATEGORY_OPTIONS.map((category) => {
            const active = selectedCategory === category;
            return (
              <Pressable
                key={category}
                onPress={() => setSelectedCategory(category)}
                style={[
                  styles.categoryChip,
                  {
                    borderColor: active ? colors.primary : colors.border,
                    backgroundColor: active ? colors.primary : colors.card,
                  },
                ]}
              >
                <Text style={{ color: active ? '#FFFFFF' : colors.text, fontWeight: '700' }}>{category}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <View style={styles.listArea}>
        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : (
          <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 120 + insets.bottom, gap: spacing.sm }}>
            {filteredExams.map((exam) => (
              <Pressable
                key={exam.id}
                onPress={() => onPickExam(exam)}
                style={[
                  styles.examCard,
                  {
                    borderColor: colors.border,
                    backgroundColor: colors.card,
                  },
                ]}
              >
                <Text style={{ color: colors.text, fontSize: typography.size.md, fontWeight: '700' }}>{exam.name}</Text>
                <Text style={{ color: colors.textMuted, marginTop: 4 }}>{exam.conducting_body ?? 'Conducting body TBA'}</Text>
                <View style={styles.rowBetween}>
                  <Text style={{ color: colors.textMuted, fontSize: typography.size.sm }}>{formatDateLabel(exam.exam_date)}</Text>
                  <View style={[styles.badge, { backgroundColor: colors.background }]}>
                    <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, fontWeight: '700' }}>{exam.category}</Text>
                  </View>
                </View>
              </Pressable>
            ))}

            {!filteredExams.length ? (
              <Text style={{ color: colors.textMuted, textAlign: 'center', marginTop: spacing.xl }}>No exams match this search/filter.</Text>
            ) : null}

            <Pressable onPress={() => setCustomVisible(true)} style={{ marginTop: spacing.sm }}>
              <Text style={{ color: colors.primary, textAlign: 'center', fontWeight: '700' }}>Can&apos;t find your exam?</Text>
            </Pressable>
          </ScrollView>
        )}
      </View>

      <Modal visible={sheetVisible} transparent animationType="slide" onRequestClose={() => setSheetVisible(false)}>
        <Pressable style={styles.backdrop} onPress={() => setSheetVisible(false)}>
          <Pressable
            onPress={(event) => event.stopPropagation()}
            style={[
              styles.bottomSheet,
              {
                backgroundColor: colors.card,
                paddingBottom: Math.max(insets.bottom, spacing.lg),
                paddingHorizontal: spacing.lg,
              },
            ]}
          >
            <Text style={{ color: colors.text, fontSize: typography.size.lg, fontWeight: '800' }}>{selectedExam?.name}</Text>
            <Text style={{ color: colors.textMuted, marginTop: 4 }}>{selectedExam?.conducting_body ?? 'Conducting body TBA'}</Text>

            <View style={{ marginTop: spacing.md }}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>Exam Date</Text>
              <Text style={{ color: colors.textMuted, marginTop: 4 }}>{formatDateLabel(selectedDate)}</Text>
              {selectedExamDefaultDate ? (
                <Text style={{ color: colors.textMuted, marginTop: spacing.xs, fontSize: typography.size.sm }}>
                  Official date: {formatDateLabel(selectedExamDefaultDate)}
                </Text>
              ) : null}
              <Pressable
                style={[styles.inlineButton, { borderColor: colors.primary, marginTop: spacing.sm }]}
                onPress={() => openDatePicker('selected_exam', selectedDate ?? selectedExamDefaultDate ?? getTomorrowStart())}
              >
                <Text style={{ color: colors.primary, fontWeight: '700' }}>Choose date</Text>
              </Pressable>
            </View>

            <View style={{ marginTop: spacing.md }}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>Target Score (optional)</Text>
              <TextInput
                value={targetScoreInput}
                onChangeText={setTargetScoreInput}
                keyboardType="numeric"
                placeholder="e.g. 720"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  {
                    marginTop: spacing.xs,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />
            </View>

            <View style={{ marginTop: spacing.md }}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>Priority</Text>
              <PriorityStars value={priority} onChange={setPriority} colors={colors} />
            </View>

            <Pressable
              disabled={saving}
              onPress={() => void onConfirmAddExam()}
              style={({ pressed }) => [
                styles.addButton,
                {
                  marginTop: spacing.lg,
                  backgroundColor: colors.primary,
                  opacity: saving ? 0.5 : pressed ? 0.85 : 1,
                },
              ]}
            >
              {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.addButtonText}>Add Exam</Text>}
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={customVisible} transparent animationType="slide" onRequestClose={() => setCustomVisible(false)}>
        <Pressable style={styles.backdrop} onPress={() => setCustomVisible(false)}>
          <Pressable
            onPress={(event) => event.stopPropagation()}
            style={[
              styles.bottomSheet,
              {
                backgroundColor: colors.card,
                paddingBottom: Math.max(insets.bottom, spacing.lg),
                paddingHorizontal: spacing.lg,
              },
            ]}
          >
            <Text style={{ color: colors.text, fontSize: typography.size.lg, fontWeight: '800' }}>Add Custom Exam</Text>

            <Text style={{ color: colors.text, fontWeight: '700', marginTop: spacing.md }}>Exam Name</Text>
            <TextInput
              value={customExamName}
              onChangeText={setCustomExamName}
              placeholder="Enter exam name"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                {
                  borderColor: colors.border,
                  color: colors.text,
                  marginTop: spacing.xs,
                },
              ]}
            />

            <Text style={{ color: colors.text, fontWeight: '700', marginTop: spacing.md }}>Date</Text>
            <Pressable
              style={[styles.input, styles.rowBetween, { borderColor: colors.border, marginTop: spacing.xs }]}
              onPress={() => openDatePicker('custom_exam', customExamDate ?? getTomorrowStart())}
            >
              <Text style={{ color: colors.text }}>{formatDateLabel(customExamDate)}</Text>
              <Text style={{ color: colors.primary, fontWeight: '700' }}>{customExamDate ? 'Change' : 'Select'}</Text>
            </Pressable>

            <Text style={{ color: colors.text, fontWeight: '700', marginTop: spacing.md }}>Category</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingTop: spacing.xs }}>
              {CUSTOM_CATEGORIES.map((category) => {
                const active = category === customCategory;
                return (
                  <Pressable
                    key={category}
                    onPress={() => setCustomCategory(category)}
                    style={[
                      styles.categoryChip,
                      {
                        borderColor: active ? colors.primary : colors.border,
                        backgroundColor: active ? colors.primary : colors.background,
                      },
                    ]}
                  >
                    <Text style={{ color: active ? '#FFFFFF' : colors.text, fontWeight: '700' }}>{category}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={{ color: colors.text, fontWeight: '700', marginTop: spacing.md }}>Syllabus (optional)</Text>
            <TextInput
              value={customSyllabusText}
              onChangeText={setCustomSyllabusText}
              placeholder={'One line per subject.\nExample:\nPhysics: Mechanics, Optics\nChemistry: Organic, Inorganic'}
              placeholderTextColor={colors.textMuted}
              multiline
              textAlignVertical="top"
              style={[
                styles.input,
                styles.multilineInput,
                {
                  borderColor: colors.border,
                  color: colors.text,
                  marginTop: spacing.xs,
                },
              ]}
            />

            <Pressable
              disabled={saving}
              onPress={() => void onSubmitCustomExam()}
              style={({ pressed }) => [
                styles.addButton,
                {
                  marginTop: spacing.lg,
                  backgroundColor: colors.primary,
                  opacity: saving ? 0.5 : pressed ? 0.85 : 1,
                },
              ]}
            >
              {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.addButtonText}>Add Exam</Text>}
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {datePickerVisible ? (
        <DateTimePicker
          value={pickerValue}
          mode="date"
          minimumDate={getTomorrowStart()}
          display={Platform.OS === 'ios' ? 'inline' : 'default'}
          onChange={(_, nextDate) => {
            if (nextDate) {
              if (datePickerContext === 'selected_exam') {
                setSelectedDate(nextDate);
              } else {
                setCustomExamDate(nextDate);
              }
              setPickerValue(nextDate);
            }
            if (Platform.OS !== 'ios') {
              setDatePickerVisible(false);
            }
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  listArea: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  searchInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 12 : 9,
  },
  suggestBox: {
    marginTop: 6,
    borderWidth: 1,
    borderRadius: 12,
    overflow: 'hidden',
  },
  suggestItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
  categoryChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  examCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  badge: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.4)',
  },
  bottomSheet: {
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingTop: 16,
    maxHeight: '80%',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 12 : 9,
  },
  multilineInput: {
    minHeight: 110,
  },
  starRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  addButton: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 15,
  },
  inlineButton: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
});
