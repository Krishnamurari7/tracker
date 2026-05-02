import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Droplets,
  Eye,
  Footprints,
  Lightbulb,
  Wind,
} from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react';
import {
  AppState,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, LinearGradient, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { FocusStackParamList } from '@/navigation/types';
import { useAppTheme } from '@/theme/ThemeProvider';

/** Short notification; volume kept low so it feels gentle at break end. */
const BREAK_CHIME_URI = 'https://assets.mixkit.co/sfx/preview/mixkit-positive-notification-951.mp3';

const RING_SIZE = 252;
const STROKE = 9;
const R = (RING_SIZE - STROKE) / 2;
const CX = RING_SIZE / 2;
const CY = RING_SIZE / 2;
const CIRC = 2 * Math.PI * R;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const AUTO_CONTINUE_MS = 3200;
const SUGGESTION_ROTATE_MS = 12000;

type SuggestionDef = {
  line: string;
  Icon: ComponentType<{ color: string; size?: number }>;
};

const BREAK_SUGGESTIONS: SuggestionDef[] = [
  { line: '\u{1F4AA} Do some stretches', Icon: Activity },
  { line: '\u{1F440} Look at something 20 feet away for 20 seconds (20-20-20 rule)', Icon: Eye },
  { line: '\u{1F4A7} Drink some water', Icon: Droplets },
  { line: '\u{1F6B6} Take a short walk', Icon: Footprints },
  { line: '\u{1F9D8} Take 5 deep breaths', Icon: Wind },
];

type TriviaItem = { q: string; a: string };

const TRIVIA: TriviaItem[] = [
  { q: 'Which planet is known as the Red Planet?', a: 'Mars — from iron oxide (rust) on its surface.' },
  { q: 'What is the chemical symbol for gold?', a: 'Au, from the Latin "aurum."' },
  { q: 'How many bones are in an adult human body (usually)?', a: '206 bones.' },
  { q: 'What is the largest ocean on Earth?', a: 'The Pacific Ocean.' },
  { q: 'Who wrote "Romeo and Juliet"?', a: 'William Shakespeare.' },
  { q: 'What is the speed of light in vacuum (approx.)?', a: 'About 300,000 km per second.' },
  { q: 'Which gas do plants take in for photosynthesis?', a: 'Carbon dioxide (CO₂).' },
  { q: 'What is the capital of Japan?', a: 'Tokyo.' },
  { q: 'In which year did India adopt its Constitution?', a: '1950 (26 January).' },
  { q: 'Who is known as the "Missile Man of India"?', a: 'A. P. J. Abdul Kalam.' },
  { q: 'Which river is considered the longest in India?', a: 'The Ganga (Ganges).' },
];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${pad2(s)}`;
}

export function BreakScreen() {
  const { colors, typography, spacing, resolvedScheme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<FocusStackParamList, 'Break'>>();
  const route = useRoute<RouteProp<FocusStackParamList, 'Break'>>();
  const {
    breakMinutes,
    sessionCycleIndex,
    studyMinutes,
    sessionCount,
    soundId,
    subject,
    chapter,
    sessionType,
  } = route.params;

  const totalSec = breakMinutes * 60;
  const [secondsLeft, setSecondsLeft] = useState(totalSec);
  const deadlineRef = useRef(Date.now() + totalSec * 1000);
  const finishedRef = useRef(false);
  const autoContinueRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [postBreak, setPostBreak] = useState(false);
  const [suggestionIndex, setSuggestionIndex] = useState(() =>
    Math.floor(Math.random() * BREAK_SUGGESTIONS.length),
  );
  const [quizOpen, setQuizOpen] = useState(false);
  const [showAnswer, setShowAnswer] = useState(false);
  const [triviaIndex] = useState(() => Math.floor(Math.random() * TRIVIA.length));

  const ringProgress = useSharedValue(totalSec > 0 ? 1 : 0);

  const trackStrokeColor =
    resolvedScheme === 'dark' ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)';

  const tealA = '#14b8a6';
  const tealB = '#10b981';

  const syncFromDeadline = useCallback(() => {
    const ms = deadlineRef.current - Date.now();
    setSecondsLeft(Math.max(0, Math.ceil(ms / 1000)));
  }, []);

  const clearAutoContinue = useCallback(() => {
    if (autoContinueRef.current) {
      clearTimeout(autoContinueRef.current);
      autoContinueRef.current = null;
    }
  }, []);

  const navigateToFocus = useCallback(() => {
    clearAutoContinue();
    navigation.replace('ActiveFocus', {
      studyMinutes,
      breakMinutes,
      sessionCount,
      soundId,
      subject,
      chapter,
      sessionType,
      sessionCycleIndex,
    });
  }, [
    breakMinutes,
    chapter,
    clearAutoContinue,
    navigation,
    sessionCount,
    sessionCycleIndex,
    sessionType,
    soundId,
    studyMinutes,
    subject,
  ]);

  const navigateToFocusRef = useRef(navigateToFocus);
  navigateToFocusRef.current = navigateToFocus;

  const playBreakCompleteChime = useCallback(async () => {
    try {
      await Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        allowsRecordingIOS: false,
        staysActiveInBackground: true,
      });
      const { sound } = await Audio.Sound.createAsync(
        { uri: BREAK_CHIME_URI },
        { shouldPlay: true, volume: 0.26 },
      );
      sound.setOnPlaybackStatusUpdate((st) => {
        if (st.isLoaded && 'didJustFinish' in st && st.didJustFinish) {
          void sound.unloadAsync();
        }
      });
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    return () => clearAutoContinue();
  }, [clearAutoContinue]);

  useEffect(() => {
    if (totalSec <= 0) {
      navigateToFocusRef.current();
      return;
    }
    deadlineRef.current = Date.now() + totalSec * 1000;
    setSecondsLeft(totalSec);
    finishedRef.current = false;
    setPostBreak(false);
    ringProgress.value = 1;
  }, [totalSec, ringProgress]);

  useEffect(() => {
    const id = setInterval(() => syncFromDeadline(), 500);
    return () => clearInterval(id);
  }, [syncFromDeadline]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') syncFromDeadline();
    });
    return () => sub.remove();
  }, [syncFromDeadline]);

  useEffect(() => {
    const id = setInterval(() => {
      setSuggestionIndex((prev) => {
        const n = BREAK_SUGGESTIONS.length;
        if (n <= 1) return 0;
        let next = Math.floor(Math.random() * n);
        while (next === prev) next = Math.floor(Math.random() * n);
        return next;
      });
    }, SUGGESTION_ROTATE_MS);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const ratio = totalSec > 0 ? secondsLeft / totalSec : 0;
    ringProgress.value = withTiming(ratio, { duration: 420, easing: Easing.out(Easing.cubic) });
  }, [ringProgress, secondsLeft, totalSec]);

  const animatedRingProps = useAnimatedProps(() => ({
    strokeDashoffset: CIRC * (1 - ringProgress.value),
  }));

  useEffect(() => {
    if (totalSec <= 0) return;
    if (secondsLeft > 0 || finishedRef.current) return;
    finishedRef.current = true;
    void (async () => {
      await playBreakCompleteChime();
      try {
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } catch {
        /* ignore */
      }
      setPostBreak(true);
      autoContinueRef.current = setTimeout(() => navigateToFocus(), AUTO_CONTINUE_MS);
    })();
  }, [secondsLeft, totalSec, navigateToFocus, playBreakCompleteChime]);

  const suggestion = BREAK_SUGGESTIONS[suggestionIndex]!;
  const SuggestionIcon = suggestion.Icon;
  const trivia = TRIVIA[triviaIndex]!;
  const nextSessionNum = sessionCycleIndex + 1;

  const centerColor = resolvedScheme === 'dark' ? '#FFFFFF' : colors.text;

  const onSkip = () => {
    finishedRef.current = true;
    clearAutoContinue();
    navigateToFocus();
  };

  const onContinueFromModal = () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    navigateToFocus();
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.background, paddingTop: insets.top + spacing.md }]}>
      <StatusBar style={resolvedScheme === 'dark' ? 'light' : 'dark'} />

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + spacing.xl, paddingHorizontal: spacing.lg },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text
          style={[
            styles.headerTitle,
            { color: colors.text, fontSize: typography.size.xl, fontWeight: '800' },
          ]}
        >
          Take a Break! {'\u{1F9D8}'}
        </Text>
        {!postBreak ? (
          <Text
            style={[
              styles.headerCountdown,
              { color: tealA, fontSize: typography.size.lg, marginTop: spacing.xs, fontWeight: '800' },
            ]}
          >
            {formatClock(secondsLeft)}
          </Text>
        ) : null}
        <Text
          style={[
            styles.subMeta,
            { color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.xs },
          ]}
        >
          Next: Session {nextSessionNum} of {sessionCount}
        </Text>

        <View style={[styles.ringSection, { marginTop: spacing.lg }]}>
          <View style={styles.ringWrap}>
            <Svg width={RING_SIZE} height={RING_SIZE}>
              <Defs>
                <LinearGradient id="breakRingGrad" x1="0" y1="0" x2="1" y2="1">
                  <Stop offset="0" stopColor={tealA} />
                  <Stop offset="1" stopColor={tealB} />
                </LinearGradient>
              </Defs>
              <G transform={`rotate(-90 ${CX} ${CY})`}>
                <Circle
                  cx={CX}
                  cy={CY}
                  r={R}
                  stroke={trackStrokeColor}
                  strokeWidth={STROKE}
                  fill="none"
                  strokeLinecap="round"
                  strokeDasharray={`${CIRC} ${CIRC}`}
                />
                <AnimatedCircle
                  cx={CX}
                  cy={CY}
                  r={R}
                  stroke="url(#breakRingGrad)"
                  strokeWidth={STROKE}
                  fill="none"
                  strokeLinecap="round"
                  strokeDasharray={`${CIRC} ${CIRC}`}
                  animatedProps={animatedRingProps}
                />
              </G>
            </Svg>
            <View style={styles.ringInner} pointerEvents="none">
              <Text
                style={[
                  styles.timeText,
                  { color: centerColor, fontSize: typography.size.xxl + 6 },
                ]}
              >
                {formatClock(secondsLeft)}
              </Text>
              <Text style={[styles.timeHint, { color: colors.textMuted, fontSize: typography.size.xs }]}>
                Time remaining
              </Text>
            </View>
          </View>
        </View>

        <View
          style={[
            styles.suggestionCard,
            {
              backgroundColor: resolvedScheme === 'dark' ? 'rgba(20,184,166,0.12)' : 'rgba(16,185,129,0.08)',
              borderColor: resolvedScheme === 'dark' ? 'rgba(20,184,166,0.35)' : 'rgba(16,185,129,0.28)',
              marginTop: spacing.lg,
            },
          ]}
        >
          <View style={[styles.suggestionIconWrap, { backgroundColor: 'rgba(20,184,166,0.2)' }]}>
            <SuggestionIcon color={tealA} size={28} />
          </View>
          <Text style={[styles.suggestionText, { color: colors.text, fontSize: typography.size.md }]}>
            {suggestion.line}
          </Text>
        </View>

        <View style={{ marginTop: spacing.lg }}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: quizOpen }}
            onPress={() => {
              setQuizOpen((o) => !o);
              setShowAnswer(false);
              void Haptics.selectionAsync().catch(() => {});
            }}
            style={({ pressed }) => [
              styles.quizHeader,
              {
                borderColor: colors.border,
                backgroundColor: colors.card,
                opacity: pressed ? 0.92 : 1,
              },
            ]}
          >
            <Lightbulb color={tealB} size={20} />
            <Text style={[styles.quizHeaderText, { color: colors.text, fontSize: typography.size.sm }]}>
              Want a brain teaser while you rest?
            </Text>
            {quizOpen ? (
              <ChevronUp color={colors.textMuted} size={18} />
            ) : (
              <ChevronDown color={colors.textMuted} size={18} />
            )}
          </Pressable>
          {quizOpen ? (
            <View
              style={[
                styles.quizBody,
                { borderColor: colors.border, backgroundColor: colors.card },
              ]}
            >
              <Text style={[styles.triviaQ, { color: colors.text, fontSize: typography.size.sm }]}>
                {trivia.q}
              </Text>
              <Text style={[styles.forFun, { color: colors.textMuted, fontSize: typography.size.xs }]}>
                Just for fun — not graded.
              </Text>
              {showAnswer ? (
                <Text style={[styles.triviaA, { color: tealB, fontSize: typography.size.sm }]}>
                  {trivia.a}
                </Text>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setShowAnswer(true)}
                  style={({ pressed }) => [
                    styles.revealBtn,
                    { borderColor: tealA, opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  <Text style={{ color: tealA, fontSize: typography.size.xs, fontWeight: '700' }}>
                    Reveal answer
                  </Text>
                </Pressable>
              )}
            </View>
          ) : null}
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={onSkip}
          style={({ pressed }) => [
            styles.skip,
            { borderColor: colors.border, opacity: pressed ? 0.85 : 1, marginTop: spacing.xl },
          ]}
        >
          <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, fontWeight: '600' }}>
            Skip Break
          </Text>
        </Pressable>
      </ScrollView>

      <Modal visible={postBreak} transparent animationType="fade" statusBarTranslucent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { backgroundColor: colors.card, padding: spacing.lg }]}>
            <Text style={[styles.modalTitle, { color: colors.text, fontSize: typography.size.lg }]}>
              Ready for next session?
            </Text>
            <Text
              style={[
                styles.modalBody,
                { color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.sm },
              ]}
            >
              Your break is done. Continue when you are ready — or wait a moment and we will move you
              forward automatically.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={onContinueFromModal}
              style={({ pressed }) => [
                styles.modalCta,
                {
                  backgroundColor: tealB,
                  marginTop: spacing.lg,
                  opacity: pressed ? 0.9 : 1,
                },
              ]}
            >
              <Text style={{ color: '#fff', fontSize: typography.size.md, fontWeight: '800' }}>
                Continue focus
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scrollContent: { flexGrow: 1, alignItems: 'center' },
  headerTitle: { textAlign: 'center' },
  headerCountdown: { textAlign: 'center', fontVariant: ['tabular-nums'] },
  subMeta: { textAlign: 'center', fontWeight: '600' },
  ringSection: { alignItems: 'center' },
  ringWrap: { width: RING_SIZE, height: RING_SIZE, alignItems: 'center', justifyContent: 'center' },
  ringInner: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  timeText: { fontWeight: '800', fontVariant: ['tabular-nums'] },
  timeHint: { marginTop: 8, fontWeight: '600', letterSpacing: 0.3 },
  suggestionCard: {
    width: '100%',
    maxWidth: 400,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  suggestionIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  suggestionText: { flex: 1, lineHeight: 22, fontWeight: '600' },
  quizHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  quizHeaderText: { flex: 1, fontWeight: '700' },
  quizBody: {
    marginTop: 8,
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  triviaQ: { fontWeight: '700', lineHeight: 20 },
  forFun: { marginTop: 8, fontStyle: 'italic' },
  triviaA: { marginTop: 12, lineHeight: 20, fontWeight: '600' },
  revealBtn: {
    alignSelf: 'flex-start',
    marginTop: 12,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    backgroundColor: 'transparent',
  },
  skip: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 12,
    borderWidth: 1,
    alignSelf: 'center',
    backgroundColor: 'transparent',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: { width: '100%', maxWidth: 360, borderRadius: 20 },
  modalTitle: { fontWeight: '800', textAlign: 'center' },
  modalBody: { textAlign: 'center', lineHeight: 20 },
  modalCta: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 14,
  },
});
