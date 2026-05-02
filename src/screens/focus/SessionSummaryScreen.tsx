import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { CompositeNavigationProp, RouteProp } from '@react-navigation/native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import * as Sharing from 'expo-sharing';
import { StatusBar } from 'expo-status-bar';
import { Home, Play, Share2, Star } from 'lucide-react-native';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Easing,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient as SvgLinearGradient, Stop } from 'react-native-svg';
import ViewShot from 'react-native-view-shot';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { supabase } from '@/lib/supabase';
import type { FocusStackParamList, MainTabParamList } from '@/navigation/types';
import { showRewardedForPerk } from '@/services/rewardedAdService';
import { computeFocusScore, syncFocusSessionSummary, updateFocusStudyLogRating } from '@/services/sessionSummaryService';
import { useAuthStore } from '@/stores/authStore';
import { useFocusStore } from '@/stores/focusStore';
import { useStudyLogStore } from '@/stores/studyLogStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { FocusSession } from '@/types/database.types';
import Toast from 'react-native-toast-message';

const { width: SCREEN_W } = Dimensions.get('window');

function formatVerboseMinutes(total: number): string {
  const n = Math.max(0, Math.round(total));
  const h = Math.floor(n / 60);
  const m = n % 60;
  const parts: string[] = [];
  if (h > 0) parts.push(`${h} hour${h === 1 ? '' : 's'}`);
  if (m > 0) parts.push(`${m} minute${m === 1 ? '' : 's'}`);
  return parts.join(' ') || '0 minutes';
}

function formatShortDuration(minutes: number): string {
  const n = Math.max(0, Math.round(minutes));
  const h = Math.floor(n / 60);
  const m = n % 60;
  if (h <= 0) return `${m}m`;
  if (m <= 0) return `${h}h`;
  return `${h}h ${m}m`;
}

function focusTier(score: number): { label: string; color: string } {
  if (score >= 90) return { label: '\u{1F7E2} Excellent', color: '#22c55e' };
  if (score >= 70) return { label: '\u{1F7E1} Good', color: '#ca8a04' };
  if (score >= 50) return { label: '\u{1F7E0} Fair', color: '#ea580c' };
  return { label: '\u{1F534} Needs Improvement', color: '#dc2626' };
}

const SCORE_RING = 112;
const SCORE_STROKE = 10;
const SCORE_R = (SCORE_RING - SCORE_STROKE) / 2;
const SCORE_CX = SCORE_RING / 2;
const SCORE_CY = SCORE_RING / 2;
const SCORE_CIRC = 2 * Math.PI * SCORE_R;

const ConfettiLayer = memo(function ConfettiLayer() {
  const count = 28;
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        key: i,
        left: Math.random() * (SCREEN_W - 16),
        delay: Math.random() * 280,
        rotate: `${Math.random() * 720 - 360}deg`,
        color: ['#f472b6', '#fbbf24', '#34d399', '#60a5fa', '#a78bfa', '#fb7185'][i % 6]!,
        duration: 2200 + Math.random() * 900,
        fallY: 520 + Math.random() * 120,
        driftX: (Math.random() - 0.5) * 160,
      })),
    [],
  );

  const anims = useRef(pieces.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    const runs = pieces.map((p, i) =>
      Animated.timing(anims[i]!, {
        toValue: 1,
        duration: p.duration,
        delay: p.delay,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    );
    Animated.parallel(runs).start();
  }, [anims, pieces]);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => {
        const a = anims[i]!;
        const translateY = a.interpolate({ inputRange: [0, 1], outputRange: [-40, p.fallY] });
        const translateX = a.interpolate({ inputRange: [0, 1], outputRange: [0, p.driftX] });
        const opacity = a.interpolate({ inputRange: [0, 0.12, 1], outputRange: [0, 1, 0.85] });
        return (
          <Animated.View
            key={p.key}
            style={{
              position: 'absolute',
              top: 0,
              left: p.left,
              width: 10,
              height: 10,
              borderRadius: 3,
              backgroundColor: p.color,
              opacity,
              transform: [{ translateY }, { translateX }, { rotate: p.rotate }],
            }}
          />
        );
      })}
    </View>
  );
});

type Nav = CompositeNavigationProp<
  NativeStackNavigationProp<FocusStackParamList, 'SessionSummary'>,
  BottomTabNavigationProp<MainTabParamList>
