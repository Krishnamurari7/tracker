import { useNavigation } from '@react-navigation/native';
import { useEffect } from 'react';
import { Text, View } from 'react-native';
import Toast from 'react-native-toast-message';

import { profileIsStaff } from '@/lib/adminAccess';
import { useAuthStore } from '@/stores/authStore';
import { useAppTheme } from '@/theme/ThemeProvider';

export function useAdminAccessGuard(): boolean {
  const navigation = useNavigation();
  const role = useAuthStore((s) => s.user?.role);
  const isStaff = profileIsStaff(role);

  useEffect(() => {
    if (isStaff) return;
    Toast.show({
      type: 'error',
      text1: 'Access denied',
      text2: 'Admin access is required for this screen.',
    });
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('Profile' as never);
    }
  }, [isStaff, navigation]);

  return isStaff;
}

export function AdminAccessDeniedFallback() {
  const { colors } = useAppTheme();
  return (
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background }}>
      <Text style={{ color: colors.textMuted }}>Admin access required.</Text>
    </View>
  );
}
