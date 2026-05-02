import * as Haptics from 'expo-haptics';
import { Check, Flame, GripVertical, Minus, Trash2 } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Swipeable } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import type { Task } from '@/types/database.types';

function formatTimeFromMinutes(minutesFromMidnight: number | null | undefined): string {
  if (minutesFromMidnight == null) return '';
  const h = Math.floor(minutesFromMidnight / 60);
  const m = minutesFromMidnight % 60;
  const d = new Date(2000, 0, 1, h, m);
  const hr = d.getHours();
  const min = d.getMinutes();
  const ampm = hr >= 12 ? 'PM' : 'AM';
  const h12 = hr % 12 || 12;
  return `${h12}:${String(min).padStart(2, '0')} ${ampm}`;
}

function formatDurationShort(minutes: number | null | undefined): string {
  if (!minutes) return '—';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

function priorityIcon(priority: string | null | undefined, color: string) {
  const p = (priority ?? 'medium').toLowerCase();
  if (p === 'high') return <Flame size={14} color={color} />;
  if (p === 'low') return <Minus size={14} color={color} />;
  return <Minus size={14} color={color} style={{ opacity: 0.6 }} />;
}

const CONFETTI_COLORS = ['#00C48C', '#6C63FF', '#FF6584', '#FFB800', '#00B2FF'];

function ConfettiBurst({ active }: { active: number }) {
  const t = useSharedValue(0);

  useEffect(() => {
    if (!active) return;
    t.value = 0;
    t.value = withSequence(
      withTiming(1, { duration: 380, easing: Easing.out(Easing.cubic) }),
      withTiming(0, { duration: 120 }),
    );
  }, [active, t]);

  const s0 = useAnimatedStyle(() => {
    const progress = Math.max(0, t.value - 0);
    const o = interpolate(progress, [0, 0.2, 1], [0, 1, 0]);
    const s = interpolate(progress, [0, 1], [0.3, 1]);
    const y = interpolate(progress, [0, 1], [0, -22]);
    const x = interpolate(progress, [0, 1], [0, -18]);
    return {
      opacity: o,
      transform: [{ translateX: x }, { translateY: y }, { rotate: '-12deg' }, { scale: s }],
    };
  });
  const s1 = useAnimatedStyle(() => {
    const progress = Math.max(0, t.value - 0.02);
    const o = interpolate(progress, [0, 0.2, 1], [0, 1, 0]);
    const s = interpolate(progress, [0, 1], [0.3, 1]);
    const y = interpolate(progress, [0, 1], [0, -18]);
    const x = interpolate(progress, [0, 1], [0, 20]);
    return {
      opacity: o,
      transform: [{ translateX: x }, { translateY: y }, { rotate: '15deg' }, { scale: s }],
    };
  });
  const s2 = useAnimatedStyle(() => {
    const progress = Math.max(0, t.value - 0.04);
    const o = interpolate(progress, [0, 0.2, 1], [0, 1, 0]);
    const s = interpolate(progress, [0, 1], [0.3, 1]);
    const y = interpolate(progress, [0, 1], [0, -28]);
    const x = interpolate(progress, [0, 1], [0, -8]);
    return {
      opacity: o,
      transform: [{ translateX: x }, { translateY: y }, { rotate: '8deg' }, { scale: s }],
    };
  });
  const s3 = useAnimatedStyle(() => {
    const progress = Math.max(0, t.value - 0.06);
    const o = interpolate(progress, [0, 0.2, 1], [0, 1, 0]);
    const s = interpolate(progress, [0, 1], [0.3, 1]);
    const y = interpolate(progress, [0, 1], [0, -24]);
    const x = interpolate(progress, [0, 1], [0, 14]);
    return {
      opacity: o,
      transform: [{ translateX: x }, { translateY: y }, { rotate: '-10deg' }, { scale: s }],
    };
  });
  const s4 = useAnimatedStyle(() => {
    const progress = Math.max(0, t.value - 0.03);
    const o = interpolate(progress, [0, 0.2, 1], [0, 1, 0]);
    const s = interpolate(progress, [0, 1], [0.3, 1]);
    const y = interpolate(progress, [0, 1], [0, -14]);
    const x = interpolate(progress, [0, 1], [0, -22]);
    return {
      opacity: o,
      transform: [{ translateX: x }, { translateY: y }, { rotate: '20deg' }, { scale: s }],
    };
  });
  const s5 = useAnimatedStyle(() => {
    const progress = Math.max(0, t.value - 0.05);
    const o = interpolate(progress, [0, 0.2, 1], [0, 1, 0]);
    const s = interpolate(progress, [0, 1], [0.3, 1]);
    const y = interpolate(progress, [0, 1], [0, -30]);
    const x = interpolate(progress, [0, 1], [0, 8]);
    return {
      opacity: o,
      transform: [{ translateX: x }, { translateY: y }, { rotate: '-6deg' }, { scale: s }],
    };
  });

  const stylesAnim = [s0, s1, s2, s3, s4, s5];

  if (!active) return null;

  return (
    <View style={confettiStyles.wrap} pointerEvents="none">
      {stylesAnim.map((st, i) => (
        <Animated.View
          key={i}
          style={[
            confettiStyles.dot,
            { backgroundColor: CONFETTI_COLORS[i % CONFETTI_COLORS.length] },
            st,
          ]}
        />
      ))}
    </View>
  );
}

const confettiStyles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    left: 10,
    top: 8,
    width: 48,
    height: 48,
    zIndex: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 3,
  },
});

