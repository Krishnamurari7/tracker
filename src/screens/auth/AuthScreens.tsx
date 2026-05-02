import AsyncStorage from '@react-native-async-storage/async-storage';
import Slider from '@react-native-community/slider';
import { CommonActions, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Dimensions,
  FlatList,
  ListRenderItem,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Toast from 'react-native-toast-message';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/Button';
import enMessages from '@/i18n/en.json';
import hiMessages from '@/i18n/hi.json';
import { getDeviceLanguage, getMessages } from '@/i18n';
import { HAS_SEEN_ONBOARDING_KEY } from '@/lib/constants';
import { supabase } from '@/lib/supabase';
import { navigationRef } from '@/navigation/navigationRef';
import type { AuthStackParamList } from '@/navigation/types';
import { scheduleFirstDailyReminder } from '@/services/notificationService';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useAppTheme } from '@/theme/ThemeProvider';

const { width: windowWidth } = Dimensions.get('window');

type OnboardingSlide = {
  key: string;
  icon: string;
  title: string;
  subtitle: string;
};

const SETUP_TOTAL_STEPS = 3;
const SETUP_CURRENT_STEP = 3;

type StudySlotId = 'morning' | 'afternoon' | 'evening' | 'night';

type StudySlotOption = {
  id: StudySlotId;
  icon: string;
  label: string;
  range: string;
  reminderTime: string;
};

const STUDY_SLOT_OPTIONS: StudySlotOption[] = [
  { id: 'morning', icon: '🌅', label: 'Morning', range: '6 AM - 12 PM', reminderTime: '07:00' },
  { id: 'afternoon', icon: '☀️', label: 'Afternoon', range: '12 PM - 5 PM', reminderTime: '14:00' },
  { id: 'evening', icon: '🌆', label: 'Evening', range: '5 PM - 9 PM', reminderTime: '18:30' },
  { id: 'night', icon: '🌙', label: 'Night', range: '9 PM - 2 AM', reminderTime: '21:30' },
];

function formatDailyHoursLabel(hours: number): string {
  const value = Number.isInteger(hours) ? `${hours}` : hours.toFixed(1);
  return `${value} hours per day`;
}

function FloatingIllustration({ icon }: { icon: string }) {
  const translateY = useSharedValue(0);

  useEffect(() => {
    translateY.value = withRepeat(
      withSequence(
        withTiming(-8, { duration: 1200, easing: Easing.inOut(Easing.quad) }),
        withTiming(8, { duration: 1200, easing: Easing.inOut(Easing.quad) }),
      ),
      -1,
      true,
    );
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  return (
    <Animated.View style={animatedStyle}>
      <Text style={styles.illustration}>{icon}</Text>
    </Animated.View>
  );
}

function SlideCard({
  item,
  active,
  colors,
  typography,
  spacing,
}: {
  item: OnboardingSlide;
  active: boolean;
  colors: ReturnType<typeof useAppTheme>['colors'];
  typography: ReturnType<typeof useAppTheme>['typography'];
  spacing: ReturnType<typeof useAppTheme>['spacing'];
}) {
  const opacity = useSharedValue(active ? 1 : 0.55);

  useEffect(() => {
    opacity.value = withTiming(active ? 1 : 0.55, {
      duration: 260,
      easing: Easing.out(Easing.cubic),
    });
  }, [active]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }));

  return (
    <View style={[styles.slide, { width: windowWidth, paddingHorizontal: spacing.lg }]}>
      <Animated.View style={animatedStyle}>
        <View style={[styles.illustrationWrap, { backgroundColor: colors.card }]}>
          <FloatingIllustration icon={item.icon} />
        </View>

        <Text style={[styles.title, { color: colors.text, fontSize: typography.size.xxl }]}>
          {item.title}
        </Text>

        <Text
          style={[
            styles.subtitle,
            {
              color: colors.textMuted,
              fontSize: typography.size.md,
              marginTop: spacing.md,
            },
          ]}
        >
          {item.subtitle}
        </Text>
      </Animated.View>
    </View>
  );
}

