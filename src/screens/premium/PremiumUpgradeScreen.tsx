/**
 * Payment integration (production):
 * - Android: Google Play Billing Library via react-native-iap
 * - iOS: StoreKit via react-native-iap
 * - India: Razorpay SDK as an alternative gateway
 *
 * The subscribe handler below uses a mock purchase and writes to Supabase (`subscriptions`
 * row + `profiles.plan` / `profiles.plan_expiry`). Replace the mock call with native IAP /
 * Razorpay and pass the real `paymentId` + `platform` from the store receipt.
 */
import { useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { Check, ChevronLeft, Lock, ShieldCheck } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Dimensions,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';
import AnimatedRe, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { resetNavigationToMain } from '@/navigation/navigationRef';
import { spacing as themeSpacing } from '@/theme/spacing';
import { useAuthStore } from '@/stores/authStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { TablesInsert } from '@/types/database.types';

const { width: SCREEN_W } = Dimensions.get('window');

const FEATURE_ROWS: { feature: string; free: string; premium: string; pro: string }[] = [
  { feature: 'Exams tracked', free: '3', premium: 'Unlimited', pro: 'Unlimited' },
  { feature: 'Daily tasks', free: '7', premium: 'Unlimited', pro: 'Unlimited' },
  { feature: 'AI Planner', free: '❌', premium: '✅', pro: '✅' },
  { feature: 'Ads', free: 'Yes', premium: 'No', pro: 'No' },
  { feature: 'Dark Mode', free: '❌', premium: '✅', pro: '✅' },
  { feature: 'Focus Sounds', free: '2', premium: 'All', pro: 'All' },
  { feature: 'Syllabus Tracker', free: '1 exam', premium: 'All', pro: 'All' },
  { feature: 'Revision Scheduler', free: '❌', premium: '✅', pro: '✅' },
  { feature: 'Analytics', free: 'Basic', premium: 'Advanced', pro: 'Advanced' },
  { feature: 'Export Reports', free: '❌', premium: '✅', pro: '✅' },
  { feature: 'Mentor Access', free: '2', premium: '5', pro: 'Unlimited' },
  { feature: 'Topper Stories', free: '2/week', premium: 'Unlimited', pro: 'Unlimited' },
  { feature: 'AI features', free: '❌', premium: '❌', pro: '✅' },
];

type ProductTab = 'premium' | 'pro';

type PremiumPlanId = 'premium_monthly' | 'premium_quarterly' | 'premium_yearly' | 'premium_lifetime';
type ProPlanId = 'pro_monthly' | 'pro_yearly';

type PremiumPlanDef = {
  id: PremiumPlanId;
  title: string;
  priceLine: string;
  subline?: string;
  badge?: string;
  highlight?: boolean;
  billing: 'monthly' | 'quarterly' | 'yearly' | 'lifetime';
  amount: number;
};

type ProPlanDef = {
  id: ProPlanId;
  title: string;
  priceLine: string;
  subline?: string;
  badge?: string;
  highlight?: boolean;
  billing: 'monthly' | 'yearly';
  amount: number;
};

const PREMIUM_PLANS: PremiumPlanDef[] = [
  {
    id: 'premium_monthly',
    title: 'Monthly',
    priceLine: '₹79',
    subline: '/month',
    billing: 'monthly',
    amount: 79,
  },
  {
    id: 'premium_quarterly',
    title: 'Quarterly',
    priceLine: '₹199',
    subline: '₹66/mo',
    badge: 'Save 16%',
    billing: 'quarterly',
    amount: 199,
  },
  {
    id: 'premium_yearly',
    title: 'Yearly',
    priceLine: '₹499',
    subline: '₹42/mo',
    badge: 'Save 47% — Best Value',
    highlight: true,
    billing: 'yearly',
    amount: 499,
  },
  {
    id: 'premium_lifetime',
    title: 'Lifetime',
    priceLine: '₹999',
    badge: 'One-time payment',
    billing: 'lifetime',
    amount: 999,
  },
];

const PRO_PLANS: ProPlanDef[] = [
  {
    id: 'pro_monthly',
    title: 'Monthly',
    priceLine: '₹149',
    subline: '/month',
    billing: 'monthly',
    amount: 149,
  },
  {
    id: 'pro_yearly',
    title: 'Yearly',
    priceLine: '₹999',
    subline: '₹83/mo',
    badge: 'Save 44%',
    highlight: true,
    billing: 'yearly',
    amount: 999,
  },
];

function pickPlatform(): NonNullable<TablesInsert<'subscriptions'>['platform']> {
  if (Platform.OS === 'ios') return 'ios';
  if (Platform.OS === 'android') return 'android';
  return 'web';
}

function ConfettiLayer({ active }: { active: boolean }) {
  const anims = useRef(
    Array.from({ length: 32 }, () => ({
      y: new Animated.Value(0),
      x: new Animated.Value(0),
      rot: new Animated.Value(0),
      opacity: new Animated.Value(0),
    })),
  ).current;

  useEffect(() => {
    if (!active) {
      anims.forEach((a) => {
        a.y.setValue(0);
        a.x.setValue(0);
        a.rot.setValue(0);
        a.opacity.setValue(0);
      });
      return;
    }
    const seqs = anims.map((a, i) => {
      const startX = (i / anims.length) * SCREEN_W + (Math.random() - 0.5) * 40;
      const drift = (Math.random() - 0.5) * 120;
      return Animated.parallel([
        Animated.timing(a.opacity, {
          toValue: 1,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(a.y, {
          toValue: 420 + Math.random() * 180,
          duration: 2200 + Math.random() * 800,
          useNativeDriver: true,
        }),
        Animated.timing(a.x, {
          toValue: drift,
          duration: 2200 + Math.random() * 800,
          useNativeDriver: true,
        }),
        Animated.timing(a.rot, {
          toValue: Math.random() > 0.5 ? 1 : -1,
          duration: 2200 + Math.random() * 800,
          useNativeDriver: true,
        }),
      ]);
    });
    Animated.stagger(40, seqs).start();
  }, [active, anims]);

  if (!active) return null;

  const colors = ['#6C63FF', '#FF6584', '#00C48C', '#FFB800', '#A855F7', '#38BDF8'];

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {anims.map((a, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: (i * 17) % (SCREEN_W - 16),
            top: -20 + (i % 5) * 8,
            opacity: a.opacity,
            transform: [
              { translateX: a.x },
              { translateY: a.y },
              {
                rotate: a.rot.interpolate({
                  inputRange: [-1, 1],
                  outputRange: ['-18deg', '18deg'],
                }),
              },
            ],
          }}
        >
          <View
            style={{
              width: 8 + (i % 4),
              height: 10 + (i % 3),
              borderRadius: 2,
              backgroundColor: colors[i % colors.length],
            }}
          />
        </Animated.View>
      ))}
    </View>
  );
}

