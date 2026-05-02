import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import Slider from '@react-native-community/slider';
import { Audio } from 'expo-av';
import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  AppState,
  type AppStateStatus,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, G, LinearGradient, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { FocusStackParamList } from '@/navigation/types';
import { FOCUS_AMBIENT_SOUNDS } from '@/screens/focus/FocusSetupScreen';
import { showAfterFocusSessionInterstitial } from '@/services/interstitialAdService';
import { useFocusStore } from '@/stores/focusStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAppTheme } from '@/theme/ThemeProvider';

const CELEBRATION_SOUND_URI = 'https://assets.mixkit.co/sfx/preview/mixkit-achievement-bell-600.mp3';

const RING_SIZE = 288;
const STROKE = 8;
const R = (RING_SIZE - STROKE) / 2;
const CX = RING_SIZE / 2;
const CY = RING_SIZE / 2;
const CIRC = 2 * Math.PI * R;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${m}:${pad2(s)}`;
}

export function ActiveFocusScreen() {
  const { colors, typography, spacing, resolvedScheme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<FocusStackParamList, 'ActiveFocus'>>();
  const route = useRoute<RouteProp<FocusStackParamList, 'ActiveFocus'>>();
  const {
    studyMinutes,
    breakMinutes,
    sessionCount,
    soundId,
    subject,
    chapter,
    sessionType,
    sessionCycleIndex,
  } = route.params;

  const endSession = useFocusStore((s) => s.endSession);
  const activeSession = useFocusStore((s) => s.activeSession);
  const pauseSession = useFocusStore((s) => s.pauseSession);
  const resumeSession = useFocusStore((s) => s.resumeSession);
  const isPremium = useSubscriptionStore((s) => s.isPremium);

  const totalStudySeconds = studyMinutes * 60;
  const [secondsLeft, setSecondsLeft] = useState(totalStudySeconds);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.65);

  const deadlineRef = useRef<number | null>(null);
  const tickIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pauseRemainingMsRef = useRef<number | null>(null);
  const isPausedRef = useRef(false);
  const finishedRef = useRef(false);
  const ambientRef = useRef<Audio.Sound | null>(null);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);
  const mutedRef = useRef(muted);
  const volumeRef = useRef(volume);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);

  const ringProgress = useSharedValue(1);
  const pausedPulse = useSharedValue(1);
  const pausedOpacity = useSharedValue(0);

  const trackStrokeColor =
    resolvedScheme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)';

  const immersiveBackground =
    resolvedScheme === 'dark' ? '#07080c' : colors.background;

  const sessionDisplay = sessionCycleIndex + 1;
  const sessionTypeLabel = sessionType.replace(/_/g, ' ');

  const stopAmbient = useCallback(async () => {
    try {
      if (ambientRef.current) {
        await ambientRef.current.stopAsync();
        await ambientRef.current.unloadAsync();
        ambientRef.current = null;
      }
    } catch {
      ambientRef.current = null;
    }
  }, []);

  const applyAmbientVolume = useCallback(async () => {
    const s = ambientRef.current;
    if (!s) return;
    try {
      const v = muted ? 0 : volume;
      await s.setVolumeAsync(v);
    } catch {
      /* ignore */
    }
  }, [muted, volume]);

  const startAmbient = useCallback(async () => {
    await stopAmbient();
    if (!soundId) return;
    const def = FOCUS_AMBIENT_SOUNDS.find((x) => x.id === soundId);
    if (!def?.previewUri) return;
    if (def.premium && !isPremium) return;
    await Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      allowsRecordingIOS: false,
      staysActiveInBackground: true,
    });
    try {
      const { sound } = await Audio.Sound.createAsync(
        { uri: def.previewUri },
        { shouldPlay: true, isLooping: true, volume: 0.65 },
      );
      ambientRef.current = sound;
      try {
        await sound.setVolumeAsync(mutedRef.current ? 0 : volumeRef.current);
      } catch {
        /* ignore */
      }
    } catch {
      /* ignore */
    }
  }, [isPremium, soundId, stopAmbient]);

  useEffect(() => {
    void startAmbient();
    return () => {
      void stopAmbient();
    };
  }, [soundId, startAmbient, stopAmbient]);

  useEffect(() => {
    void applyAmbientVolume();
  }, [applyAmbientVolume]);

  useEffect(() => {
    isPausedRef.current = paused;
  }, [paused]);

  const resetBlockTimer = useCallback(() => {
    finishedRef.current = false;
    pauseRemainingMsRef.current = null;
    deadlineRef.current = Date.now() + totalStudySeconds * 1000;
    setPaused(false);
    setSecondsLeft(totalStudySeconds);
    ringProgress.value = 1;
  }, [ringProgress, totalStudySeconds]);

  useEffect(() => {
    resetBlockTimer();
  }, [sessionCycleIndex, studyMinutes, resetBlockTimer]);

  const syncFromDeadline = useCallback(() => {
    if (deadlineRef.current == null) return;
    const sec = Math.max(0, Math.ceil((deadlineRef.current - Date.now()) / 1000));
    setSecondsLeft(sec);
  }, []);

  useEffect(() => {
    if (tickIntervalRef.current) {
      clearInterval(tickIntervalRef.current);
      tickIntervalRef.current = null;
    }
    if (paused) return;
    tickIntervalRef.current = setInterval(() => syncFromDeadline(), 250);
    return () => {
      if (tickIntervalRef.current) {
        clearInterval(tickIntervalRef.current);
        tickIntervalRef.current = null;
      }
    };
  }, [paused, syncFromDeadline]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      appStateRef.current = next;
      if (next === 'active' && !isPausedRef.current) syncFromDeadline();
    });
    return () => sub.remove();
  }, [syncFromDeadline]);

  useEffect(() => {
    const ratio = totalStudySeconds > 0 ? secondsLeft / totalStudySeconds : 0;
    ringProgress.value = withTiming(ratio, { duration: 420, easing: Easing.out(Easing.cubic) });
  }, [ringProgress, secondsLeft, totalStudySeconds]);

  useEffect(() => {
    if (paused) {
      pausedOpacity.value = withTiming(1, { duration: 200 });
      pausedPulse.value = withRepeat(
        withSequence(
          withTiming(1.06, { duration: 900, easing: Easing.inOut(Easing.ease) }),
          withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) }),
        ),
        -1,
        true,
      );
    } else {
      pausedOpacity.value = withTiming(0, { duration: 200 });
      pausedPulse.value = withTiming(1, { duration: 200 });
    }
  }, [paused, pausedOpacity, pausedPulse]);

  const pausedLabelStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pausedPulse.value }],
    opacity: pausedOpacity.value,
  }));

  const animatedRingProps = useAnimatedProps(() => ({
    strokeDashoffset: CIRC * (1 - ringProgress.value),
  }));

  const playCelebration = useCallback(async () => {
    try {
      await Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        allowsRecordingIOS: false,
        staysActiveInBackground: true,
      });
      const { sound } = await Audio.Sound.createAsync(
        { uri: CELEBRATION_SOUND_URI },
        { shouldPlay: true, volume: 0.85 },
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

  const runStudyComplete = useCallback(async () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    await stopAmbient();
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      /* ignore */
    }
    await playCelebration();

    const idx = sessionCycleIndex;
    if (idx < sessionCount - 1) {
      navigation.replace('Break', {
        studyMinutes,
        breakMinutes,
        sessionCount,
        soundId,
        subject,
        chapter,
        sessionType,
        sessionCycleIndex: idx + 1,
      });
      return;
    }

    const totalMins = Math.max(1, studyMinutes * sessionCount);
    await endSession({ completed: true, actual_minutes: totalMins });
    if (!isPremium) {
      await showAfterFocusSessionInterstitial();
    }
    navigation.replace('SessionSummary', {
      completedSessionCount: sessionCount,
      plannedSessionCount: sessionCount,
      sessionId: activeSession?.id,
    });
  }, [
    activeSession?.id,
    breakMinutes,
    chapter,
    endSession,
    isPremium,
    navigation,
    playCelebration,
    sessionCount,
    sessionCycleIndex,
    sessionType,
    soundId,
    stopAmbient,
    studyMinutes,
    subject,
  ]);

  useEffect(() => {
    if (paused || finishedRef.current) return;
    if (secondsLeft > 0) return;
    void runStudyComplete();
  }, [paused, runStudyComplete, secondsLeft]);

  const studiedMinutesForConfirm = useMemo(() => {
    const blockSec = studyMinutes * 60;
    const elapsedThis = Math.max(0, blockSec - secondsLeft);
    const prior = sessionCycleIndex * blockSec;
    return Math.max(1, Math.round((prior + elapsedThis) / 60));
  }, [secondsLeft, sessionCycleIndex, studyMinutes]);

  const confirmEndEarly = useCallback(async () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    await stopAmbient();
    await endSession({ completed: false, actual_minutes: studiedMinutesForConfirm });
    if (!isPremium) {
      await showAfterFocusSessionInterstitial();
    }
    navigation.replace('SessionSummary', {
      completedSessionCount: sessionCycleIndex,
      plannedSessionCount: sessionCount,
      sessionId: activeSession?.id,
    });
  }, [activeSession?.id, endSession, isPremium, navigation, stopAmbient, studiedMinutesForConfirm]);

  const onPressEndSession = useCallback(() => {
    Alert.alert(
      'End session early?',
      `You've studied ${studiedMinutesForConfirm} minutes.`,
      [
        { text: 'Continue', style: 'cancel' },
        { text: 'End Session', style: 'destructive', onPress: () => void confirmEndEarly() },
      ],
    );
  }, [confirmEndEarly, studiedMinutesForConfirm]);

  useEffect(() => {
    const sub = navigation.addListener('beforeRemove', (e) => {
      if (finishedRef.current) return;
      e.preventDefault();
      const blockSec = studyMinutes * 60;
      const elapsedThis = Math.max(0, blockSec - secondsLeft);
      const prior = sessionCycleIndex * blockSec;
      const mins = Math.max(1, Math.round((prior + elapsedThis) / 60));
      Alert.alert('Leave focus session?', 'Your timer is still running.', [
        { text: 'Stay', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              finishedRef.current = true;
              await stopAmbient();
              await endSession({ completed: false, actual_minutes: mins });
              navigation.dispatch(e.data.action);
            })();
          },
        },
      ]);
    });
    return sub;
  }, [endSession, navigation, secondsLeft, sessionCycleIndex, stopAmbient, studyMinutes]);

  const togglePause = useCallback(async () => {
    if (paused) {
      const ms = pauseRemainingMsRef.current ?? 0;
      deadlineRef.current = Date.now() + ms;
      pauseRemainingMsRef.current = null;
      setPaused(false);
      void resumeSession();
      try {
        if (ambientRef.current && soundId && !muted) {
          await ambientRef.current.playAsync();
        }
      } catch {
        /* ignore */
      }
      return;
    }

    if (deadlineRef.current != null) {
      pauseRemainingMsRef.current = Math.max(0, deadlineRef.current - Date.now());
      deadlineRef.current = null;
    }
    setPaused(true);
    void pauseSession();
    try {
      await ambientRef.current?.pauseAsync();
    } catch {
      /* ignore */
    }
  }, [muted, pauseSession, paused, resumeSession, soundId]);

  const centerTimeColor = resolvedScheme === 'dark' ? '#FFFFFF' : colors.text;
  const metaTextColor = resolvedScheme === 'dark' ? 'rgba(255,255,255,0.72)' : colors.textMuted;
  const subjectColor = resolvedScheme === 'dark' ? '#FFFFFF' : colors.text;

  return (
    <View style={[styles.root, { backgroundColor: immersiveBackground, paddingTop: insets.top + spacing.sm }]}>
      <StatusBar style={resolvedScheme === 'dark' ? 'light' : 'dark'} />

      <View style={[styles.topBar, { paddingHorizontal: spacing.lg }]}>
        <View style={{ flex: 1 }} />
        <View style={styles.soundCluster}>
          <Slider
            style={styles.volumeSlider}
            minimumValue={0}
            maximumValue={1}
            value={volume}
            onValueChange={(v) => {
              setVolume(v);
              if (v > 0 && muted) setMuted(false);
            }}
            minimumTrackTintColor={colors.primary}
            maximumTrackTintColor={trackStrokeColor}
            thumbTintColor={colors.primary}
            disabled={!soundId}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={muted ? 'Unmute ambient' : 'Mute ambient'}
            accessibilityHint="Adjust volume with the slider beside this control"
            hitSlop={10}
            onPress={() => setMuted((m) => !m)}
            style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.75 : 1 }]}
          >
            {muted ? (
              <VolumeX color={metaTextColor} size={22} />
            ) : (
              <Volume2 color={resolvedScheme === 'dark' ? '#FFFFFF' : colors.text} size={22} />
            )}
          </Pressable>
        </View>
      </View>

      <View style={styles.center}>
        <View style={styles.ringWrap}>
          <Svg width={RING_SIZE} height={RING_SIZE}>
            <Defs>
              <LinearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor={colors.primary} />
                <Stop offset="1" stopColor={colors.secondary} />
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
                stroke="url(#ringGrad)"
                strokeWidth={STROKE}
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${CIRC} ${CIRC}`}
                animatedProps={animatedRingProps}
              />
            </G>
          </Svg>

          <View style={styles.ringInner} pointerEvents="none">
            <Text style={[styles.timeText, { color: centerTimeColor, fontSize: typography.size.xxl + 8 }]}>{formatClock(secondsLeft)}</Text>
            <Text style={[styles.sessionMeta, { color: metaTextColor, fontSize: typography.size.sm }]}>
              Session {sessionDisplay} of {sessionCount}
            </Text>
            <Text style={[styles.subjectLine, { color: subjectColor, fontSize: typography.size.md }]} numberOfLines={1}>
              {subject}
            </Text>
            {chapter ? (
              <Text style={[styles.topicLine, { color: metaTextColor, fontSize: typography.size.sm }]} numberOfLines={2}>
                {chapter}
              </Text>
            ) : (
              <Text style={[styles.topicLine, { color: metaTextColor, fontSize: typography.size.xs, textTransform: 'capitalize' }]}>
                {sessionTypeLabel}
              </Text>
            )}
          </View>
        </View>
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + spacing.lg, paddingHorizontal: spacing.lg }]}>
        {paused ? (
          <Animated.Text style={[styles.pausedLabel, { color: metaTextColor, fontSize: typography.size.sm }, pausedLabelStyle]}>
            Paused
          </Animated.Text>
        ) : (
          <View style={{ height: 22 }} />
        )}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={paused ? 'Resume timer' : 'Pause timer'}
          onPress={() => void togglePause()}
          style={({ pressed }) => [
            styles.mainControl,
            {
              borderColor: colors.primary,
              backgroundColor: resolvedScheme === 'dark' ? 'rgba(255,255,255,0.06)' : colors.card,
              opacity: pressed ? 0.9 : 1,
            },
          ]}
        >
          {paused ? <Play color={colors.primary} size={34} /> : <Pause color={colors.primary} size={34} />}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={onPressEndSession}
          style={({ pressed }) => [
            styles.endOutline,
            { borderColor: colors.danger, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <Text style={{ color: colors.danger, fontSize: typography.size.sm, fontWeight: '700' }}>End Session</Text>
        </Pressable>

        <View style={[styles.dotsRow, { marginTop: spacing.lg }]}>
          {Array.from({ length: sessionCount }).map((_, i) => {
            const done = i < sessionCycleIndex;
            const current = i === sessionCycleIndex;
            return (
              <View
                key={i}
                style={[
                  styles.dot,
                  {
                    backgroundColor: done ? colors.primary : 'transparent',
                    borderColor: current ? colors.secondary : done ? colors.primary : metaTextColor,
                    borderWidth: current ? 2 : done ? 0 : 2,
                    opacity: current ? 1 : done ? 1 : 0.55,
                    transform: [{ scale: current ? 1.12 : 1 }],
                  },
                ]}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', minHeight: 44 },
  soundCluster: { flexDirection: 'row', alignItems: 'center', gap: 10, maxWidth: 200 },
  volumeSlider: { flex: 1, minWidth: 120, maxWidth: 148, height: 36 },
  iconBtn: { padding: 6 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  ringWrap: { width: RING_SIZE, height: RING_SIZE, alignItems: 'center', justifyContent: 'center' },
  ringInner: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 },
  timeText: { fontWeight: '800', fontVariant: ['tabular-nums'] },
  sessionMeta: { marginTop: 10, fontWeight: '600' },
  subjectLine: { marginTop: 14, fontWeight: '700', textAlign: 'center' },
  topicLine: { marginTop: 6, textAlign: 'center', lineHeight: 20 },
  bottom: { alignItems: 'center' },
  pausedLabel: { fontWeight: '700', letterSpacing: 0.6, marginBottom: 6 },
  mainControl: {
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  endOutline: {
    marginTop: 18,
    paddingVertical: 11,
    paddingHorizontal: 22,
    borderRadius: 12,
    borderWidth: 1.5,
    backgroundColor: 'transparent',
  },
  dotsRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dot: { width: 11, height: 11, borderRadius: 6 },
});