export function OnboardingScreen() {
  const { colors, typography, spacing } = useAppTheme();
  const navigation = useNavigation<NativeStackNavigationProp<AuthStackParamList>>();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const listRef = useRef<FlatList<OnboardingSlide>>(null);

  const language = useMemo(() => getDeviceLanguage(), []);
  const messages = useMemo(() => getMessages(enMessages, hiMessages, language), [language]);

  const slides: OnboardingSlide[] = useMemo(
    () => [
      {
        key: 'track',
        icon: '📅',
        title: messages.onboarding.slides.trackExam.title,
        subtitle: messages.onboarding.slides.trackExam.subtitle,
      },
      {
        key: 'planning',
        icon: '📝',
        title: messages.onboarding.slides.smartPlanning.title,
        subtitle: messages.onboarding.slides.smartPlanning.subtitle,
      },
      {
        key: 'goals',
        icon: '🏆',
        title: messages.onboarding.slides.crushGoals.title,
        subtitle: messages.onboarding.slides.crushGoals.subtitle,
      },
    ],
    [messages],
  );

  const goToLogin = async () => {
    await AsyncStorage.setItem(HAS_SEEN_ONBOARDING_KEY, 'true');
    navigation.navigate('Login');
  };

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const x = e.nativeEvent.contentOffset.x;
    const next = Math.round(x / Math.max(1, windowWidth));
    if (next !== index) setIndex(next);
  };

  const renderItem: ListRenderItem<OnboardingSlide> = ({ item, index: slideIndex }) => (
    <SlideCard
      item={item}
      active={slideIndex === index}
      colors={colors}
      typography={typography}
      spacing={spacing}
    />
  );

  const isLastSlide = index === slides.length - 1;

  return (
    <View style={[styles.onboardingRoot, { backgroundColor: colors.background }]}>
      <View style={[styles.skipWrap, { paddingTop: Math.max(insets.top, spacing.md) }]}>
        <Pressable
          accessibilityRole="button"
          hitSlop={12}
          onPress={() => {
            void goToLogin();
          }}
        >
          <Text style={[styles.skipText, { color: colors.primary, fontSize: typography.size.md }]}>
            {messages.onboarding.skip}
          </Text>
        </Pressable>
      </View>

      <FlatList
        ref={listRef}
        data={slides}
        keyExtractor={(item) => item.key}
        horizontal
        pagingEnabled
        decelerationRate="fast"
        snapToInterval={windowWidth}
        snapToAlignment="center"
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        renderItem={renderItem}
      />

      <View style={[styles.dots, { gap: spacing.sm }]}>
        {slides.map((s, i) => (
          <View
            key={s.key}
            style={[
              styles.dot,
              {
                backgroundColor: i === index ? colors.primary : colors.border,
                transform: [{ scale: i === index ? 1.15 : 1 }],
              },
            ]}
          />
        ))}
      </View>

      <View style={[styles.onboardingCta, { paddingHorizontal: spacing.lg, paddingBottom: spacing.xl }]}>
        {isLastSlide ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void goToLogin();
            }}
            style={({ pressed }) => [{ opacity: pressed ? 0.9 : 1 }]}
          >
            <LinearGradient
              colors={[colors.primary, colors.secondary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0.2 }}
              style={[styles.getStartedButton, { paddingVertical: spacing.md }]}
            >
              <Text style={[styles.getStartedText, { fontSize: typography.size.md }]}>
                {messages.onboarding.getStarted}
              </Text>
            </LinearGradient>
          </Pressable>
        ) : (
          <Button
            title={messages.onboarding.next}
            onPress={() => {
              listRef.current?.scrollToIndex({ index: index + 1, animated: true });
            }}
          />
        )}
      </View>
    </View>
  );
}

export { LoginScreen } from '@/screens/auth/LoginScreen';
export { ResetPasswordScreen } from './ResetPasswordScreen';
export { ProfileSetupScreen } from '@/screens/auth/ProfileSetupScreen';
export { ExamSelectionScreen } from '@/screens/auth/ExamSelectionScreen';