>;

export function SessionSummaryScreen() {
  const { colors, typography, spacing, resolvedScheme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const route = useRoute<RouteProp<FocusStackParamList, 'SessionSummary'>>();
  const completedSessionCount = route.params.completedSessionCount;
  const plannedSessionCount = route.params.plannedSessionCount;
  const targetSessionId = route.params.sessionId;

  const sessionHistory = useFocusStore((s) => s.sessionHistory);
  const fetchLogs = useStudyLogStore((s) => s.fetchLogs);
  const todayLogs = useStudyLogStore((s) => s.todayLogs);
  const refreshSession = useAuthStore((s) => s.refreshSession);
  const user = useAuthStore((s) => s.user);
  const isPremium = useSubscriptionStore((s) => s.isPremium);

  const shareRef = useRef<ViewShot>(null);

  const [syncing, setSyncing] = useState(true);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [focusScore, setFocusScore] = useState(0);
  const [studyLogId, setStudyLogId] = useState<string | null>(null);
  const [rating, setRating] = useState(0);
  const [sharing, setSharing] = useState(false);
  const [resolvedSession, setResolvedSession] = useState<FocusSession | null>(null);

  useEffect(() => {
    let cancelled = false;
    const loadSession = async () => {
      if (!targetSessionId) {
        setResolvedSession(sessionHistory[0] ?? null);
        return;
      }
      const fromHistory = sessionHistory.find((s) => s.id === targetSessionId) ?? null;
      if (fromHistory) {
        setResolvedSession(fromHistory);
        return;
      }
      const { data, error } = await supabase
        .from('focus_sessions')
        .select('*')
        .eq('id', targetSessionId)
        .maybeSingle();
      if (cancelled) return;
      if (error || !data) {
        setResolvedSession(sessionHistory[0] ?? null);
        return;
      }
      setResolvedSession(data);
    };
    void loadSession();
    return () => {
      cancelled = true;
    };
  }, [sessionHistory, targetSessionId]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!resolvedSession?.id) {
        setSyncError('No session data found.');
        setSyncing(false);
        return;
      }
      setFocusScore(computeFocusScore(resolvedSession));
      const result = await syncFocusSessionSummary(resolvedSession);
      if (cancelled) return;
      if (!result.success) {
        Toast.show({ type: 'error', text1: 'Sync issue', text2: result.error });
        setSyncing(false);
        return;
      }
      setFocusScore(result.focusScore);
      setStudyLogId(result.studyLogId);
      await fetchLogs();
      await refreshSession();
      setSyncing(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchLogs, refreshSession, resolvedSession?.id]);

  const totalStudyMinutes = resolvedSession?.actual_minutes ?? 0;
  const pauseCount = resolvedSession?.pause_count ?? 0;
  const subjectLine = resolvedSession?.subject?.trim() ? resolvedSession.subject : 'Study session';
  const topicLine = resolvedSession?.chapter?.trim()
    ? `${subjectLine} — ${resolvedSession.chapter}`
    : subjectLine;

  const todayMinutes = useMemo(
    () => todayLogs.reduce((a, l) => a + (l.duration_minutes ?? 0), 0),
    [todayLogs],
  );

  const dailyGoalMinutes = Math.max(1, Math.round((user?.daily_goal_hours ?? 2) * 60));
  const goalProgress = Math.min(1, todayMinutes / dailyGoalMinutes);
  const reachedDailyGoal = todayMinutes >= dailyGoalMinutes;
  const minutesBeforeThisSession = Math.max(0, todayMinutes - totalStudyMinutes);
  const sessionHelpedReachDailyGoal = reachedDailyGoal && minutesBeforeThisSession < dailyGoalMinutes;
  const streak = user?.streak_count ?? 0;

  const tier = focusTier(focusScore);
  const ringProgress = focusScore / 100;
  const dashOffset = SCORE_CIRC * (1 - ringProgress);

  const onRate = useCallback(
    async (stars: number) => {
      try {
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
      } catch {
        /* ignore */
      }
      setRating(stars);
      if (studyLogId) {
        const r = await updateFocusStudyLogRating(studyLogId, stars);
        if (!r.success) {
          Toast.show({ type: 'error', text1: 'Could not save rating', text2: r.error });
        }
      }
    },
    [studyLogId],
  );

  const onStartAnother = useCallback(() => {
    navigation.reset({ index: 0, routes: [{ name: 'FocusSetup' }] });
  }, [navigation]);

  const onGoHome = useCallback(() => {
    navigation.getParent()?.navigate('HomeTab', { screen: 'Home' });
  }, [navigation]);

  const onWatchAdForAnalytics = useCallback(() => {
    void (async () => {
      const ok = await showRewardedForPerk('focus_analytics');
      if (ok) {
        Toast.show({
          type: 'success',
          text1: 'Focus analytics unlocked',
          text2: 'Charts stay open for 24 hours. Open Stats → Focus analytics anytime.',
          visibilityTime: 4500,
        });
        return;
      }
      Toast.show({
        type: 'error',
        text1: 'Ad not available',
        text2: 'Try again in a moment.',
      });
    })();
  }, []);

  const onShareProgress = useCallback(async () => {
    try {
      setSharing(true);
      const uri = await shareRef.current?.capture?.();
      if (!uri) {
        Toast.show({ type: 'error', text1: 'Could not create image' });
        return;
      }
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share your focus progress' });
      } else {
        Toast.show({ type: 'info', text1: 'Sharing is not available on this device' });
      }
    } catch {
      Toast.show({ type: 'error', text1: 'Share failed' });
    } finally {
      setSharing(false);
    }
  }, []);

  if (syncError && !resolvedSession) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background, padding: spacing.lg }]}>
        <StatusBar style={resolvedScheme === 'dark' ? 'light' : 'dark'} />
        <Text style={{ color: colors.text, fontSize: typography.size.md, textAlign: 'center' }}>{syncError}</Text>
        <Pressable
          onPress={onGoHome}
          style={[styles.primaryBtn, { backgroundColor: colors.primary, marginTop: spacing.lg, paddingHorizontal: spacing.xl }]}
        >
          <Text style={{ color: '#fff', fontWeight: '700' }}>Go to Home</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <StatusBar style={resolvedScheme === 'dark' ? 'light' : 'dark'} />
      <ConfettiLayer />

      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + spacing.md,
          paddingBottom: insets.bottom + spacing.xl,
          paddingHorizontal: spacing.lg,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.heroTitle, { color: colors.text, fontSize: typography.size.xl + 2 }]}>
          {`Great Focus Session! \u{1F389}`}
        </Text>
        <Text style={[styles.heroSub, { color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.xs }]}>
          {syncing ? 'Saving your progress…' : 'All set — nice work.'}
        </Text>

        {syncing ? (
          <View style={{ alignItems: 'center', marginVertical: spacing.xl }}>
            <ActivityIndicator size="large" color={colors.primary} />
          </View>
        ) : null}

        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.card,
              borderColor: resolvedScheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
              marginTop: spacing.lg,
            },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.text, fontSize: typography.size.md }]}>Session Stats</Text>

          <View style={styles.statRow}>
            <Text style={{ color: colors.textMuted, fontSize: typography.size.sm }}>Total Study Time</Text>
            <Text style={{ color: colors.text, fontSize: typography.size.sm, fontWeight: '700' }}>
              {formatVerboseMinutes(totalStudyMinutes)}
            </Text>
          </View>
          <View style={styles.statRow}>
            <Text style={{ color: colors.textMuted, fontSize: typography.size.sm }}>Sessions Completed</Text>
            <Text style={{ color: colors.text, fontSize: typography.size.sm, fontWeight: '700' }}>
              {completedSessionCount}/{plannedSessionCount}
            </Text>
          </View>
          <View style={styles.statRow}>
            <Text style={{ color: colors.textMuted, fontSize: typography.size.sm }}>Total Pauses</Text>
            <Text style={{ color: colors.text, fontSize: typography.size.sm, fontWeight: '700' }}>
              {String(pauseCount)}
            </Text>
          </View>

          <View style={[styles.scoreRow, { marginTop: spacing.md }]}>
            <View style={{ width: SCORE_RING, height: SCORE_RING }}>
              <Svg width={SCORE_RING} height={SCORE_RING} style={StyleSheet.absoluteFillObject}>
                <Defs>
                  <SvgLinearGradient id="scoreGrad" x1="0" y1="0" x2="1" y2="1">
                    <Stop offset="0" stopColor={tier.color} />
                    <Stop offset="1" stopColor={colors.primary} />
                  </SvgLinearGradient>
                </Defs>
                <G transform={`rotate(-90 ${SCORE_CX} ${SCORE_CY})`}>
                  <Circle
                    cx={SCORE_CX}
                    cy={SCORE_CY}
                    r={SCORE_R}
                    stroke={resolvedScheme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)'}
                    strokeWidth={SCORE_STROKE}
                    fill="none"
                    strokeLinecap="round"
                    strokeDasharray={`${SCORE_CIRC} ${SCORE_CIRC}`}
                  />
                  <Circle
                    cx={SCORE_CX}
                    cy={SCORE_CY}
                    r={SCORE_R}
                    stroke="url(#scoreGrad)"
                    strokeWidth={SCORE_STROKE}
                    fill="none"
                    strokeLinecap="round"
                    strokeDasharray={`${SCORE_CIRC} ${SCORE_CIRC}`}
                    strokeDashoffset={dashOffset}
                  />
                </G>
              </Svg>
              <View style={styles.scoreInner}>
                <Text style={[styles.scoreNum, { color: colors.text }]}>{focusScore}</Text>
                <Text style={[styles.scoreSlash, { color: colors.textMuted }]}>/100</Text>
              </View>
            </View>
            <View style={{ flex: 1, marginLeft: spacing.md }}>
              <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, fontWeight: '600' }}>Focus Score</Text>
              <Text style={{ color: tier.color, fontSize: typography.size.md, fontWeight: '800', marginTop: 4 }}>{tier.label}</Text>
            </View>
          </View>
        </View>

        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.card,
              borderColor: resolvedScheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
              marginTop: spacing.md,
            },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.textMuted, fontSize: typography.size.xs, textTransform: 'uppercase' }]}>
            Subject & Topic
          </Text>
          <Text style={{ color: colors.text, fontSize: typography.size.md, fontWeight: '700', marginTop: spacing.xs }}>{topicLine}</Text>
        </View>

        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.card,
              borderColor: resolvedScheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
              marginTop: spacing.md,
            },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.text, fontSize: typography.size.md }]}>Rate Your Focus</Text>
          <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: spacing.xs }}>How focused were you?</Text>
          <View style={[styles.starsRow, { marginTop: spacing.md }]}>
            {[1, 2, 3, 4, 5].map((i) => (
              <Pressable
                key={i}
                accessibilityRole="button"
                accessibilityLabel={`${i} stars`}
                disabled={!studyLogId || syncing}
                onPress={() => void onRate(i)}
                hitSlop={8}
                style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1, padding: 6 })}
              >
                <Star
                  size={32}
                  color={i <= rating ? '#fbbf24' : colors.textMuted}
                  fill={i <= rating ? '#fbbf24' : 'transparent'}
                />
              </Pressable>
            ))}
          </View>
        </View>

        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.card,
              borderColor: resolvedScheme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
              marginTop: spacing.md,
            },
          ]}
        >
          <Text style={[styles.cardTitle, { color: colors.text, fontSize: typography.size.md }]}>{"Today's total"}</Text>
          <Text style={{ color: colors.text, fontSize: typography.size.lg, fontWeight: '800', marginTop: spacing.sm }}>
            {`You've studied ${formatShortDuration(todayMinutes)} today`}
          </Text>
          <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, marginTop: spacing.xs }}>
            Daily goal: {formatShortDuration(dailyGoalMinutes)}
          </Text>
          <View
            style={[
              styles.progressTrack,
              { backgroundColor: resolvedScheme === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)', marginTop: spacing.md },
            ]}
          >
            <View style={[styles.progressFill, { width: `${goalProgress * 100}%`, backgroundColor: colors.primary }]} />
          </View>
        </View>

        {sessionHelpedReachDailyGoal && streak > 0 ? (
          <Text style={{ color: colors.secondary, fontSize: typography.size.md, fontWeight: '800', marginTop: spacing.lg, textAlign: 'center' }}>
            {'\u{1F525} Streak: '}
            {streak} {streak === 1 ? 'day' : 'days'}!
          </Text>
        ) : null}

        <View style={{ marginTop: spacing.xl, gap: spacing.sm }}>
          <Pressable
            onPress={onStartAnother}
            style={({ pressed }) => [
              styles.primaryBtn,
              { backgroundColor: colors.primary, opacity: pressed ? 0.9 : 1, flexDirection: 'row', gap: 8, justifyContent: 'center' },
            ]}
          >
            <Play color="#fff" size={20} />
            <Text style={{ color: '#fff', fontSize: typography.size.md, fontWeight: '700' }}>Start Another Session</Text>
          </Pressable>

          <Pressable
            onPress={onGoHome}
            style={({ pressed }) => [
              styles.secondaryBtn,
              {
                borderColor: colors.textMuted,
                opacity: pressed ? 0.9 : 1,
                flexDirection: 'row',
                gap: 8,
                justifyContent: 'center',
              },
            ]}
          >
            <Home color={colors.text} size={20} />
            <Text style={{ color: colors.text, fontSize: typography.size.md, fontWeight: '700' }}>Go to Home</Text>
          </Pressable>

          <Pressable
            onPress={() => void onShareProgress()}
            disabled={sharing || syncing}
            style={({ pressed }) => [
              styles.secondaryBtn,
              {
                borderColor: colors.secondary,
                opacity: pressed || sharing ? 0.85 : 1,
                flexDirection: 'row',
                gap: 8,
                justifyContent: 'center',
              },
            ]}
          >
            <Share2 color={colors.secondary} size={20} />
            <Text style={{ color: colors.secondary, fontSize: typography.size.md, fontWeight: '700' }}>
              {sharing ? 'Preparing…' : 'Share Progress'}
            </Text>
          </Pressable>
        </View>

        {!isPremium ? (
          <Pressable
            onPress={onWatchAdForAnalytics}
            style={({ pressed }) => [
              styles.adCard,
              {
                borderColor: colors.primary,
                opacity: pressed ? 0.9 : 1,
                marginTop: spacing.lg,
              },
            ]}
          >
            <Text style={{ color: colors.primary, fontSize: typography.size.sm, fontWeight: '700' }}>
              Watch a short video to see detailed focus analytics
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, marginTop: 6 }}>
              Rewarded video — unlocks detailed analytics on the free plan.
            </Text>
          </Pressable>
        ) : null}

        {/* Off-screen share card */}
        <View style={styles.shareHiddenWrap} collapsable={false}>
          <ViewShot ref={shareRef} options={{ format: 'png', quality: 1 }} style={styles.shareShot}>
            <LinearGradient colors={[colors.primary, '#0f172a']} style={StyleSheet.absoluteFill} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} />
            <View style={styles.shareCardInner}>
              <Text style={styles.shareBrand}>ExamReady</Text>
              <Text style={styles.shareTitle}>Focus session complete</Text>
              <Text style={styles.shareSubject}>{topicLine}</Text>
              <Text style={styles.shareStat}>{formatVerboseMinutes(totalStudyMinutes)} · Score {focusScore}/100</Text>
              <Text style={styles.shareToday}>Today: {formatShortDuration(todayMinutes)}</Text>
            </View>
          </ViewShot>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  heroTitle: { fontWeight: '800', textAlign: 'center' },
  heroSub: { textAlign: 'center' },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  cardTitle: { fontWeight: '700' },
  statRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
  },
  scoreRow: { flexDirection: 'row', alignItems: 'center' },
  scoreInner: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    width: SCORE_RING,
    height: SCORE_RING,
  },
  scoreNum: { fontSize: 28, fontWeight: '900' },
  scoreSlash: { fontSize: 14, fontWeight: '600', marginTop: -2 },
  starsRow: { flexDirection: 'row', justifyContent: 'center', gap: 4 },
  progressTrack: { height: 10, borderRadius: 8, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 8 },
  primaryBtn: {
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  secondaryBtn: {
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  adCard: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
  },
  shareHiddenWrap: {
    position: 'absolute',
    left: -2000,
    top: 0,
    width: 320,
    height: 420,
    opacity: 1,
  },
  shareShot: {
    width: 320,
    height: 420,
    borderRadius: 20,
    backgroundColor: '#0f172a',
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  shareCardInner: {
    padding: 24,
  },
  shareBrand: { color: 'rgba(255,255,255,0.6)', fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  shareTitle: { color: '#fff', fontSize: 22, fontWeight: '800', marginTop: 8 },
  shareSubject: { color: 'rgba(255,255,255,0.92)', fontSize: 16, fontWeight: '600', marginTop: 12 },
  shareStat: { color: 'rgba(255,255,255,0.85)', fontSize: 14, marginTop: 10 },
  shareToday: { color: 'rgba(255,255,255,0.75)', fontSize: 13, marginTop: 8 },
});
