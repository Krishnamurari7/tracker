import DateTimePicker from '@react-native-community/datetimepicker';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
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
import type { AuthStackParamList } from '@/navigation/types';
import { useAuthStore } from '@/stores/authStore';
import { useCustomSyllabusStore } from '@/stores/customSyllabusStore';
import type { Exam, TablesInsert } from '@/types/database.types';
import { useAppTheme } from '@/theme/ThemeProvider';

const SETUP_TOTAL_STEPS = 3;
const SETUP_CURRENT_STEP = 2;
const FREE_EXAM_LIMIT = 3;
const CATEGORY_OPTIONS = [
  'All',
  'Engineering',
  'Medical',
  'Government',
  'MBA',
  'Tech/PG',
  'Board Exams',
] as const;

type CategoryOption = (typeof CATEGORY_OPTIONS)[number];

const CATEGORY_ALIASES: Record<Exclude<CategoryOption, 'All'>, string[]> = {
  Engineering: ['engineering', 'engg'],
  Medical: ['medical'],
  Government: ['government', 'govt', 'civil services'],
  MBA: ['mba', 'management'],
  'Tech/PG': ['tech', 'pg', 'post graduate'],
  'Board Exams': ['board exams', 'board'],
};

function normalizeValue(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

function normalizeDateForDb(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatDateLabel(value: string | null): string {
  if (!value) return 'Date TBA';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return 'Date TBA';
  return parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatDateLabelFromDate(value: Date): string {
  return value.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

function matchesCategory(examCategory: string, selectedCategory: CategoryOption): boolean {
  if (selectedCategory === 'All') return true;
  const normalized = normalizeValue(examCategory);
  return CATEGORY_ALIASES[selectedCategory].some((alias) => normalized.includes(alias));
}

export function ExamSelectionScreen() {
  const { colors, spacing, typography } = useAppTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<AuthStackParamList>>();
  const user = useAuthStore((s) => s.user);
  const session = useAuthStore((s) => s.session);
  const setExamSyllabusFromText = useCustomSyllabusStore((s) => s.setExamSyllabusFromText);

  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [exams, setExams] = useState<Exam[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CategoryOption>('All');
  const [selectedExamIds, setSelectedExamIds] = useState<string[]>([]);
  const [customDateByExamId, setCustomDateByExamId] = useState<Record<string, Date>>({});
  const [datePickerExamId, setDatePickerExamId] = useState<string | null>(null);
  const [pickerValue, setPickerValue] = useState(new Date());
  const [examDatePickerVisible, setExamDatePickerVisible] = useState(false);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customExamName, setCustomExamName] = useState('');
  const [customExamCategory, setCustomExamCategory] = useState<CategoryOption>('All');
  const [customExamDate, setCustomExamDate] = useState<Date | null>(null);
  const [customSyllabusText, setCustomSyllabusText] = useState('');
  const [customDatePickerVisible, setCustomDatePickerVisible] = useState(false);
  const [customExamSaving, setCustomExamSaving] = useState(false);

  const isFreePlan = (user?.plan ?? 'free') === 'free';

  const examsById = useMemo(() => {
    return new Map(exams.map((exam) => [exam.id, exam]));
  }, [exams]);

  const selectedExams = useMemo(() => {
    return selectedExamIds.map((id) => examsById.get(id)).filter((item): item is Exam => Boolean(item));
  }, [selectedExamIds, examsById]);

  const filteredExams = useMemo(() => {
    const query = normalizeValue(searchQuery);
    return exams.filter((exam) => {
      const categoryMatch = matchesCategory(exam.category, selectedCategory);
      if (!categoryMatch) return false;
      if (!query) return true;
      return normalizeValue(exam.name).includes(query) || normalizeValue(exam.name_hindi).includes(query);
    });
  }, [exams, searchQuery, selectedCategory]);

  const examNeedingDate = useMemo(() => {
    if (!datePickerExamId) return null;
    return examsById.get(datePickerExamId) ?? null;
  }, [datePickerExamId, examsById]);

  useEffect(() => {
    let isMounted = true;
    const loadExams = async () => {
      setIsLoading(true);
      const { data, error } = await supabase.from('exams').select('*').eq('is_active', true).order('name');
      if (!isMounted) return;
      if (error) {
        Toast.show({ type: 'error', text1: 'Could not load exams', text2: error.message });
      } else {
        setExams(data ?? []);
      }
      setIsLoading(false);
    };
    void loadExams();
    return () => {
      isMounted = false;
    };
  }, []);

  const requestCustomDate = (exam: Exam) => {
    const defaultDate =
      customDateByExamId[exam.id] ??
      (exam.exam_date ? new Date(exam.exam_date) : new Date());
    setPickerValue(Number.isNaN(defaultDate.getTime()) ? new Date() : defaultDate);
    setDatePickerExamId(exam.id);
    if (Platform.OS === 'android') {
      setExamDatePickerVisible(true);
    }
  };

  const toggleExamSelection = (exam: Exam) => {
    const isSelected = selectedExamIds.includes(exam.id);

    if (isSelected) {
      setSelectedExamIds((prev) => prev.filter((id) => id !== exam.id));
      setCustomDateByExamId((prev) => {
        const { [exam.id]: removed, ...rest } = prev;
        return rest;
      });
      return;
    }

    if (isFreePlan && selectedExamIds.length >= FREE_EXAM_LIMIT) {
      Toast.show({
        type: 'info',
        text1: 'Free plan limit reached',
        text2: 'Upgrade for unlimited exam selections',
      });
      return;
    }

    setSelectedExamIds((prev) => [...prev, exam.id]);
    if (!exam.exam_date) {
      requestCustomDate(exam);
    }
  };

  const onContinue = async () => {
    if (selectedExamIds.length === 0 || isSubmitting) return;

    const missingDateExam = selectedExams.find((exam) => !exam.exam_date && !customDateByExamId[exam.id]);
    if (missingDateExam) {
      Toast.show({
        type: 'info',
        text1: `Set custom date for ${missingDateExam.name}`,
        text2: 'Official date is not available yet',
      });
      requestCustomDate(missingDateExam);
      return;
    }

    const userId = session?.user?.id;
    if (!userId) {
      Toast.show({ type: 'error', text1: 'User session missing', text2: 'Please log in again.' });
      return;
    }

    setIsSubmitting(true);
    try {
      const rows: TablesInsert<'user_exams'>[] = [];
      selectedExamIds.forEach((examId, index) => {
        const exam = examsById.get(examId);
        const customDate = customDateByExamId[examId];
        if (!exam) return;
        if (!exam.exam_date && !customDate) return;
        rows.push({
          user_id: userId,
          exam_id: examId,
          priority: index + 1,
          custom_exam_date: exam.exam_date ? null : normalizeDateForDb(customDate),
        });
      });

      const { error } = await supabase.from('user_exams').upsert(rows, { onConflict: 'user_id,exam_id' });
      if (error) {
        Toast.show({ type: 'error', text1: 'Could not save exams', text2: error.message });
        return;
      }

      navigation.replace('StudyPreference');
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not save exams';
      Toast.show({ type: 'error', text1: 'Could not save exams', text2: message });
    } finally {
      setIsSubmitting(false);
    }
  };

  const onCreateCustomExam = async () => {
    const trimmedName = customExamName.trim();
    if (trimmedName.length < 2) {
      Toast.show({
        type: 'error',
        text1: 'Invalid custom exam name',
        text2: 'Please enter at least 2 characters.',
      });
      return;
    }
    if (!customExamDate) {
      Toast.show({
        type: 'error',
        text1: 'Exam date required',
        text2: 'Please choose exam date.',
      });
      return;
    }
    const minDate = new Date();
    minDate.setHours(0, 0, 0, 0);
    if (customExamDate.getTime() < minDate.getTime()) {
      Toast.show({
        type: 'error',
        text1: 'Invalid exam date',
        text2: 'Date must be today or in the future.',
      });
      return;
    }

    if (isFreePlan && selectedExamIds.length >= FREE_EXAM_LIMIT) {
      Toast.show({
        type: 'info',
        text1: 'Free plan limit reached',
        text2: 'Upgrade for unlimited exam selections',
      });
      return;
    }

    setCustomExamSaving(true);
    try {
      const categoryForDb = customExamCategory === 'All' ? 'Custom' : customExamCategory;
      const payload: TablesInsert<'exams'> = {
        name: trimmedName,
        category: categoryForDb,
        conducting_body: 'Custom',
        exam_date: customExamDate.toISOString(),
        date_status: 'confirmed',
        is_active: false,
      };
      const { data, error } = await supabase.from('exams').insert(payload).select('*').single();
      if (error || !data) {
        Toast.show({
          type: 'error',
          text1: 'Could not create custom exam',
          text2: error?.message ?? 'Unknown error',
        });
        return;
      }

      setExams((prev) => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)));
      setSelectedExamIds((prev) => [...prev, data.id]);
      setCustomDateByExamId((prev) => ({ ...prev, [data.id]: customExamDate }));
      setExamSyllabusFromText(data.id, customSyllabusText);
      setCustomModalOpen(false);
      setCustomExamName('');
      setCustomExamCategory('All');
      setCustomExamDate(null);
      setCustomSyllabusText('');
      Toast.show({ type: 'success', text1: 'Custom exam created' });
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not create custom exam';
      Toast.show({ type: 'error', text1: 'Could not create custom exam', text2: message });
    } finally {
      setCustomExamSaving(false);
    }
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <View
        style={[
          styles.header,
          {
            paddingTop: Math.max(insets.top, spacing.lg),
            paddingHorizontal: spacing.lg,
          },
        ]}
      >
        <Text style={[styles.stepLabel, { color: colors.textMuted, fontSize: typography.size.sm }]}>
          Step {SETUP_CURRENT_STEP} of {SETUP_TOTAL_STEPS}
        </Text>
        <View style={[styles.progressTrack, { backgroundColor: colors.border, marginTop: spacing.sm }]}>
          <View
            style={[
              styles.progressFill,
              { backgroundColor: colors.primary, width: `${(SETUP_CURRENT_STEP / SETUP_TOTAL_STEPS) * 100}%` },
            ]}
          />
        </View>

        <Text style={[styles.title, { color: colors.text, fontSize: typography.size.xl, marginTop: spacing.lg }]}>
          Which exams are you preparing for?
        </Text>
        <Text style={[styles.subtitle, { color: colors.textMuted, fontSize: typography.size.md, marginTop: spacing.xs }]}>
          {isFreePlan ? 'Select up to 3 exams' : 'Select your exams'}
        </Text>

        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search exams by name"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.searchInput,
            {
              marginTop: spacing.md,
              borderColor: colors.border,
              backgroundColor: colors.card,
              color: colors.text,
              fontSize: typography.size.md,
            },
          ]}
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.categoryWrap, { paddingVertical: spacing.md, gap: spacing.sm }]}
        >
          {CATEGORY_OPTIONS.map((category) => {
            const active = selectedCategory === category;
            return (
              <Pressable
                key={category}
                accessibilityRole="button"
                onPress={() => setSelectedCategory(category)}
                style={[
                  styles.categoryChip,
                  {
                    borderColor: active ? colors.primary : colors.border,
                    backgroundColor: active ? colors.primary : colors.card,
                  },
                ]}
              >
                <Text style={{ color: active ? '#FFFFFF' : colors.text, fontWeight: '700', fontSize: typography.size.sm }}>
                  {category}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <View style={styles.listContainer}>
        {isLoading ? (
          <View style={styles.centerContent}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={[
              styles.examListContent,
              { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl },
            ]}
            showsVerticalScrollIndicator={false}
          >
            {filteredExams.map((exam) => {
              const isSelected = selectedExamIds.includes(exam.id);
              return (
                <Pressable
                  key={exam.id}
                  accessibilityRole="button"
                  onPress={() => toggleExamSelection(exam)}
                  style={[
                    styles.examCard,
                    {
                      borderColor: isSelected ? colors.primary : colors.border,
                      backgroundColor: colors.card,
                    },
                  ]}
                >
                  <View style={styles.examRow}>
                    <View style={styles.examMeta}>
                      <Text style={[styles.examName, { color: colors.text, fontSize: typography.size.md }]}>{exam.name}</Text>
                      {exam.name_hindi ? (
                        <Text style={[styles.examHindi, { color: colors.textMuted, fontSize: typography.size.sm }]}>
                          {exam.name_hindi}
                        </Text>
                      ) : null}
                    </View>
                    <View
                      style={[
                        styles.checkCircle,
                        {
                          borderColor: isSelected ? colors.primary : colors.border,
                          backgroundColor: isSelected ? colors.primary : 'transparent',
                        },
                      ]}
                    >
                      {isSelected ? <Text style={styles.checkMark}>✓</Text> : null}
                    </View>
                  </View>
                  <Text style={[styles.examInfo, { color: colors.textMuted, fontSize: typography.size.sm }]}>
                    {exam.conducting_body || 'Conducting body TBA'}
                  </Text>
                  <View style={[styles.examRow, { marginTop: spacing.sm }]}>
                    <Text style={[styles.examDate, { color: colors.textMuted, fontSize: typography.size.sm }]}>
                      {exam.exam_date
                        ? formatDateLabel(exam.exam_date)
                        : customDateByExamId[exam.id]
                          ? formatDateLabelFromDate(customDateByExamId[exam.id])
                          : 'Date TBA'}
                    </Text>
                    <View style={[styles.badge, { backgroundColor: colors.background }]}>
                      <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, fontWeight: '700' }}>
                        {exam.category}
                      </Text>
                    </View>
                  </View>
                  {!exam.exam_date && customDateByExamId[exam.id] ? (
                    <Text style={[styles.customDateHint, { color: colors.primary, fontSize: typography.size.xs, marginTop: spacing.xs }]}>
                      Custom date: {formatDateLabelFromDate(customDateByExamId[exam.id])}
                    </Text>
                  ) : null}
                </Pressable>
              );
            })}
            {filteredExams.length === 0 ? (
              <Text style={[styles.emptyText, { color: colors.textMuted, fontSize: typography.size.md }]}>
                No exams found for this filter.
              </Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={() => setCustomModalOpen(true)}
              style={({ pressed }) => [{ marginTop: spacing.md, opacity: pressed ? 0.9 : 1 }]}
            >
              <Text style={{ color: colors.primary, fontSize: typography.size.sm, fontWeight: '700', textAlign: 'center' }}>
                Can&apos;t find your exam? Add custom exam
              </Text>
            </Pressable>
          </ScrollView>
        )}
      </View>

      <View
        style={[
          styles.bottomPanel,
          {
            borderTopColor: colors.border,
            backgroundColor: colors.background,
            paddingHorizontal: spacing.lg,
            paddingBottom: Math.max(insets.bottom, spacing.md),
            paddingTop: spacing.sm,
          },
        ]}
      >
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.selectedWrap, { gap: spacing.sm }]}>
          {selectedExams.map((exam) => (
            <View key={exam.id} style={[styles.selectedChip, { borderColor: colors.primary, backgroundColor: colors.card }]}>
              <Text numberOfLines={1} style={[styles.selectedChipText, { color: colors.text, fontSize: typography.size.sm }]}>
                {exam.name}
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => toggleExamSelection(exam)}
                style={styles.removeChipButton}
              >
                <Text style={{ color: colors.primary, fontWeight: '800' }}>x</Text>
              </Pressable>
            </View>
          ))}
          {selectedExams.length === 0 ? (
            <Text style={{ color: colors.textMuted, fontSize: typography.size.sm }}>No exams selected</Text>
          ) : null}
        </ScrollView>

        {isFreePlan && selectedExamIds.length >= FREE_EXAM_LIMIT ? (
          <Text style={{ color: colors.primary, fontSize: typography.size.sm, marginTop: spacing.xs }}>
            Upgrade for unlimited
          </Text>
        ) : null}

        <Pressable
          accessibilityRole="button"
          disabled={selectedExamIds.length === 0 || isSubmitting}
          onPress={() => void onContinue()}
          style={({ pressed }) => [
            styles.continueButton,
            {
              marginTop: spacing.md,
              backgroundColor: colors.primary,
              opacity: selectedExamIds.length === 0 || isSubmitting ? 0.45 : pressed ? 0.88 : 1,
            },
          ]}
        >
          {isSubmitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={[styles.continueText, { fontSize: typography.size.md }]}>Continue</Text>
          )}
        </Pressable>
      </View>

      <Modal visible={Boolean(examNeedingDate)} transparent animationType="fade">
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => {
            setDatePickerExamId(null);
            setExamDatePickerVisible(false);
          }}
        >
          <Pressable
            onPress={(event) => event.stopPropagation()}
            style={[
              styles.modalSheet,
              {
                backgroundColor: colors.card,
                padding: spacing.lg,
              },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.text, fontSize: typography.size.lg }]}>
              Set exam date
            </Text>
            <Text style={[styles.modalSubtitle, { color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.xs }]}>
              {examNeedingDate?.name}: official date is not available.
            </Text>

            {Platform.OS === 'ios' ? (
              <DateTimePicker
                value={pickerValue}
                mode="date"
                display="inline"
                minimumDate={new Date()}
                onChange={(_, selectedDate) => {
                  if (selectedDate) setPickerValue(selectedDate);
                }}
                style={{ marginTop: spacing.md }}
              />
            ) : (
              <>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setExamDatePickerVisible(true)}
                  style={[
                    styles.searchInput,
                    {
                      marginTop: spacing.md,
                      borderColor: colors.border,
                      backgroundColor: colors.background,
                    },
                  ]}
                >
                  <Text style={{ color: colors.text, fontSize: typography.size.md }}>
                    {formatDateLabelFromDate(pickerValue)}
                  </Text>
                </Pressable>
                {examDatePickerVisible ? (
                  <DateTimePicker
                    value={pickerValue}
                    mode="date"
                    display="default"
                    minimumDate={new Date()}
                    onChange={(_, selectedDate) => {
                      if (selectedDate) setPickerValue(selectedDate);
                      setExamDatePickerVisible(false);
                    }}
                  />
                ) : null}
              </>
            )}

            <TextInput
              value={customSyllabusText}
              onChangeText={setCustomSyllabusText}
              placeholder={'Syllabus (optional)\nExample:\nMaths: Algebra, Calculus\nReasoning: Syllogism'}
              placeholderTextColor={colors.textMuted}
              multiline
              textAlignVertical="top"
              style={[
                styles.searchInput,
                styles.multilineInput,
                {
                  marginTop: spacing.md,
                  borderColor: colors.border,
                  backgroundColor: colors.background,
                  color: colors.text,
                },
              ]}
            />

            <View style={[styles.modalActions, { marginTop: spacing.md, gap: spacing.sm }]}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setDatePickerExamId(null);
                  setExamDatePickerVisible(false);
                }}
                style={[styles.modalBtn, { borderColor: colors.border, backgroundColor: colors.background }]}
              >
                <Text style={{ color: colors.text, fontWeight: '700' }}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  if (!datePickerExamId) return;
                  setCustomDateByExamId((prev) => ({ ...prev, [datePickerExamId]: pickerValue }));
                  setDatePickerExamId(null);
                  setExamDatePickerVisible(false);
                }}
                style={[styles.modalBtn, { borderColor: colors.primary, backgroundColor: colors.primary }]}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Save date</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={customModalOpen} transparent animationType="fade">
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => {
            setCustomModalOpen(false);
            setCustomDatePickerVisible(false);
          }}
        >
          <Pressable
            onPress={(event) => event.stopPropagation()}
            style={[
              styles.modalSheet,
              {
                backgroundColor: colors.card,
                padding: spacing.lg,
              },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.text, fontSize: typography.size.lg }]}>
              Add custom exam
            </Text>

            <TextInput
              value={customExamName}
              onChangeText={setCustomExamName}
              placeholder="Custom exam name"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.searchInput,
                {
                  marginTop: spacing.md,
                  borderColor: colors.border,
                  backgroundColor: colors.background,
                  color: colors.text,
                },
              ]}
            />

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[styles.categoryWrap, { paddingVertical: spacing.md, gap: spacing.sm }]}
            >
              {CATEGORY_OPTIONS.map((category) => {
                const active = customExamCategory === category;
                return (
                  <Pressable
                    key={`custom-${category}`}
                    accessibilityRole="button"
                    onPress={() => setCustomExamCategory(category)}
                    style={[
                      styles.categoryChip,
                      {
                        borderColor: active ? colors.primary : colors.border,
                        backgroundColor: active ? colors.primary : colors.background,
                      },
                    ]}
                  >
                    <Text style={{ color: active ? '#FFFFFF' : colors.text, fontWeight: '700', fontSize: typography.size.sm }}>
                      {category}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={{ color: colors.textMuted, fontSize: typography.size.sm }}>
              Exam date: {customExamDate ? formatDateLabelFromDate(customExamDate) : 'Not selected'}
            </Text>
            {Platform.OS === 'ios' ? (
              <DateTimePicker
                value={customExamDate ?? new Date()}
                mode="date"
                display="inline"
                minimumDate={new Date()}
                onChange={(_, selectedDate) => {
                  if (selectedDate) setCustomExamDate(selectedDate);
                }}
                style={{ marginTop: spacing.sm }}
              />
            ) : (
              <>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setCustomDatePickerVisible(true)}
                  style={[
                    styles.searchInput,
                    {
                      marginTop: spacing.sm,
                      borderColor: colors.border,
                      backgroundColor: colors.background,
                    },
                  ]}
                >
                  <Text style={{ color: colors.text, fontSize: typography.size.md }}>
                    {customExamDate ? formatDateLabelFromDate(customExamDate) : 'Select date'}
                  </Text>
                </Pressable>
                {customDatePickerVisible ? (
                  <DateTimePicker
                    value={customExamDate ?? new Date()}
                    mode="date"
                    display="default"
                    minimumDate={new Date()}
                    onChange={(_, selectedDate) => {
                      if (selectedDate) setCustomExamDate(selectedDate);
                      setCustomDatePickerVisible(false);
                    }}
                  />
                ) : null}
              </>
            )}

            <View style={[styles.modalActions, { marginTop: spacing.md, gap: spacing.sm }]}>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setCustomModalOpen(false);
                  setCustomDatePickerVisible(false);
                }}
                style={[styles.modalBtn, { borderColor: colors.border, backgroundColor: colors.background }]}
              >
                <Text style={{ color: colors.text, fontWeight: '700' }}>Cancel</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => void onCreateCustomExam()}
                disabled={customExamSaving}
                style={[
                  styles.modalBtn,
                  {
                    borderColor: colors.primary,
                    backgroundColor: colors.primary,
                    opacity: customExamSaving ? 0.6 : 1,
                  },
                ]}
              >
                {customExamSaving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Add exam</Text>
                )}
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {},
  stepLabel: { fontWeight: '600' },
  progressTrack: { height: 4, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%' },
  title: { fontWeight: '800' },
  subtitle: { fontWeight: '500' },
  searchInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 12 : 9,
  },
  multilineInput: {
    minHeight: 100,
  },
  categoryWrap: { paddingRight: 8 },
  categoryChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  listContainer: { flex: 1 },
  centerContent: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  examListContent: { flexGrow: 1, gap: 10 },
  examCard: {
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 12,
  },
  examRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  examMeta: { flex: 1 },
  examName: { fontWeight: '700' },
  examHindi: {},
  examInfo: { marginTop: 6 },
  examDate: { fontWeight: '600' },
  badge: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 999,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: { color: '#FFFFFF', fontWeight: '900', marginTop: -1 },
  customDateHint: { fontWeight: '700' },
  emptyText: { textAlign: 'center', marginTop: 24 },
  bottomPanel: { borderTopWidth: 1 },
  selectedWrap: { alignItems: 'center', minHeight: 34 },
  selectedChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingLeft: 12,
    paddingRight: 8,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: 190,
    gap: 8,
  },
  selectedChipText: { fontWeight: '600', flexShrink: 1 },
  removeChipButton: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  continueButton: {
    minHeight: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueText: { color: '#FFFFFF', fontWeight: '800' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  modalSheet: { borderRadius: 16 },
  modalTitle: { fontWeight: '800' },
  modalSubtitle: {},
  modalActions: { flexDirection: 'row' },
  modalBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