export function StudyPreferenceScreen() {
  const { colors, spacing, typography } = useAppTheme();
  const insets = useSafeAreaInsets();
  const session = useAuthStore((s) => s.session);
  const profile = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);

  const [weekdayHours, setWeekdayHours] = useState(profile?.weekday_study_hours ?? profile?.daily_goal_hours ?? 6);
  const [weekendHours, setWeekendHours] = useState(profile?.weekend_study_hours ?? profile?.daily_goal_hours ?? 7);
  const [selectedSlots, setSelectedSlots] = useState<StudySlotId[]>(() => {
    const fromArray = (profile?.preferred_study_slots ?? []).filter((slot): slot is StudySlotId =>
      STUDY_SLOT_OPTIONS.some((option) => option.id === slot),
    );
    if (fromArray.length > 0) return fromArray;
    const fromString = (profile?.preferred_study_time ?? '')
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter((item): item is StudySlotId => STUDY_SLOT_OPTIONS.some((slot) => slot.id === item));
    return fromString;
  });
  const [availableSubjects, setAvailableSubjects] = useState<string[]>([]);
  const [strongSubjects, setStrongSubjects] = useState<string[]>(profile?.strong_subjects ?? []);
  const [weakSubjects, setWeakSubjects] = useState<string[]>(profile?.weak_subjects ?? []);
  const [loadingSubjects, setLoadingSubjects] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const buttonScale = useSharedValue(1);
  useEffect(() => {
    buttonScale.value = withRepeat(
      withSequence(withTiming(1.03, { duration: 1200, easing: Easing.inOut(Easing.quad) }), withTiming(1, { duration: 1200 })),
      -1,
      true,
    );
  }, []);

  const buttonAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: buttonScale.value }],
  }));

  useEffect(() => {
    let mounted = true;
    const loadSubjects = async () => {
      const uid = session?.user?.id ?? profile?.id;
      if (!uid) {
        if (mounted) setLoadingSubjects(false);
        return;
      }

      setLoadingSubjects(true);
      const { data: linkedExams, error: examError } = await supabase.from('user_exams').select('exam_id').eq('user_id', uid);
      if (examError) {
        if (mounted) {
          setLoadingSubjects(false);
          Toast.show({ type: 'error', text1: 'Could not load subjects', text2: examError.message });
        }
        return;
      }

      const examIds = (linkedExams ?? [])
        .map((item) => item.exam_id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0);

      if (examIds.length === 0) {
        if (mounted) {
          setAvailableSubjects([]);
          setStrongSubjects([]);
          setWeakSubjects([]);
          setLoadingSubjects(false);
        }
        return;
      }

      const { data: subjectRows, error: subjectError } = await supabase
        .from('subjects')
        .select('name')
        .in('exam_id', examIds)
        .order('name', { ascending: true });

      if (subjectError) {
        if (mounted) {
          setLoadingSubjects(false);
          Toast.show({ type: 'error', text1: 'Could not load subjects', text2: subjectError.message });
        }
        return;
      }

      if (!mounted) return;

      const uniqueSubjects = Array.from(
        new Set((subjectRows ?? []).map((item) => item.name?.trim()).filter((name): name is string => Boolean(name))),
      );

      setAvailableSubjects(uniqueSubjects);
      setStrongSubjects((current) => current.filter((subject) => uniqueSubjects.includes(subject)));
      setWeakSubjects((current) => current.filter((subject) => uniqueSubjects.includes(subject)));
      setLoadingSubjects(false);
    };

    void loadSubjects();
    return () => {
      mounted = false;
    };
  }, [profile?.id, session?.user?.id]);

  const toggleSlot = (slotId: StudySlotId) => {
    setSelectedSlots((prev) => (prev.includes(slotId) ? prev.filter((id) => id !== slotId) : [...prev, slotId]));
  };

  const toggleSubject = (subject: string, target: 'strong' | 'weak') => {
    if (target === 'strong') {
      setStrongSubjects((prev) => (prev.includes(subject) ? prev.filter((s) => s !== subject) : [...prev, subject]));
      setWeakSubjects((prev) => prev.filter((s) => s !== subject));
      return;
    }
    setWeakSubjects((prev) => (prev.includes(subject) ? prev.filter((s) => s !== subject) : [...prev, subject]));
    setStrongSubjects((prev) => prev.filter((s) => s !== subject));
  };

  const onStartJourney = async () => {
    if (submitting) return;
    if (selectedSlots.length === 0) {
      Toast.show({ type: 'info', text1: 'Choose at least one study time slot' });
      return;
    }

    const uid = session?.user?.id ?? profile?.id;
    if (!uid) {
      Toast.show({ type: 'error', text1: 'Session expired', text2: 'Please login again.' });
      return;
    }

    const prioritizedSlot =
      STUDY_SLOT_OPTIONS.find((option) => selectedSlots.includes(option.id)) ?? STUDY_SLOT_OPTIONS[0];
    const reminderTime = prioritizedSlot.reminderTime;
    const averageHours = Number(((weekdayHours * 5 + weekendHours * 2) / 7).toFixed(1));

    setSubmitting(true);
    try {
      const updateResult = await updateProfile({
        daily_goal_hours: averageHours,
        weekday_study_hours: weekdayHours,
        weekend_study_hours: weekendHours,
        preferred_study_time: selectedSlots.join(','),
        preferred_study_slots: selectedSlots,
        strong_subjects: strongSubjects,
        weak_subjects: weakSubjects,
        reminder_time: `${reminderTime}:00`,
        profile_setup_completed: true,
      });

      if (!updateResult.success) {
        Toast.show({ type: 'error', text1: 'Could not save preferences', text2: updateResult.error });
        return;
      }

      const reminderSync = await useSettingsStore
        .getState()
        .updateSettings({ reminderTime, notificationsEnabled: true });
      if (!reminderSync.success) {
        Toast.show({ type: 'info', text1: 'Preferences saved', text2: reminderSync.error });
      }

      const notificationResult = await scheduleFirstDailyReminder(reminderTime, selectedSlots);
      if (!notificationResult.success && notificationResult.reason === 'permission_denied') {
        Toast.show({ type: 'info', text1: 'Preferences saved', text2: 'Enable notifications to get daily reminders.' });
      }

      Toast.show({
        type: 'success',
        text1: 'Welcome to ExamReady 🎉',
        text2: 'Your personalized journey starts now.',
      });

      navigationRef.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Main' }] }));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={[styles.prefRoot, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: Math.max(insets.top, spacing.lg),
          paddingBottom: Math.max(insets.bottom, spacing.xl) + spacing.lg,
          paddingHorizontal: spacing.lg,
        }}
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.stepLabel, { color: colors.textMuted, fontSize: typography.size.sm }]}>
          Step {SETUP_CURRENT_STEP} of {SETUP_TOTAL_STEPS}
        </Text>
        <View style={[styles.progressTrack, { backgroundColor: colors.border, marginTop: spacing.sm }]}>
          <View style={[styles.progressFill, { backgroundColor: colors.primary, width: '100%' }]} />
        </View>

        <Text style={[styles.prefTitle, { color: colors.text, fontSize: typography.size.xxl, marginTop: spacing.lg }]}>
          Your Study Preferences
        </Text>
        <Text style={[styles.prefSubtitle, { color: colors.textMuted, fontSize: typography.size.md, marginTop: spacing.xs }]}>
          Help us personalize your experience
        </Text>

        <Text style={[styles.sectionLabel, { color: colors.text, fontSize: typography.size.md, marginTop: spacing.lg }]}>
          Daily study hours
        </Text>
        <View style={[styles.sliderCard, { backgroundColor: colors.card, borderColor: colors.border, marginTop: spacing.sm }]}>
          <View style={styles.sliderRow}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: typography.size.sm }}>Weekdays</Text>
            <Text style={{ color: colors.primary, fontWeight: '800', fontSize: typography.size.sm }}>
              {formatDailyHoursLabel(weekdayHours)}
            </Text>
          </View>
          <Slider
            value={weekdayHours}
            minimumValue={2}
            maximumValue={12}
            step={0.5}
            onValueChange={setWeekdayHours}
            minimumTrackTintColor={colors.primary}
            maximumTrackTintColor={colors.border}
            thumbTintColor={colors.primary}
          />
        </View>
        <View style={[styles.sliderCard, { backgroundColor: colors.card, borderColor: colors.border, marginTop: spacing.sm }]}>
          <View style={styles.sliderRow}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: typography.size.sm }}>Weekends</Text>
            <Text style={{ color: colors.primary, fontWeight: '800', fontSize: typography.size.sm }}>
              {formatDailyHoursLabel(weekendHours)}
            </Text>
          </View>
          <Slider
            value={weekendHours}
            minimumValue={2}
            maximumValue={12}
            step={0.5}
            onValueChange={setWeekendHours}
            minimumTrackTintColor={colors.primary}
            maximumTrackTintColor={colors.border}
            thumbTintColor={colors.primary}
          />
        </View>

        <Text style={[styles.sectionLabel, { color: colors.text, fontSize: typography.size.md, marginTop: spacing.lg }]}>
          Preferred study time
        </Text>
        <View style={[styles.slotGrid, { marginTop: spacing.sm, gap: spacing.sm }]}>
          {STUDY_SLOT_OPTIONS.map((slot) => {
            const selected = selectedSlots.includes(slot.id);
            return (
              <Pressable
                key={slot.id}
                accessibilityRole="button"
                onPress={() => toggleSlot(slot.id)}
                style={[
                  styles.slotCard,
                  {
                    borderColor: selected ? colors.primary : colors.border,
                    backgroundColor: selected ? colors.primary : colors.card,
                  },
                ]}
              >
                <Text style={{ fontSize: typography.size.lg }}>{slot.icon}</Text>
                <Text style={{ color: selected ? '#FFFFFF' : colors.text, fontWeight: '800', marginTop: 6 }}>{slot.label}</Text>
                <Text style={{ color: selected ? '#FFFFFF' : colors.textMuted, fontSize: typography.size.xs, marginTop: 2 }}>
                  {slot.range}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.sectionLabel, { color: colors.text, fontSize: typography.size.md, marginTop: spacing.lg }]}>
          Select subjects you&apos;re confident in
        </Text>
        {loadingSubjects ? (
          <View style={[styles.subjectLoading, { marginTop: spacing.sm }]}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : (
          <View style={[styles.pillWrap, { marginTop: spacing.sm, gap: spacing.xs }]}>
            {availableSubjects.map((subject) => {
              const selected = strongSubjects.includes(subject);
              return (
                <Pressable
                  key={`strong-${subject}`}
                  accessibilityRole="button"
                  onPress={() => toggleSubject(subject, 'strong')}
                  style={[
                    styles.subjectPill,
                    {
                      borderColor: selected ? colors.primary : colors.border,
                      backgroundColor: selected ? colors.primary : colors.card,
                    },
                  ]}
                >
                  <Text style={{ color: selected ? '#FFFFFF' : colors.text, fontWeight: '600' }}>{subject}</Text>
                </Pressable>
              );
            })}
            {availableSubjects.length === 0 ? (
              <Text style={{ color: colors.textMuted, fontSize: typography.size.sm }}>
                No subjects found from selected exams.
              </Text>
            ) : null}
          </View>
        )}

        <Text style={[styles.sectionLabel, { color: colors.text, fontSize: typography.size.md, marginTop: spacing.lg }]}>
          Select subjects that need more focus
        </Text>
        <View style={[styles.pillWrap, { marginTop: spacing.sm, gap: spacing.xs }]}>
          {availableSubjects.map((subject) => {
            const selected = weakSubjects.includes(subject);
            return (
              <Pressable
                key={`weak-${subject}`}
                accessibilityRole="button"
                onPress={() => toggleSubject(subject, 'weak')}
                style={[
                  styles.subjectPill,
                  {
                    borderColor: selected ? colors.secondary : colors.border,
                    backgroundColor: selected ? colors.secondary : colors.card,
                  },
                ]}
              >
                <Text style={{ color: selected ? '#FFFFFF' : colors.text, fontWeight: '600' }}>{subject}</Text>
              </Pressable>
            );
          })}
        </View>

        <Animated.View style={[buttonAnimatedStyle, { marginTop: spacing.xl }]}>
          <Pressable
            accessibilityRole="button"
            onPress={() => void onStartJourney()}
            disabled={submitting}
            style={({ pressed }) => [{ opacity: submitting ? 0.6 : pressed ? 0.9 : 1 }]}
          >
            <LinearGradient
              colors={[colors.primary, colors.secondary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.journeyButton}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={[styles.journeyButtonText, { fontSize: typography.size.md }]}>Start My Journey 🚀</Text>
              )}
            </LinearGradient>
          </Pressable>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  prefRoot: { flex: 1 },
  stepLabel: { fontWeight: '600' },
  progressTrack: { height: 4, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  prefTitle: { fontWeight: '800' },
  prefSubtitle: { lineHeight: 22 },
  sectionLabel: { fontWeight: '700' },
  sliderCard: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  sliderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  slotCard: {
    width: '48.5%',
    borderWidth: 1.5,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 12,
  },
  subjectLoading: { minHeight: 44, justifyContent: 'center' },
  pillWrap: { flexDirection: 'row', flexWrap: 'wrap' },
  subjectPill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  journeyButton: {
    minHeight: 56,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  journeyButtonText: { color: '#FFFFFF', fontWeight: '800' },
  onboardingRoot: { flex: 1, justifyContent: 'center' },
  skipWrap: {
    alignItems: 'flex-end',
    paddingHorizontal: 24,
    paddingBottom: 12,
  },
  skipText: {
    fontWeight: '700',
  },
  slide: { flex: 1, justifyContent: 'center' },
  illustrationWrap: {
    alignSelf: 'center',
    width: 178,
    height: 178,
    borderRadius: 30,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 28,
  },
  illustration: {
    fontSize: 84,
    textAlign: 'center',
  },
  title: {
    textAlign: 'center',
    fontWeight: '800',
  },
  subtitle: {
    textAlign: 'center',
    lineHeight: 24,
  },
  dots: { flexDirection: 'row', justifyContent: 'center', marginTop: 12 },
  dot: { width: 8, height: 8, borderRadius: 999 },
  onboardingCta: { marginTop: 24, alignItems: 'center' },
  getStartedButton: {
    minWidth: 220,
    borderRadius: 14,
    paddingHorizontal: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  getStartedText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
});
