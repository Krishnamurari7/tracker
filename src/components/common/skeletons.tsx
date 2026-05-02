import { useEffect } from 'react';
import type { DimensionValue, ViewStyle } from 'react-native';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

type SkeletonProps = {
  width?: DimensionValue;
  height: number;
  borderRadius?: number;
  style?: ViewStyle;
};

function PulseBlock({ width = '100%', height, borderRadius = 12, style }: SkeletonProps) {
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = withRepeat(withTiming(1, { duration: 1100, easing: Easing.inOut(Easing.ease) }), -1, true);
  }, [progress]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 1], [0.45, 0.95]),
  }));

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius,
          backgroundColor: '#DDE1F2',
        },
        animatedStyle,
        style,
      ]}
    />
  );
}

export function ExamCountdownCardSkeleton() {
  return (
    <View style={styles.card}>
      <PulseBlock width="64%" height={20} />
      <PulseBlock width="45%" height={52} style={{ marginTop: 14 }} />
      <PulseBlock width="52%" height={16} style={{ marginTop: 10 }} />
      <PulseBlock width={128} height={34} style={{ marginTop: 14 }} />
    </View>
  );
}

export function TaskCardSkeleton() {
  return (
    <View style={styles.row}>
      <PulseBlock width={22} height={22} borderRadius={11} />
      <View style={{ flex: 1, marginLeft: 10 }}>
        <PulseBlock width="70%" height={15} />
        <PulseBlock width="44%" height={12} style={{ marginTop: 6 }} />
      </View>
    </View>
  );
}

export function QuoteCardSkeleton() {
  return (
    <View style={styles.card}>
      <PulseBlock width="92%" height={16} />
      <PulseBlock width="88%" height={16} style={{ marginTop: 8 }} />
      <PulseBlock width="64%" height={14} style={{ marginTop: 12 }} />
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
        <PulseBlock width={86} height={30} borderRadius={999} />
        <PulseBlock width={86} height={30} borderRadius={999} />
      </View>
    </View>
  );
}

export function StatCardSkeleton() {
  return (
    <View style={styles.statCard}>
      <PulseBlock width={20} height={20} borderRadius={10} />
      <PulseBlock width="58%" height={20} style={{ marginTop: 10 }} />
      <PulseBlock width="74%" height={12} style={{ marginTop: 7 }} />
    </View>
  );
}

export function ListItemSkeleton() {
  return (
    <View style={styles.row}>
      <PulseBlock width={42} height={42} borderRadius={21} />
      <View style={{ flex: 1, marginLeft: 10 }}>
        <PulseBlock width="65%" height={14} />
        <PulseBlock width="50%" height={12} style={{ marginTop: 6 }} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    padding: 12,
    backgroundColor: '#EEF1FC',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    padding: 10,
    backgroundColor: '#EEF1FC',
  },
  statCard: {
    borderRadius: 14,
    minHeight: 100,
    padding: 12,
    backgroundColor: '#EEF1FC',
  },
});
