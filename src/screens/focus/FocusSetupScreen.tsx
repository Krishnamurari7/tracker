import Slider from '@react-native-community/slider';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Audio } from 'expo-av';
import { LinearGradient } from 'expo-linear-gradient';
import { Check, Lock, Minus, Pause, Play, Plus, VolumeX } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { mergeSyllabusWithPreset } from '@/data/taskSyllabusCatalog';
import { mergeWithLocalSyllabus } from '@/lib/customSyllabus';
import { supabase } from '@/lib/supabase';
import type { FocusStackParamList } from '@/navigation/types';
import { useCustomSyllabusStore } from '@/stores/customSyllabusStore';
import { useExamStore } from '@/stores/examStore';
import { useFocusStore, type StartFocusPayload } from '@/stores/focusStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { Subject } from '@/types/database.types';

type TimerModeKey = 'pomodoro' | 'quick_review' | 'deep_focus' | 'custom';

const TIMER_MODES: {
  key: TimerModeKey;
  emoji: string;
  title: string;
  subtitle: string;
  study: number;
  break: number;
}[] = [
  { key: 'pomodoro', emoji: '🍅', title: 'Pomodoro', subtitle: '25 min study + 5 min break', study: 25, break: 5 },
  { key: 'quick_review', emoji: '⚡', title: 'Quick Review', subtitle: '15 min study + 3 min break', study: 15, break: 3 },
  { key: 'deep_focus', emoji: '📚', title: 'Deep Focus', subtitle: '50 min study + 10 min break', study: 50, break: 10 },
  { key: 'custom', emoji: '⚙️', title: 'Custom', subtitle: 'You set study + break time', study: 25, break: 5 },
];

export type FocusAmbientSound = {
  id: string;
  emoji: string;
  label: string;
  premium: boolean;
  /** Preview URL; null = silence (no playback). */
  previewUri: string | null;
};

/** Stable public preview clips for ambient demos (replace with your CDN if needed). */
export const FOCUS_AMBIENT_SOUNDS: FocusAmbientSound[] = [
  { id: 'rain', emoji: '🌧️', label: 'Rain', premium: false, previewUri: 'https://samplelib.com/mp3/sample-12s.mp3' },
  { id: 'coffee_shop', emoji: '☕', label: 'Coffee Shop', premium: false, previewUri: 'https://samplelib.com/mp3/sample-9s.mp3' },
  { id: 'library_silence', emoji: '📚', label: 'Library Silence', premium: false, previewUri: null },
  { id: 'lofi', emoji: '🎵', label: 'Lo-fi Music', premium: true, previewUri: 'https://samplelib.com/mp3/sample-15s.mp3' },
  { id: 'ocean', emoji: '🌊', label: 'Ocean Waves', premium: true, previewUri: 'https://samplelib.com/mp3/sample-6s.mp3' },
  { id: 'nature', emoji: '🌿', label: 'Nature', premium: true, previewUri: 'https://samplelib.com/mp3/sample-3s.mp3' },
  { id: 'temple', emoji: '🔔', label: 'Temple Bells', premium: true, previewUri: 'https://samplelib.com/mp3/sample-9s.mp3' },
  { id: 'binaural', emoji: '🧠', label: 'Binaural Beats', premium: true, previewUri: 'https://samplelib.com/mp3/sample-12s.mp3' },
];

