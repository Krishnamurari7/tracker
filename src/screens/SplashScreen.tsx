import AsyncStorage from '@react-native-async-storage/async-storage';
import { CommonActions, useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/hooks/useAuth';
import { needsProfileSetup } from '@/lib/authProfile';
import { HAS_SEEN_ONBOARDING_KEY } from '@/lib/constants';
import type { RootStackParamList } from '@/navigation/types';
import { brand } from '@/theme/colors';

function PulsingDot({ delayMs }: { delayMs: number }) {
  const opacity = useSharedValue(0.35);

  useEffect(() => {
    opacity.value = withDelay(
      delayMs,
      withRepeat(
        withSequence(
          withTiming(1, { duration: 420, easing: Easing.inOut(Easing.quad) }),
          withTiming(0.35, { duration: 420, easing: Easing.inOut(Easing.quad) }),
        ),
        -1,
        false,
      ),
    );
  }, [delayMs]);

  const dotStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return <Animated.View style={[styles.dot, dotStyle]} />;
}

export function SplashScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { isAuthenticated, isLoading, session, profile } = useAuth();
  const insets = useSafeAreaInsets();
  const [minDisplayElapsed, setMinDisplayElapsed] = useState(false);

  const logoOpacity = useSharedValue(0);
  const logoScale = useSharedValue(0.8);
  const taglineOpacity = useSharedValue(0);
  const taglineTranslateY = useSharedValue(20);

  useEffect(() => {
    const t = setTimeout(() => setMinDisplayElapsed(true), 2000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    logoOpacity.value = withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) });
    logoScale.value = withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) });
    taglineOpacity.value = withDelay(
      300,
      withTiming(1, { duration: 450, easing: Easing.out(Easing.cubic) }),
    );
    taglineTranslateY.value = withDelay(
      300,
      withTiming(0, { duration: 450, easing: Easing.out(Easing.cubic) }),
    );
  }, []);

  const logoAnimatedStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
    transform: [{ scale: logoScale.value }],
  }));

  const taglineAnimatedStyle = useAnimatedStyle(() => ({
    opacity: taglineOpacity.value,
    transform: [{ translateY: taglineTranslateY.value }],
  }));

  useEffect(() => {
    if (!minDisplayElapsed || isLoading) return;

    let cancelled = false;

    async function go() {
      if (isAuthenticated) {
        if (needsProfileSetup(session, profile)) {
          navigation.dispatch(
            CommonActions.reset({
              index: 0,
              routes: [
                {
                  name: 'Auth',
                  state: { routes: [{ name: 'ProfileSetup' }], index: 0 },
                },
              ],
            }),
          );
          return;
        }
        navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Main' }] }));
        return;
      }

      const raw = await AsyncStorage.getItem(HAS_SEEN_ONBOARDING_KEY);
      if (cancelled) return;

      const hasSeenOnboarding = raw === 'true';
      navigation.dispatch(
        CommonActions.reset({
          index: 0,
          routes: [
            {
              name: 'Auth',
              state: {
                routes: [{ name: hasSeenOnboarding ? 'Login' : 'Onboarding' }],
                index: 0,
              },
            },
          ],
        }),
      );
    }

    void go();

    return () => {
      cancelled = true;
    };
  }, [minDisplayElapsed, isLoading, isAuthenticated, navigation, session, profile]);

  return (
    <LinearGradient
      colors={[brand.primary, brand.secondary]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.gradient}
    >
      <View style={styles.center}>
        <Animated.View style={logoAnimatedStyle}>
          <Text style={styles.logoText}>ExamReady</Text>
        </Animated.View>
        <Animated.View style={taglineAnimatedStyle}>
          <Text style={styles.tagline}>Har Exam Ki Taiyari, Ek App Se</Text>
        </Animated.View>
      </View>

      <View style={[styles.dotsRow, { paddingBottom: Math.max(insets.bottom, 24) + 16 }]}>
        <PulsingDot delayMs={0} />
        <PulsingDot delayMs={160} />
        <PulsingDot delayMs={320} />
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: {
    flex: 1,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  logoText: {
    color: '#FFFFFF',
    fontSize: 36,
    fontWeight: '800',
    textAlign: 'center',
  },
  tagline: {
    marginTop: 12,
    color: '#FFFFFF',
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
  },
});
