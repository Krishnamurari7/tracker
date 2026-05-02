import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import { BarChart2, CalendarDays, House, Timer, User } from 'lucide-react-native';
import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAnalyticsStore } from '@/stores/analyticsStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { MainTabParamList } from './types';

type TabName = keyof MainTabParamList;

const TAB_CONFIG: Record<TabName, { label: string; Outline: typeof House }> = {
  HomeTab: { label: 'Home', Outline: House },
  PlannerTab: { label: 'Planner', Outline: CalendarDays },
  FocusTab: { label: 'Focus', Outline: Timer },
  AnalyticsTab: { label: 'Stats', Outline: BarChart2 },
  ProfileTab: { label: 'Profile', Outline: User },
};

const TAB_ROOT_SCREEN: Record<TabName, string> = {
  HomeTab: 'Home',
  PlannerTab: 'Planner',
  FocusTab: 'FocusSetup',
  AnalyticsTab: 'AnalyticsOverview',
  ProfileTab: 'Profile',
};

function BouncyTabIcon({
  focused,
  children,
}: {
  focused: boolean;
  children: React.ReactNode;
}) {
  const scale = useSharedValue(1);
  useEffect(() => {
    if (focused) {
      scale.value = withSequence(
        withTiming(0.9, { duration: 90 }),
        withTiming(1.12, { duration: 130 }),
        withTiming(1, { duration: 120 }),
      );
      return;
    }
    scale.value = withTiming(1, { duration: 120 });
  }, [focused, scale]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

function PulsingFocusButton({ children }: { children: React.ReactNode }) {
  const pulse = useSharedValue(1);
  useEffect(() => {
    pulse.value = withRepeat(
      withTiming(1.06, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    );
  }, [pulse]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

export function CustomTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { colors, typography, spacing } = useAppTheme();
  const unreadInsights = useAnalyticsStore((s) => s.unreadInsightsCount);

  return (
    <View
      style={[
        styles.row,
        {
          paddingBottom: Math.max(insets.bottom, spacing.sm),
          paddingTop: spacing.sm,
          backgroundColor: colors.card,
          borderTopColor: colors.border,
        },
      ]}
    >
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const cfg = TAB_CONFIG[route.name as TabName];
        const { options } = descriptors[route.key];
        const label = (options.tabBarLabel as string | undefined) ?? cfg.label;
        const Icon = cfg.Outline;
        const isFocus = route.name === 'FocusTab';
        const isStats = route.name === 'AnalyticsTab';

        const onPress = () => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) {
            navigation.navigate(route.name, {
              screen: TAB_ROOT_SCREEN[route.name as TabName],
              params: undefined,
            });
          }
        };

        const onLongPress = () => {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          navigation.emit({
            type: 'tabLongPress',
            target: route.key,
          });
        };

        const activeColor = colors.primary;
        const inactiveColor = colors.textMuted;

        if (isFocus) {
          return (
            <View key={route.key} style={styles.focusSlot}>
              <PulsingFocusButton>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: focused }}
                  accessibilityLabel={options.tabBarAccessibilityLabel}
                  testID={options.tabBarButtonTestID}
                  onPress={onPress}
                  onLongPress={onLongPress}
                  style={({ pressed }) => [styles.focusOuter, { opacity: pressed ? 0.92 : 1 }]}
                >
                  <LinearGradient
                    colors={[colors.primary, '#8B83FF']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.focusGradient}
                  >
                    <Icon color="#FFFFFF" size={26} strokeWidth={2.4} />
                  </LinearGradient>
                  <Text
                    style={[
                      styles.focusLabel,
                      {
                        color: focused ? colors.primary : inactiveColor,
                        fontSize: typography.size.xs,
                        marginTop: spacing.xs,
                      },
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              </PulsingFocusButton>
            </View>
          );
        }

        return (
          <Pressable
            key={route.key}
            accessibilityRole="button"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={options.tabBarAccessibilityLabel}
            testID={options.tabBarButtonTestID}
            onPress={onPress}
            onLongPress={onLongPress}
            style={({ pressed }) => [
              styles.tab,
              { opacity: pressed ? 0.85 : 1 },
            ]}
          >
            <View style={styles.iconWrap}>
              <BouncyTabIcon focused={focused}>
                <Icon
                  color={focused ? activeColor : inactiveColor}
                  size={22}
                  strokeWidth={focused ? 2.6 : 2}
                />
              </BouncyTabIcon>
              {isStats && unreadInsights > 0 ? (
                <View style={[styles.badge, { borderColor: colors.card }]}>
                  <View style={[styles.badgeDot, { backgroundColor: colors.secondary }]} />
                </View>
              ) : null}
            </View>
            <Text
              style={{
                marginTop: 4,
                fontSize: typography.size.xs,
                fontWeight: focused ? '700' : '500',
                color: focused ? activeColor : inactiveColor,
              }}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingHorizontal: 4,
  },
  iconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -6,
    width: 12,
    height: 12,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
  },
  badgeDot: {
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  focusSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  focusOuter: {
    alignItems: 'center',
    marginTop: -22,
  },
  focusGradient: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  focusLabel: {
    fontWeight: '700',
  },
});
