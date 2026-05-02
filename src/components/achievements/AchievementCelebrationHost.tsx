import { useEffect } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';

import { useAchievementCelebrationStore } from '@/stores/achievementCelebrationStore';
import { useAppTheme } from '@/theme/ThemeProvider';

export function AchievementCelebrationHost() {
  const queue = useAchievementCelebrationStore((s) => s.queue);
  const shift = useAchievementCelebrationStore((s) => s.shift);
  const { colors, spacing, typography } = useAppTheme();
  const current = queue[0];

  useEffect(() => {
    if (current) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  }, [current]);

  return (
    <Modal visible={Boolean(current)} transparent animationType="fade" onRequestClose={shift}>
      <Pressable style={styles.backdrop} onPress={shift}>
        <Pressable
          style={[styles.card, { backgroundColor: colors.card, padding: spacing.lg }]}
          onPress={(e) => e.stopPropagation()}
        >
          <Text style={[styles.emoji, { fontSize: 48 }]}>{current?.icon ?? '🏅'}</Text>
          <Text style={[styles.title, { color: colors.text, fontSize: typography.size.xl }]}>Achievement unlocked</Text>
          <Text style={[styles.name, { color: colors.primary }]}>{current?.title}</Text>
          {current?.description ? (
            <Text style={[styles.desc, { color: colors.textMuted }]}>{current.description}</Text>
          ) : null}
          <Pressable
            style={[styles.btn, { backgroundColor: colors.primary }]}
            onPress={() => {
              shift();
            }}
          >
            <Text style={styles.btnLabel}>Nice!</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: '#000000AA',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    borderRadius: 20,
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    gap: 10,
  },
  emoji: {
    marginBottom: 4,
  },
  title: {
    fontWeight: '700',
    textAlign: 'center',
  },
  name: {
    fontSize: 20,
    fontWeight: '800',
    textAlign: 'center',
  },
  desc: {
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  btn: {
    marginTop: 8,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 28,
    alignSelf: 'stretch',
    alignItems: 'center',
  },
  btnLabel: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});