export type TaskCardProps = {
  task: Task;
  subjectTint: string;
  textColor: string;
  mutedColor: string;
  cardBackground: string;
  borderColor: string;
  selectionMode: boolean;
  selected: boolean;
  reorderEnabled: boolean;
  onPressRow?: () => void;
  onToggleSelect?: () => void;
  /** Mark complete (checkbox or swipe). */
  onComplete: () => void;
  onDelete: () => void;
  /** Long-press on row body (not drag handle) — e.g. enter bulk selection. */
  onLongPressRow?: () => void;
  drag?: () => void;
};

export function TaskCard({
  task,
  subjectTint,
  textColor,
  mutedColor,
  cardBackground,
  borderColor,
  selectionMode,
  selected,
  reorderEnabled,
  onPressRow,
  onToggleSelect,
  onComplete,
  onDelete,
  onLongPressRow,
  drag,
}: TaskCardProps) {
  const swipeRef = useRef<Swipeable>(null);
  const strikeProgress = useSharedValue(task.completed ? 1 : 0);
  const fadeProgress = useSharedValue(task.completed ? 0.55 : 1);
  const [celebrateTick, setCelebrateTick] = useState(0);

  useEffect(() => {
    strikeProgress.value = withTiming(task.completed ? 1 : 0, { duration: 240 });
    fadeProgress.value = withTiming(task.completed ? 0.55 : 1, { duration: 240 });
  }, [fadeProgress, strikeProgress, task.completed]);

  const rowFadeStyle = useAnimatedStyle(() => ({ opacity: fadeProgress.value }));
  const strikeStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: strikeProgress.value }],
    opacity: strikeProgress.value,
  }));

  const fireComplete = useCallback(() => {
    if (task.completed) return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setCelebrateTick((n) => n + 1);
    onComplete();
  }, [onComplete, task.completed]);

  const renderLeftActions = useCallback(() => {
    return (
      <Pressable
        onPress={() => {
          swipeRef.current?.close();
          fireComplete();
        }}
        style={[swipeStyles.side, { backgroundColor: '#00C48C' }]}
      >
        <Check size={22} color="#FFFFFF" strokeWidth={2.5} />
        <Text style={swipeStyles.sideLabel}>Done</Text>
      </Pressable>
    );
  }, [fireComplete]);

  const renderRightActions = useCallback(() => {
    return (
      <Pressable
        onPress={() => {
          swipeRef.current?.close();
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          onDelete();
        }}
        style={[swipeStyles.side, { backgroundColor: '#FF3D3D' }]}
      >
        <Trash2 size={20} color="#FFFFFF" />
        <Text style={swipeStyles.sideLabel}>Delete</Text>
      </Pressable>
    );
  }, [onDelete]);

  const timeLabel = formatTimeFromMinutes(task.start_minutes);
  const accentMuted = subjectTint + '99';

  return (
    <Animated.View style={[rowFadeStyle, { marginBottom: 10 }]}>
      <Swipeable
        ref={swipeRef}
        enabled={!selectionMode}
        overshootLeft={false}
        overshootRight={false}
        renderLeftActions={selectionMode ? undefined : renderLeftActions}
        renderRightActions={selectionMode ? undefined : renderRightActions}
      >
        <Pressable
          onPress={() => {
            if (selectionMode) {
              onToggleSelect?.();
              return;
            }
            onPressRow?.();
          }}
          onLongPress={() => {
            if (selectionMode) return;
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            onLongPressRow?.();
          }}
          delayLongPress={480}
          style={[
            styles.card,
            {
              backgroundColor: cardBackground,
              borderColor: selected ? subjectTint : borderColor,
              borderWidth: selected ? 2 : 1,
            },
          ]}
        >
          <ConfettiBurst active={celebrateTick} />
          {selectionMode ? (
            <Pressable
              onPress={() => onToggleSelect?.()}
              hitSlop={12}
              style={[styles.selBox, { borderColor: subjectTint, backgroundColor: selected ? subjectTint : 'transparent' }]}
            >
              {selected ? <Check size={16} color="#FFFFFF" strokeWidth={2.5} /> : null}
            </Pressable>
          ) : (
            <Pressable
              onPress={fireComplete}
              hitSlop={10}
              style={[styles.checkCircle, { borderColor: subjectTint, backgroundColor: task.completed ? subjectTint : 'transparent' }]}
            >
              {task.completed ? <Check size={16} color="#FFFFFF" strokeWidth={2.5} /> : null}
            </Pressable>
          )}

          <View style={styles.center}>
            <View style={styles.titleWrap}>
              <Text style={[styles.title, { color: textColor }]} numberOfLines={2}>
                {task.title}
              </Text>
              <Animated.View style={[styles.strikeLine, { backgroundColor: mutedColor }, strikeStyle]} />
            </View>
            <View style={styles.metaRow}>
              <Text style={[styles.meta, { color: mutedColor }]} numberOfLines={1}>
                {task.subject ?? 'General'} • {formatDurationShort(task.duration_minutes)}
              </Text>
              <View style={styles.prio}>{priorityIcon(task.priority, subjectTint)}</View>
            </View>
          </View>

          <View style={styles.rightCol}>
            {timeLabel ? <Text style={[styles.time, { color: mutedColor }]}>{timeLabel}</Text> : null}
            {reorderEnabled && !selectionMode ? (
              <Pressable
                onLongPress={() => {
                  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  drag?.();
                }}
                delayLongPress={160}
                hitSlop={8}
                style={styles.dragHandle}
              >
                <GripVertical size={20} color={accentMuted} />
              </Pressable>
            ) : null}
          </View>
        </Pressable>
      </Swipeable>
    </Animated.View>
  );
}

const swipeStyles = StyleSheet.create({
  side: {
    width: 88,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 14,
    marginVertical: 2,
  },
  sideLabel: { color: '#FFFFFF', fontSize: 11, fontWeight: '700', marginTop: 4 },
});

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 12,
    minHeight: 72,
  },
  checkCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 2,
    marginRight: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selBox: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 2,
    marginRight: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { flex: 1, minWidth: 0 },
  titleWrap: { justifyContent: 'center', position: 'relative' },
  title: { fontSize: 15, fontWeight: '700' },
  strikeLine: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '50%',
    height: 2,
    borderRadius: 1,
    marginTop: -1,
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  meta: { fontSize: 12, flex: 1 },
  prio: { marginLeft: 4 },
  rightCol: { alignItems: 'flex-end', justifyContent: 'center', marginLeft: 8, minWidth: 56 },
  time: { fontSize: 12, fontWeight: '600' },
  dragHandle: { marginTop: 4, padding: 4 },
});
