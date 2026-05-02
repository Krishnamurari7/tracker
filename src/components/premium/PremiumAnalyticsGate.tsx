import { BlurView } from 'expo-blur';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { navigateToPremiumUpgrade } from '@/navigation/navigationRef';
import { useAppTheme } from '@/theme/ThemeProvider';

type Props = {
  isPremium: boolean;
  /** Shown in the overlay under the upgrade button */
  subtitle?: string;
  children: React.ReactNode;
};

export function PremiumAnalyticsGate({ isPremium, subtitle, children }: Props) {
  const { colors, typography, spacing } = useAppTheme();

  if (isPremium) {
    return <>{children}</>;
  }

  return (
    <View style={styles.wrap}>
      <View style={styles.inner}>{children}</View>
      {Platform.OS === 'web' ? (
        <View
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundColor: 'rgba(15, 17, 23, 0.78)',
              justifyContent: 'center',
              alignItems: 'center',
              padding: spacing.lg,
            },
          ]}
        >
          <Text style={[styles.title, { color: colors.text, fontSize: typography.size.lg }]}>Premium analytics</Text>
          {subtitle ? (
            <Text
              style={{
                color: colors.textMuted,
                fontSize: typography.size.sm,
                textAlign: 'center',
                marginTop: spacing.sm,
 }}
            >
              {subtitle}
            </Text>
          ) : null}
          <View style={{ marginTop: spacing.md }}>
            <Button title="Upgrade to unlock" onPress={navigateToPremiumUpgrade} />
          </View>
        </View>
      ) : (
        <BlurView intensity={60} tint="dark" style={StyleSheet.absoluteFill}>
          <View
            style={{
              flex: 1,
              justifyContent: 'center',
              alignItems: 'center',
              padding: spacing.lg,
            }}
          >
            <Text style={[styles.title, { color: '#F9FAFB', fontSize: typography.size.lg }]}>Premium analytics</Text>
            {subtitle ? (
              <Text
                style={{
                  color: 'rgba(249, 250, 251, 0.75)',
                  fontSize: typography.size.sm,
                  textAlign: 'center',
                  marginTop: spacing.sm,
                }}
              >
                {subtitle}
              </Text>
            ) : null}
            <View style={{ marginTop: spacing.md }}>
              <Button title="Upgrade to unlock" onPress={navigateToPremiumUpgrade} />
            </View>
          </View>
        </BlurView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
    overflow: 'hidden',
    borderRadius: 16,
  },
  inner: {
    opacity: 0.92,
  },
  title: {
    fontWeight: '800',
    textAlign: 'center',
  },
});