function HeroGradient() {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(
      withTiming(1, { duration: 7000, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
  }, [t]);

  const shift = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(t.value, [0, 1], [-SCREEN_W * 0.15, SCREEN_W * 0.15]) }],
  }));

  return (
    <View style={heroStyles.heroWrap}>
      <AnimatedRe.View style={[heroStyles.gradAnim, shift]}>
        <LinearGradient
          colors={['#4F46E5', '#7C3AED', '#EC4899', '#6C63FF']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={heroStyles.gradient}
        />
      </AnimatedRe.View>
    </View>
  );
}

const heroStyles = StyleSheet.create({
  heroWrap: {
    overflow: 'hidden',
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  gradAnim: {
    width: SCREEN_W * 1.35,
    marginLeft: -SCREEN_W * 0.175,
    minHeight: 200,
  },
  gradient: {
    flex: 1,
    minHeight: 200,
  },
});

export function PremiumUpgradeScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { colors, typography, spacing } = useAppTheme();
  const subscribe = useSubscriptionStore((s) => s.subscribe);
  const checkSubscription = useSubscriptionStore((s) => s.checkSubscription);
  const loadingMutate = useSubscriptionStore((s) => s.loading.mutate);
  const currentPlan = useSubscriptionStore((s) => s.currentPlan);
  const refreshSession = useAuthStore((s) => s.refreshSession);

  const [tab, setTab] = useState<ProductTab>('premium');
  const [selPremium, setSelPremium] = useState<PremiumPlanId>('premium_yearly');
  const [selPro, setSelPro] = useState<ProPlanId>('pro_yearly');
  const [successOpen, setSuccessOpen] = useState(false);
  const [successPlanLabel, setSuccessPlanLabel] = useState('');

  const selectedPremium = useMemo(
    () => PREMIUM_PLANS.find((p) => p.id === selPremium) ?? PREMIUM_PLANS[2],
    [selPremium],
  );
  const selectedPro = useMemo(
    () => PRO_PLANS.find((p) => p.id === selPro) ?? PRO_PLANS[1],
    [selPro],
  );

  const activePlan = tab === 'premium' ? selectedPremium : selectedPro;
  const activePlanTier = tab === 'premium' ? ('premium' as const) : ('pro' as const);

  const onSubscribe = useCallback(async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const mockPaymentId = `mock_${Platform.OS}_${Date.now()}`;
    const platform = pickPlatform();

    await new Promise((r) => setTimeout(r, 450));

    const result = await subscribe({
      plan: activePlanTier,
      amount: activePlan.amount,
      platform,
      paymentId: mockPaymentId,
      billing: activePlan.billing,
    });

    if (!result.success) {
      Toast.show({ type: 'error', text1: 'Could not subscribe', text2: result.error });
      return;
    }

    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setSuccessPlanLabel(tab === 'premium' ? 'Premium' : 'Pro');
    setSuccessOpen(true);
  }, [activePlan, activePlanTier, subscribe, tab]);

  const onRestore = useCallback(async () => {
    const sub = await checkSubscription();
    await refreshSession();
    if (!sub.success) {
      Toast.show({ type: 'error', text1: sub.error });
      return;
    }
    const latestPlan = useSubscriptionStore.getState().currentPlan;
    if (latestPlan === 'premium' || latestPlan === 'pro') {
      Toast.show({ type: 'success', text1: `Purchases restored (${latestPlan.toUpperCase()})` });
    } else {
      Toast.show({ type: 'info', text1: 'No active purchases found' });
    }
  }, [checkSubscription, refreshSession]);

  const restoreCtaLabel = useMemo(() => {
    if (currentPlan === 'pro') return 'Restore Purchase (PRO active)';
    if (currentPlan === 'premium') return 'Restore Purchase (Premium active)';
    return 'Restore Purchase';
  }, [currentPlan]);

  const closeSuccessAndGoHome = useCallback(() => {
    setSuccessOpen(false);
    resetNavigationToMain();
  }, []);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={{ paddingBottom: spacing.xl + 24 }}
        showsVerticalScrollIndicator={false}
      >
        <View>
          <View style={{ paddingTop: insets.top }}>
            <HeroGradient />
          </View>
          <Pressable
            onPress={() => navigation.goBack()}
            style={[styles.backBtn, { top: insets.top + 6 }]}
            hitSlop={12}
          >
            <ChevronLeft size={28} color="#FFFFFF" />
          </Pressable>
          <View style={[styles.heroContent, { top: insets.top + 56 }]}>
            <Text style={[styles.heroTitle, { fontSize: typography.size.xl + 2 }]}>
              Unlock Your Full Potential 💎
            </Text>
            <Text style={styles.heroSubtitle}>Compare plans and pick what fits your prep.</Text>
          </View>
          <View style={{ height: insets.top + 188 }} />
        </View>

        <View style={{ paddingHorizontal: spacing.lg, marginTop: spacing.md, gap: spacing.md }}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Compare plans</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View
              style={[
                styles.table,
                { borderColor: colors.border, backgroundColor: colors.card, minWidth: SCREEN_W - themeSpacing.lg * 2 },
              ]}
            >
              <View style={[styles.tr, styles.trHead, { borderBottomColor: colors.border }]}>
                <Text style={[styles.th, styles.thFirst, { color: colors.textMuted }]}>Feature</Text>
                <Text style={[styles.th, { color: colors.textMuted }]}>Free</Text>
                <Text style={[styles.th, { color: colors.textMuted }]}>Premium</Text>
                <Text style={[styles.th, { color: colors.textMuted }]}>Pro</Text>
              </View>
              {FEATURE_ROWS.map((row) => (
                <View key={row.feature} style={[styles.tr, { borderBottomColor: colors.border }]}>
                  <Text style={[styles.td, styles.tdFirst, { color: colors.text }]}>{row.feature}</Text>
                  <Text style={[styles.td, { color: colors.text }]}>{row.free}</Text>
                  <Text style={[styles.td, { color: colors.text }]}>{row.premium}</Text>
                  <Text style={[styles.td, { color: colors.text }]}>{row.pro}</Text>
                </View>
              ))}
            </View>
          </ScrollView>

          <Text style={[styles.sectionTitle, { color: colors.text, marginTop: spacing.sm }]}>
            Choose your plan
          </Text>
          <View style={[styles.tabRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Pressable
              onPress={() => setTab('premium')}
              style={[
                styles.tabBtn,
                tab === 'premium' && { backgroundColor: colors.primary + '22' },
              ]}
            >
              <Text
                style={[
                  styles.tabLabel,
                  { color: tab === 'premium' ? colors.primary : colors.textMuted, fontWeight: '700' },
                ]}
              >
                Premium
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setTab('pro')}
              style={[styles.tabBtn, tab === 'pro' && { backgroundColor: '#7E22CE22' }]}
            >
              <Text
                style={[
                  styles.tabLabel,
                  {
                    color: tab === 'pro' ? '#7E22CE' : colors.textMuted,
                    fontWeight: '700',
                  },
                ]}
              >
                Pro
              </Text>
            </Pressable>
          </View>

          {tab === 'premium' ? (
            <View style={{ gap: spacing.sm }}>
              {PREMIUM_PLANS.map((p) => {
                const selected = selPremium === p.id;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => setSelPremium(p.id)}
                    style={[
                      styles.planCard,
                      {
                        borderColor: selected ? colors.primary : colors.border,
                        backgroundColor: colors.card,
                        borderWidth: selected ? 2 : 1,
                      },
                      p.highlight && { shadowColor: colors.primary, shadowOpacity: 0.2, shadowRadius: 8 },
                    ]}
                  >
                    {p.badge ? (
                      <View style={[styles.recBadge, { backgroundColor: colors.primary }]}>
                        <Text style={styles.recBadgeText}>{p.badge}</Text>
                      </View>
                    ) : null}
                    {selected ? (
                      <View style={[styles.checkBubble, { backgroundColor: colors.primary }]}>
                        <Check size={16} color="#FFF" strokeWidth={3} />
                      </View>
                    ) : null}
                    <Text style={[styles.planTitle, { color: colors.text }]}>{p.title}</Text>
                    <View style={styles.priceRow}>
                      <Text style={[styles.priceMain, { color: colors.text }]}>{p.priceLine}</Text>
                      {p.subline ? (
                        <Text style={[styles.priceSub, { color: colors.textMuted }]}>{p.subline}</Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <View style={{ gap: spacing.sm }}>
              {PRO_PLANS.map((p) => {
                const selected = selPro === p.id;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => setSelPro(p.id)}
                    style={[
                      styles.planCard,
                      {
                        borderColor: selected ? '#7E22CE' : colors.border,
                        backgroundColor: colors.card,
                        borderWidth: selected ? 2 : 1,
                      },
                      p.highlight && { shadowColor: '#7E22CE', shadowOpacity: 0.2, shadowRadius: 8 },
                    ]}
                  >
                    {p.badge ? (
                      <View style={[styles.recBadge, { backgroundColor: '#7E22CE' }]}>
                        <Text style={styles.recBadgeText}>{p.badge}</Text>
                      </View>
                    ) : null}
                    {selected ? (
                      <View style={[styles.checkBubble, { backgroundColor: '#7E22CE' }]}>
                        <Check size={16} color="#FFF" strokeWidth={3} />
                      </View>
                    ) : null}
                    <Text style={[styles.planTitle, { color: colors.text }]}>{p.title}</Text>
                    <View style={styles.priceRow}>
                      <Text style={[styles.priceMain, { color: colors.text }]}>{p.priceLine}</Text>
                      {p.subline ? (
                        <Text style={[styles.priceSub, { color: colors.textMuted }]}>{p.subline}</Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}

          <Pressable
            onPress={onSubscribe}
            disabled={loadingMutate}
            style={({ pressed }) => [
              styles.cta,
              { opacity: pressed || loadingMutate ? 0.85 : 1 },
            ]}
          >
            <LinearGradient
              colors={tab === 'premium' ? ['#6C63FF', '#9333EA'] : ['#7E22CE', '#4F46E5']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.ctaGrad}
            >
              {loadingMutate ? (
                <ActivityIndicator color="#FFF" />
              ) : (
                <Text style={styles.ctaLabel}>Subscribe Now</Text>
              )}
            </LinearGradient>
          </Pressable>

          <View style={styles.trustRow}>
            <ShieldCheck size={18} color={colors.textMuted} />
            <Text style={[styles.trustText, { color: colors.textMuted }]}>256-bit encryption</Text>
            <Lock size={16} color={colors.textMuted} />
            <Text style={[styles.trustText, { color: colors.textMuted }]}>Secure checkout</Text>
          </View>

          <Pressable onPress={onRestore} style={styles.restoreWrap}>
            <Text style={[styles.restore, { color: colors.primary }]}>{restoreCtaLabel}</Text>
          </Pressable>

          <Text style={[styles.terms, { color: colors.textMuted }]}>
            Cancel anytime. Recurring billing.
          </Text>
        </View>
      </ScrollView>

      <Modal visible={successOpen} transparent animationType="fade" onRequestClose={closeSuccessAndGoHome}>
        <View style={styles.successBackdrop}>
          <ConfettiLayer active={successOpen} />
          <View style={[styles.successCard, { backgroundColor: colors.card }]}>
            <Text style={styles.successEmoji}>🎉</Text>
            <Text style={[styles.successTitle, { color: colors.text }]}>You are subscribed!</Text>
            <Text style={[styles.successSub, { color: colors.textMuted }]}>
              Welcome to {successPlanLabel}. Start studying with full access.
            </Text>
            <Pressable onPress={closeSuccessAndGoHome} style={styles.successBtnWrap}>
              <LinearGradient
                colors={['#6C63FF', '#EC4899']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.successBtn}
              >
                <Text style={styles.successBtnLabel}>Continue to Home</Text>
              </LinearGradient>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  backBtn: {
    position: 'absolute',
    left: 8,
    zIndex: 10,
    padding: 4,
  },
  heroContent: {
    position: 'absolute',
    left: 0,
    right: 0,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  heroTitle: {
    color: '#FFFFFF',
    fontWeight: '800',
    textAlign: 'center',
    textShadowColor: '#00000044',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  heroSubtitle: {
    marginTop: 8,
    color: '#FFFFFFDD',
    fontSize: 15,
    textAlign: 'center',
    fontWeight: '500',
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  table: {
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
  },
  tr: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    minHeight: 44,
  },
  trHead: {
    backgroundColor: '#00000006',
  },
  th: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    textTransform: 'uppercase',
  },
  thFirst: {
    flex: 1.35,
    textAlign: 'left',
    paddingLeft: 12,
  },
  td: {
    flex: 1,
    fontSize: 12,
    textAlign: 'center',
    paddingVertical: 10,
    paddingHorizontal: 4,
    fontWeight: '500',
  },
  tdFirst: {
    flex: 1.35,
    textAlign: 'left',
    paddingLeft: 12,
    fontWeight: '600',
  },
  tabRow: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  tabLabel: {
    fontSize: 15,
  },
  planCard: {
    borderRadius: 16,
    padding: 16,
    paddingTop: 20,
    position: 'relative',
  },
  recBadge: {
    position: 'absolute',
    top: 10,
    right: 12,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  recBadgeText: {
    color: '#FFF',
    fontSize: 10,
    fontWeight: '800',
  },
  checkBubble: {
    position: 'absolute',
    top: 10,
    left: 12,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planTitle: {
    fontSize: 17,
    fontWeight: '800',
    marginBottom: 6,
    marginTop: 8,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  priceMain: {
    fontSize: 24,
    fontWeight: '800',
  },
  priceSub: {
    fontSize: 14,
    fontWeight: '600',
  },
  cta: {
    marginTop: 8,
    borderRadius: 14,
    overflow: 'hidden',
  },
  ctaGrad: {
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaLabel: {
    color: '#FFF',
    fontSize: 17,
    fontWeight: '800',
  },
  trustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
    flexWrap: 'wrap',
  },
  trustText: {
    fontSize: 12,
    fontWeight: '600',
  },
  restoreWrap: {
    alignItems: 'center',
    marginTop: 14,
  },
  restore: {
    fontSize: 14,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  terms: {
    textAlign: 'center',
    fontSize: 12,
    marginTop: 10,
  },
  successBackdrop: {
    flex: 1,
    backgroundColor: '#000000AA',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  successCard: {
    borderRadius: 20,
    padding: 24,
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    gap: 10,
    zIndex: 2,
  },
  successEmoji: {
    fontSize: 48,
  },
  successTitle: {
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
  },
  successSub: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  successBtnWrap: {
    alignSelf: 'stretch',
    marginTop: 8,
    borderRadius: 12,
    overflow: 'hidden',
  },
  successBtn: {
    paddingVertical: 14,
    alignItems: 'center',
  },
  successBtnLabel: {
    color: '#FFF',
    fontWeight: '800',
    fontSize: 16,
  },
});