function formatTotalMinutes(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h <= 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function FocusSetupScreen() {
  const { colors, typography, spacing } = useAppTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<FocusStackParamList, 'FocusSetup'>>();

  const userExams = useExamStore((s) => s.userExams);
  const selectedExamGlobal = useExamStore((s) => s.selectedExam);
  const fetchUserExams = useExamStore((s) => s.fetchUserExams);
  const customSyllabusByExamId = useCustomSyllabusStore((s) => s.byExamId);
  const startSession = useFocusStore((s) => s.startSession);
  const loadingMutate = useFocusStore((s) => s.loading.mutate);
  const isPremium = useSubscriptionStore((s) => s.isPremium);

  const [timerMode, setTimerMode] = useState<TimerModeKey>('pomodoro');
  const [customStudy, setCustomStudy] = useState(25);
  const [customBreak, setCustomBreak] = useState(5);
  const [sessionCount, setSessionCount] = useState(1);

  const [subjectId, setSubjectId] = useState<string | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectQuery, setSubjectQuery] = useState('');
  const [customSubjectName, setCustomSubjectName] = useState('');
  const [topic, setTopic] = useState('');

  const [selectedSoundId, setSelectedSoundId] = useState('rain');
  const [playingSoundId, setPlayingSoundId] = useState<string | null>(null);
  const soundRef = useRef<Audio.Sound | null>(null);

  const ctaPulse = useSharedValue(1);
  useEffect(() => {
    ctaPulse.value = withRepeat(
      withSequence(withTiming(1.03, { duration: 1400, easing: Easing.inOut(Easing.ease) }), withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.ease) })),
      -1,
      true,
    );
  }, [ctaPulse]);

  const ctaAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: ctaPulse.value }],
  }));

  const examId = selectedExamGlobal?.id ?? userExams[0]?.exam_id ?? null;

  useFocusEffect(
    useCallback(() => {
      void fetchUserExams();
    }, [fetchUserExams]),
  );

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (!examId) {
        setSubjects([]);
        setSubjectId(null);
        return;
      }
      const { data, error } = await supabase.from('subjects').select('*').eq('exam_id', examId).order('sort_order', { ascending: true });
      if (cancelled || error) {
        if (!cancelled) {
          setSubjects([]);
          setSubjectId(null);
        }
        return;
      }
      const nextSubjects = mergeWithLocalSyllabus(
        examId,
        mergeSyllabusWithPreset(examId, data ?? [], []).subjects,
        [],
        customSyllabusByExamId[examId] ?? [],
      ).subjects;
      setSubjects(nextSubjects);
      setSubjectId((prev) => {
        if (!nextSubjects.length) return null;
        if (prev && nextSubjects.some((item) => item.id === prev)) return prev;
        return nextSubjects[0]!.id;
      });
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [customSyllabusByExamId, examId]);

  const studyMinutes = timerMode === 'custom' ? customStudy : TIMER_MODES.find((m) => m.key === timerMode)!.study;
  const breakMinutes = timerMode === 'custom' ? customBreak : TIMER_MODES.find((m) => m.key === timerMode)!.break;

  const totalPlannedMinutes = useMemo(() => {
    const studyTotal = studyMinutes * sessionCount;
    const breakTotal = breakMinutes * Math.max(0, sessionCount - 1);
    return studyTotal + breakTotal;
  }, [studyMinutes, breakMinutes, sessionCount]);

  const resolvedSubjectName = useMemo(() => {
    if (!subjects.length) return customSubjectName.trim();
    const s = subjects.find((x) => x.id === subjectId);
    return s?.name.trim() ?? '';
  }, [customSubjectName, subjectId, subjects]);

  const filteredSubjects = useMemo(() => {
    const query = subjectQuery.trim().toLowerCase();
    if (!query) return subjects;
    return subjects.filter((subject) => subject.name.toLowerCase().includes(query));
  }, [subjectQuery, subjects]);

  const stopPreview = useCallback(async () => {
    try {
      if (soundRef.current) {
        await soundRef.current.stopAsync();
        await soundRef.current.unloadAsync();
        soundRef.current = null;
      }
    } catch {
      soundRef.current = null;
    }
    setPlayingSoundId(null);
  }, []);

  useEffect(() => {
    return () => {
      void stopPreview();
    };
  }, [stopPreview]);

  const togglePreview = async (sound: FocusAmbientSound) => {
    await Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      allowsRecordingIOS: false,
      staysActiveInBackground: false,
    });

    if (sound.premium && !isPremium) {
      Toast.show({
        type: 'info',
        text1: 'Premium sound',
        text2: 'Upgrade to unlock this ambient track.',
      });
      return;
    }

    if (!sound.previewUri) {
      return;
    }

    if (playingSoundId === sound.id) {
      await stopPreview();
      return;
    }

    await stopPreview();
    try {
      const { sound: player } = await Audio.Sound.createAsync(
        { uri: sound.previewUri },
        { shouldPlay: true, isLooping: true, volume: 0.85 },
      );
      soundRef.current = player;
      setPlayingSoundId(sound.id);
    } catch {
      Toast.show({ type: 'error', text1: 'Could not play preview', text2: 'Check your connection.' });
    }
  };

  const selectSound = (sound: FocusAmbientSound) => {
    if (sound.premium && !isPremium) {
      Toast.show({
        type: 'info',
        text1: 'Premium sound',
        text2: 'Upgrade to use this ambient in your session.',
      });
      return;
    }
    setSelectedSoundId(sound.id);
  };

  const onStart = async () => {
    if (!resolvedSubjectName) {
      Toast.show({ type: 'error', text1: 'Pick a subject', text2: 'Choose a subject from your exam.' });
      return;
    }

    const soundForDb: string | null = selectedSoundId === 'library_silence' ? null : selectedSoundId;

    const payload: StartFocusPayload = {
      planned_minutes: studyMinutes * sessionCount,
      subject: resolvedSubjectName,
      chapter: topic.trim() || null,
      session_type: timerMode,
      sound: soundForDb,
    };

    const result = await startSession(payload);
    if (!result.success) {
      Toast.show({ type: 'error', text1: 'Could not start', text2: result.error });
      return;
    }

    await stopPreview();

    navigation.navigate('ActiveFocus', {
      studyMinutes,
      breakMinutes,
      sessionCount,
      soundId: soundForDb,
      subject: resolvedSubjectName,
      chapter: topic.trim() || null,
      sessionType: timerMode,
      sessionCycleIndex: 0,
    });
  };

  const canStart = Boolean(resolvedSubjectName) && !loadingMutate;

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top + spacing.md }]}>
      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: insets.bottom + spacing.xxl }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.screenTitle, { color: colors.text, fontSize: typography.size.xl }]}>Ready to Focus? ⏱️</Text>

        <Text style={[styles.sectionLabel, { color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.lg }]}>
          Timer mode
        </Text>
        <View style={styles.modeGrid}>
          {TIMER_MODES.map((m) => {
            const selected = timerMode === m.key;
            return (
              <Pressable
                key={m.key}
                accessibilityRole="button"
                onPress={() => setTimerMode(m.key)}
                style={[
                  styles.modeCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: selected ? colors.primary : colors.border,
                    borderWidth: selected ? 2 : 1,
                  },
                ]}
              >
                {selected ? (
                  <View style={[styles.modeCheck, { backgroundColor: colors.primary }]}>
                    <Check color="#FFFFFF" size={14} strokeWidth={3} />
                  </View>
                ) : null}
                <Text style={{ fontSize: 22 }}>{m.emoji}</Text>
                <Text style={[styles.modeTitle, { color: colors.text, fontSize: typography.size.md }]}>{m.title}</Text>
                <Text style={[styles.modeSub, { color: colors.textMuted, fontSize: typography.size.xs }]}>{m.subtitle}</Text>
              </Pressable>
            );
          })}
        </View>

        {timerMode === 'custom' ? (
          <View style={{ marginTop: spacing.lg }}>
            <Text style={[styles.sectionLabel, { color: colors.textMuted, fontSize: typography.size.sm }]}>
              Study duration: {customStudy} min
            </Text>
            <Slider
              minimumValue={10}
              maximumValue={120}
              step={5}
              value={customStudy}
              onValueChange={setCustomStudy}
              minimumTrackTintColor={colors.primary}
              maximumTrackTintColor={colors.border}
              thumbTintColor={colors.primary}
            />
            <Text
              style={[
                styles.sectionLabel,
                { color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.md },
              ]}
            >
              Break duration: {customBreak} min
            </Text>
            <Slider
              minimumValue={1}
              maximumValue={30}
              step={1}
              value={customBreak}
              onValueChange={setCustomBreak}
              minimumTrackTintColor={colors.primary}
              maximumTrackTintColor={colors.border}
              thumbTintColor={colors.primary}
            />
          </View>
        ) : null}

        <Text style={[styles.sectionLabel, { color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.lg }]}>
          Sessions
        </Text>
        <View style={[styles.stepperRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Pressable
            accessibilityRole="button"
            hitSlop={12}
            onPress={() => setSessionCount((n) => Math.max(1, n - 1))}
            style={styles.stepperBtn}
          >
            <Minus color={colors.text} size={22} />
          </Pressable>
          <Text style={{ color: colors.text, fontSize: typography.size.lg, fontWeight: '700' }}>{sessionCount}</Text>
          <Pressable
            accessibilityRole="button"
            hitSlop={12}
            onPress={() => setSessionCount((n) => Math.min(8, n + 1))}
            style={styles.stepperBtn}
          >
            <Plus color={colors.text} size={22} />
          </Pressable>
        </View>
        <Text style={[{ color: colors.text, fontSize: typography.size.sm, marginTop: spacing.sm }]}>
          Total: {formatTotalMinutes(totalPlannedMinutes)} (including breaks)
        </Text>

        <Text style={[styles.sectionLabel, { color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.lg }]}>
          Subject <Text style={{ color: colors.danger }}>*</Text>
        </Text>
        {subjects.length ? (
          <>
            <TextInput
              value={subjectQuery}
              onChangeText={setSubjectQuery}
              placeholder="Search subject..."
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { color: colors.text, borderColor: colors.border, backgroundColor: colors.card, marginBottom: spacing.sm },
              ]}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pillRow}>
              {filteredSubjects.map((s) => {
                const active = subjectId === s.id;
                return (
                  <Pressable
                    key={s.id}
                    onPress={() => setSubjectId(s.id)}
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
                        color: active ? '#FFFFFF' : colors.text,
                        fontSize: typography.size.sm,
                        fontWeight: '600',
                      }}
                    >
                      {s.name}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            {subjectQuery.trim().length > 0 && !filteredSubjects.length ? (
              <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.xs }}>
                No subjects match your search.
              </Text>
            ) : null}
          </>
        ) : (
          <>
            <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginBottom: spacing.sm }}>
              No syllabus found for selected exam. Enter your subject manually.
            </Text>
            <TextInput
              value={customSubjectName}
              onChangeText={setCustomSubjectName}
              placeholder="Enter subject name"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                { color: colors.text, borderColor: colors.border, backgroundColor: colors.card },
              ]}
            />
          </>
        )}

        <Text style={[styles.sectionLabel, { color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.lg }]}>
          Chapter / topic (optional)
        </Text>
        <TextInput
          value={topic}
          onChangeText={setTopic}
          placeholder="What will you study?"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.input,
            { color: colors.text, borderColor: colors.border, backgroundColor: colors.card },
          ]}
        />

        <Text style={[styles.sectionLabel, { color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.lg }]}>
          Ambient sound
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.soundRow}>
          {FOCUS_AMBIENT_SOUNDS.map((sound) => {
            const locked = sound.premium && !isPremium;
            const previewDisabled = locked || !sound.previewUri;
            const selected = selectedSoundId === sound.id;
            const playing = playingSoundId === sound.id;
            return (
              <View
                key={sound.id}
                style={[
                  styles.soundCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: selected ? colors.primary : colors.border,
                    borderWidth: selected ? 2 : 1,
                  },
                ]}
              >
                <Pressable onPress={() => selectSound(sound)} style={styles.soundCardMain}>
                  <Text style={{ fontSize: 20 }}>{sound.emoji}</Text>
                  <Text style={{ color: colors.text, fontSize: typography.size.xs, fontWeight: '600', textAlign: 'center' }}>
                    {sound.label}
                    {sound.premium ? ' \u{1F512}' : ''}
                  </Text>
                  {sound.premium ? (
                    <View style={[styles.premiumBadge, { backgroundColor: colors.border }]}>
                      <Lock size={10} color={colors.textMuted} />
                      <Text style={{ color: colors.textMuted, fontSize: 10, fontWeight: '600', marginLeft: 4 }}>Premium</Text>
                    </View>
                  ) : (
                    <Text style={{ color: colors.success, fontSize: 10, fontWeight: '600' }}>Free</Text>
                  )}
                </Pressable>
                <Pressable
                  accessibilityLabel={
                    previewDisabled ? 'Preview unavailable' : playing ? 'Stop preview' : 'Play preview'
                  }
                  onPress={() => void togglePreview(sound)}
                  style={[
                    styles.previewBtn,
                    {
                      backgroundColor: previewDisabled ? colors.border : colors.primary + '22',
                    },
                  ]}
                  disabled={previewDisabled}
                >
                  {locked ? (
                    <Lock size={18} color={colors.textMuted} />
                  ) : !sound.previewUri ? (
                    <VolumeX size={18} color={colors.textMuted} />
                  ) : playing ? (
                    <Pause size={18} color={colors.primary} />
                  ) : (
                    <Play size={18} color={colors.primary} />
                  )}
                </Pressable>
              </View>
            );
          })}
        </ScrollView>

        <Animated.View style={[ctaAnimatedStyle, { marginTop: spacing.xl }]}>
          <Pressable accessibilityRole="button" disabled={!canStart} onPress={() => void onStart()} style={{ borderRadius: 16, overflow: 'hidden', opacity: canStart ? 1 : 0.5 }}>
            <LinearGradient
              colors={[colors.primary, colors.secondary]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0.25 }}
              style={styles.ctaGradient}
            >
              {loadingMutate ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={[styles.ctaLabel, { fontSize: typography.size.md }]}>Start Focus Session</Text>
              )}
            </LinearGradient>
          </Pressable>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollContent: { paddingHorizontal: 20 },
  screenTitle: { fontWeight: '800' },
  sectionLabel: { fontWeight: '600', marginBottom: 8 },
  modeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  modeCard: {
    width: '47%',
    borderRadius: 14,
    padding: 12,
    minHeight: 108,
    position: 'relative',
  },
  modeCheck: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeTitle: { fontWeight: '700', marginTop: 6 },
  modeSub: { marginTop: 4, lineHeight: 16 },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 28,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 12,
    marginTop: 4,
  },
  stepperBtn: { padding: 8 },
  pillRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
  },
  soundRow: { flexDirection: 'row', gap: 10, paddingVertical: 6 },
  soundCard: {
    width: 118,
    borderRadius: 14,
    overflow: 'hidden',
  },
  soundCardMain: { padding: 10, alignItems: 'center', gap: 4 },
  premiumBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    marginTop: 2,
  },
  previewBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(0,0,0,0.08)',
  },
  ctaGradient: {
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaLabel: { color: '#FFFFFF', fontWeight: '700' },
});
