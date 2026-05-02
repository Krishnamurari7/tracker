import { LinearGradient } from 'expo-linear-gradient';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import Toast from 'react-native-toast-message';
import {
  Award,
  BookMarked,
  BookOpen,
  BookText,
  ChevronRight,
  Crown,
  Gem,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Medal,
  Pencil,
  RotateCcw,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  UserCircle2,
  Users,
} from 'lucide-react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';

export { EditProfileScreen } from '@/screens/profile/EditProfileScreen';
import { profileIsStaff } from '@/lib/adminAccess';
import { TERMS_OF_SERVICE_URL, PRIVACY_POLICY_URL } from '@/lib/constants';
import { supabase } from '@/lib/supabase';
import { celebrateAchievements, evaluateAchievements } from '@/services/achievementService';
import { navigateToHomeStackScreen } from '@/navigation/navigationRef';
import type { ProfileStackParamList } from '@/navigation/types';
import { ScreenShell } from '@/screens/common/ScreenShell';
import { PremiumUpgradeScreen } from '@/screens/premium/PremiumUpgradeScreen';
import { useAuthStore } from '@/stores/authStore';
import { useExamStore } from '@/stores/examStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAppTheme } from '@/theme/ThemeProvider';

export { SyllabusTrackerScreen } from '@/screens/profile/SyllabusTrackerScreen';
export { RevisionScheduleScreen } from '@/screens/profile/RevisionScheduleScreen';
export { SettingsScreen } from '@/screens/profile/SettingsScreen';
export { BackupScreen } from '@/screens/profile/BackupScreen';
export { PYQScreen } from '@/screens/profile/PYQScreen';

type PlanUi = {
  label: string;
  bg: string;
  text: string;
};

type MenuItem = {
  key: string;
  label: string;
  icon: ReactNode;
  onPress: () => void;
  rightBadge?: string;
  premium?: boolean;
  danger?: boolean;
  highlighted?: boolean;
};

function buildInitials(name: string | null | undefined): string {
  if (!name) return 'ER';
  const chunks = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);
  if (!chunks.length) return 'ER';
  return chunks.map((part) => part[0]?.toUpperCase() ?? '').join('');
}

function withVersion(url: string | null | undefined, version: string | null | undefined): string | null {
  if (!url) return null;
  if (!version) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}v=${encodeURIComponent(version)}`;
}

function PlanBadge({ plan }: { plan: 'free' | 'premium' | 'pro' | string }) {
  const ui = useMemo<PlanUi>(() => {
    if (plan === 'premium') {
      return { label: 'PREMIUM ⭐', bg: '#FDE68A', text: '#92400E' };
    }
    if (plan === 'pro') {
      return { label: 'PRO 💎', bg: '#E9D5FF', text: '#6B21A8' };
    }
    return { label: 'FREE', bg: '#E5E7EB', text: '#374151' };
  }, [plan]);

  return (
    <View style={[styles.planBadge, { backgroundColor: ui.bg }]}>
      <Text style={[styles.planBadgeLabel, { color: ui.text }]}>{ui.label}</Text>
    </View>
  );
}

function StatBlock({
  label,
  value,
  borderColor,
  textColor,
  mutedColor,
}: {
  label: string;
  value: string;
  borderColor: string;
  textColor: string;
  mutedColor: string;
}) {
  return (
    <View style={[styles.statBlock, { borderColor }]}>
      <Text style={[styles.statValue, { color: textColor }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: mutedColor }]}>{label}</Text>
    </View>
  );
}

function MenuRow({
  item,
  isPremiumLocked,
  colors,
}: {
  item: MenuItem;
  isPremiumLocked: boolean;
  colors: ReturnType<typeof useAppTheme>['colors'];
}) {
  const content = (
    <Pressable
      style={({ pressed }) => [
        styles.menuRow,
        {
          backgroundColor: item.highlighted ? 'transparent' : colors.card,
          borderColor: item.highlighted ? 'transparent' : colors.border,
          opacity: pressed ? 0.82 : 1,
        },
        isPremiumLocked ? styles.premiumLockedRow : null,
      ]}
      onPress={item.onPress}
    >
      <View style={styles.menuLeft}>
        {item.icon}
        <Text style={[styles.menuLabel, { color: item.danger ? colors.danger : colors.text }]}>{item.label}</Text>
      </View>
      <View style={styles.menuRight}>
        {item.rightBadge ? (
          <View style={[styles.countBadge, { backgroundColor: `${colors.primary}22` }]}>
            <Text style={[styles.countBadgeLabel, { color: colors.primary }]}>{item.rightBadge}</Text>
          </View>
        ) : null}
        {isPremiumLocked ? <Text style={styles.lockEmoji}>🔒</Text> : null}
        <ChevronRight size={18} color={item.danger ? colors.danger : colors.textMuted} />
      </View>
    </Pressable>
  );

  if (!item.highlighted) {
    return content;
  }

  return (
    <LinearGradient colors={['#8B5CF6', '#6C63FF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.upgradeWrap}>
      {content}
    </LinearGradient>
  );
}

export function ProfileScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList>>();
  const { colors, spacing, typography } = useAppTheme();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const userExams = useExamStore((s) => s.userExams);
  const fetchUserExams = useExamStore((s) => s.fetchUserExams);
  const currentPlan = useSubscriptionStore((s) => s.currentPlan);
  const isPremium = useSubscriptionStore((s) => s.isPremium);
  const hydrateFromProfile = useSubscriptionStore((s) => s.hydrateFromProfile);
  const checkSubscription = useSubscriptionStore((s) => s.checkSubscription);
  const [deleting, setDeleting] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const avatarUrl = useMemo(
    () => withVersion(user?.avatar_url, user?.updated_at ?? null),
    [user?.avatar_url, user?.updated_at],
  );

  useEffect(() => {
    void fetchUserExams();
    hydrateFromProfile();
    void checkSubscription();
  }, [checkSubscription, fetchUserExams, hydrateFromProfile]);

  useEffect(() => {
    setAvatarFailed(false);
  }, [avatarUrl]);

  const educationAndCity = useMemo(() => {
    const education = user?.education_level?.trim();
    const city = user?.city?.trim();
    if (education && city) return `${education} • ${city}`;
    if (education) return education;
    if (city) return city;
    return 'Add education level and city';
  }, [user?.city, user?.education_level]);

  const totalStudyHours = useMemo(() => ((user?.total_study_minutes ?? 0) / 60).toFixed(1), [user?.total_study_minutes]);
  const currentStreak = useMemo(() => `${user?.streak_count ?? 0}d`, [user?.streak_count]);
  const examsTracking = useMemo(() => `${userExams.length}`, [userExams.length]);

  const openUrl = useCallback(async (url: string) => {
    const canOpen = await Linking.canOpenURL(url);
    if (!canOpen) return;
    await Linking.openURL(url);
  }, []);

  const shareApp = useCallback(async () => {
    const result = await Share.share({
      message: 'ExamReady helps you track exams, plan study, and stay consistent. Join me: https://examready.app',
    });
    if (result.action === Share.sharedAction) {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();
      if (!authUser?.id) return;
      const { data: prof } = await supabase.from('profiles').select('share_count').eq('id', authUser.id).maybeSingle();
      const next = (prof?.share_count ?? 0) + 1;
      const { error } = await supabase.from('profiles').update({ share_count: next }).eq('id', authUser.id);
      if (!error) {
        try {
          const n = await evaluateAchievements();
          celebrateAchievements(n);
        } catch {
          /* ignore */
        }
      }
    }
  }, []);

  const rateApp = useCallback(async () => {
    await openUrl('https://play.google.com/store/apps/details?id=com.examready.app');
  }, [openUrl]);

  const onLogout = useCallback(() => {
    Alert.alert('Logout', 'Do you want to logout from this account?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            const result = await logout();
            if (!result.success) {
              Toast.show({ type: 'error', text1: 'Logout failed', text2: result.error });
            }
          })();
        },
      },
    ]);
  }, [logout]);

  const performDeleteAccount = useCallback(async () => {
    setDeleting(true);
    try {
      const {
        data: { user: authUser },
      } = await supabase.auth.getUser();

      if (!authUser?.id) {
        Toast.show({ type: 'error', text1: 'Not signed in' });
        return;
      }

      const profileDelete = await supabase.from('profiles').delete().eq('id', authUser.id);
      if (profileDelete.error) {
        Toast.show({
          type: 'error',
          text1: 'Delete failed',
          text2: profileDelete.error.message,
        });
        return;
      }

      await logout();
      Toast.show({
        type: 'success',
        text1: 'Account deleted',
        text2: 'Your profile data was removed.',
      });
    } finally {
      setDeleting(false);
    }
  }, [logout]);

  const onDeleteAccount = useCallback(() => {
    Alert.alert('Delete account?', 'This action is irreversible and removes your profile data.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Continue',
        style: 'destructive',
        onPress: () => {
          Alert.alert('Final warning', 'Your progress, exams, and study profile may be lost forever.', [
            { text: 'Back', style: 'cancel' },
            {
              text: 'Yes, continue',
              style: 'destructive',
              onPress: () => {
                Alert.alert('Confirm delete', 'Delete your account now?', [
                  { text: 'No', style: 'cancel' },
                  {
                    text: deleting ? 'Deleting...' : 'Delete permanently',
                    style: 'destructive',
                    onPress: () => {
                      void performDeleteAccount();
                    },
                  },
                ]);
              },
            },
          ]);
        },
      },
    ]);
  }, [deleting, performDeleteAccount]);

  const studyItems: MenuItem[] = [
    {
      key: 'my-exams',
      label: 'My Exams',
      icon: <BookOpen size={18} color={colors.primary} />,
      onPress: () => navigation.navigate('MyExams'),
      rightBadge: `${userExams.length}`,
    },
    {
      key: 'syllabus',
      label: 'Syllabus Tracker',
      icon: <BookText size={18} color={colors.primary} />,
      onPress: () => navigation.navigate('SyllabusTracker'),
    },
    {
      key: 'revision',
      label: 'Revision Schedule',
      icon: <RotateCcw size={18} color={colors.primary} />,
      onPress: () => {
        if (!isPremium) {
          navigation.navigate('Subscription');
          return;
        }
        navigation.navigate('RevisionSchedule');
      },
      rightBadge: 'Premium',
      premium: true,
    },
    {
      key: 'pyq',
      label: 'PYQ Papers',
      icon: <GraduationCap size={18} color={colors.primary} />,
      onPress: () => navigation.navigate('PYQ'),
    },
  ];

  const adminMenuItems: MenuItem[] = useMemo(() => {
    if (!profileIsStaff(user?.role)) return [];
    return [
      {
        key: 'admin-panel',
        label: 'Admin Panel',
        icon: <LayoutDashboard size={18} color={colors.primary} />,
        onPress: () => navigation.navigate('AdminDashboard'),
      },
    ];
  }, [user?.role, colors.primary, navigation]);

  const socialItems: MenuItem[] = [
    {
      key: 'saved-quotes',
      label: 'Saved quotes',
      icon: <BookMarked size={18} color={colors.primary} />,
      onPress: () => navigateToHomeStackScreen('SavedQuotes'),
    },
    {
      key: 'topper-stories',
      label: 'Topper stories',
      icon: <Sparkles size={18} color={colors.primary} />,
      onPress: () => navigateToHomeStackScreen('TopperStories'),
    },
    {
      key: 'achievements',
      label: 'Achievements & Badges',
      icon: <Award size={18} color={colors.primary} />,
      onPress: () => navigation.navigate('Achievements'),
    },
    {
      key: 'leaderboard',
      label: 'Leaderboard',
      icon: <Trophy size={18} color={colors.primary} />,
      onPress: () => navigation.navigate('Leaderboard'),
    },
    {
      key: 'mentors',
      label: 'Mentors',
      icon: <Users size={18} color={colors.primary} />,
      onPress: () => navigation.navigate('MentorList'),
    },
  ];

  const appItems: MenuItem[] = [
    {
      key: 'settings',
      label: 'Settings',
      icon: <Settings size={18} color={colors.primary} />,
      onPress: () => navigation.navigate('Settings'),
    },
    {
      key: 'upgrade',
      label: 'Upgrade to Premium',
      icon: <Crown size={18} color="#FFFFFF" />,
      onPress: () => navigation.navigate('Subscription'),
      highlighted: true,
    },
    {
      key: 'share',
      label: 'Share App',
      icon: <Share2 size={18} color={colors.primary} />,
      onPress: () => {
        void shareApp();
      },
    },
    {
      key: 'rate',
      label: 'Rate Us',
      icon: <Star size={18} color={colors.primary} />,
      onPress: () => {
        void rateApp();
      },
    },
    {
      key: 'help',
      label: 'Help & Feedback',
      icon: <HelpCircle size={18} color={colors.primary} />,
      onPress: () => navigation.navigate('Feedback'),
    },
    {
      key: 'privacy',
      label: 'Privacy Policy',
      icon: <ShieldCheck size={18} color={colors.primary} />,
      onPress: () => {
        void openUrl(PRIVACY_POLICY_URL);
      },
    },
    {
      key: 'terms',
      label: 'Terms of Service',
      icon: <ShieldCheck size={18} color={colors.primary} />,
      onPress: () => {
        void openUrl(TERMS_OF_SERVICE_URL);
      },
    },
  ];

  const accountItems: MenuItem[] = [
    {
      key: 'logout',
      label: 'Logout',
      icon: <LogOut size={18} color={colors.danger} />,
      onPress: onLogout,
      danger: true,
    },
    {
      key: 'delete',
      label: deleting ? 'Delete Account (working...)' : 'Delete Account',
      icon: <Trash2 size={18} color={colors.danger} />,
      onPress: onDeleteAccount,
      danger: true,
    },
  ];

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.md, paddingBottom: spacing.xxl, gap: spacing.md }}>
        <View style={[styles.headerCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.avatarRow}>
            <View style={[styles.avatarWrap, { backgroundColor: `${colors.primary}1F` }]}>
              {avatarUrl && !avatarFailed ? (
                <Image source={{ uri: avatarUrl }} style={styles.avatar} onError={() => setAvatarFailed(true)} />
              ) : (
                <Text style={[styles.avatarInitials, { color: colors.primary }]}>{buildInitials(user?.name)}</Text>
              )}
              <Pressable style={[styles.avatarEdit, { backgroundColor: colors.primary }]} onPress={() => navigation.navigate('EditProfile')}>
                <Pencil size={12} color="#FFFFFF" />
              </Pressable>
            </View>
            <View style={styles.headerInfo}>
              <Text style={[styles.name, { color: colors.text, fontSize: typography.size.lg }]}>{user?.name ?? 'Learner'}</Text>
              <Text style={[styles.meta, { color: colors.textMuted }]}>{educationAndCity}</Text>
              <PlanBadge plan={currentPlan} />
            </View>
          </View>
          <Pressable
            style={({ pressed }) => [
              styles.editBtn,
              { borderColor: colors.border, backgroundColor: colors.background, opacity: pressed ? 0.8 : 1 },
            ]}
            onPress={() => navigation.navigate('EditProfile')}
          >
            <UserCircle2 size={16} color={colors.text} />
            <Text style={[styles.editBtnLabel, { color: colors.text }]}>Edit Profile</Text>
          </Pressable>
        </View>

        <View style={styles.statsRow}>
          <StatBlock
            label="Total Study Hours"
            value={totalStudyHours}
            borderColor={colors.border}
            textColor={colors.text}
            mutedColor={colors.textMuted}
          />
          <StatBlock
            label="Current Streak"
            value={currentStreak}
            borderColor={colors.border}
            textColor={colors.text}
            mutedColor={colors.textMuted}
          />
          <StatBlock
            label="Exams Tracking"
            value={examsTracking}
            borderColor={colors.border}
            textColor={colors.text}
            mutedColor={colors.textMuted}
          />
        </View>

        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>Study</Text>
          {studyItems.map((item) => (
            <MenuRow key={item.key} item={item} colors={colors} isPremiumLocked={Boolean(item.premium && !isPremium)} />
          ))}
        </View>

        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>Social</Text>
          {socialItems.map((item) => (
            <MenuRow key={item.key} item={item} colors={colors} isPremiumLocked={false} />
          ))}
        </View>

        {adminMenuItems.length > 0 ? (
          <View style={styles.sectionWrap}>
            <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>Admin</Text>
            {adminMenuItems.map((item) => (
              <MenuRow key={item.key} item={item} colors={colors} isPremiumLocked={false} />
            ))}
          </View>
        ) : null}

        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>App</Text>
          {appItems.map((item) => (
            <MenuRow key={item.key} item={item} colors={colors} isPremiumLocked={false} />
          ))}
        </View>

        <View style={styles.sectionWrap}>
          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>Account</Text>
          {accountItems.map((item) => (
            <MenuRow key={item.key} item={item} colors={colors} isPremiumLocked={false} />
          ))}
        </View>

        {currentPlan === 'pro' ? (
          <View style={[styles.proNote, { backgroundColor: '#F3E8FF' }]}>
            <Gem size={16} color="#7E22CE" />
            <Text style={styles.proNoteText}>You are on PRO plan with full access.</Text>
          </View>
        ) : currentPlan === 'premium' ? (
          <View style={[styles.proNote, { backgroundColor: '#FEF3C7' }]}>
            <Medal size={16} color="#92400E" />
            <Text style={[styles.proNoteText, { color: '#92400E' }]}>You are on PREMIUM plan.</Text>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

export function MyExamsScreen() {
  const { colors, spacing, typography } = useAppTheme();
  const userExams = useExamStore((s) => s.userExams);
  const selectedExam = useExamStore((s) => s.selectedExam);
  const fetchUserExams = useExamStore((s) => s.fetchUserExams);
  const setSelectedExam = useExamStore((s) => s.setSelectedExam);
  const removeExam = useExamStore((s) => s.removeExam);
  const loadingFetch = useExamStore((s) => s.loading.fetchUser);
  const loadingMutate = useExamStore((s) => s.loading.mutate);

  useEffect(() => {
    void fetchUserExams();
  }, [fetchUserExams]);

  const onRemoveExam = useCallback(
    (userExamId: string) => {
      Alert.alert('Remove exam', 'Do you want to remove this exam from tracking?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              const result = await removeExam(userExamId);
              if (!result.success) {
                Toast.show({ type: 'error', text1: 'Could not remove exam', text2: result.error });
              }
            })();
          },
        },
      ]);
    },
    [removeExam],
  );

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.md, paddingBottom: spacing.xxl, gap: spacing.md }}>
        <Pressable
          onPress={() => navigateToHomeStackScreen('AddExam')}
          style={({ pressed }) => [
            styles.myExamPrimaryBtn,
            {
              backgroundColor: colors.primary,
              opacity: pressed ? 0.86 : 1,
            },
          ]}
        >
          <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: typography.size.sm }}>+ Add exam</Text>
        </Pressable>

        <Pressable
          onPress={() => void fetchUserExams()}
          style={({ pressed }) => [
            styles.myExamRefreshBtn,
            {
              borderColor: colors.border,
              backgroundColor: colors.card,
              opacity: pressed ? 0.86 : 1,
            },
          ]}
        >
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: typography.size.sm }}>Refresh</Text>
        </Pressable>

        {loadingFetch ? (
          <View style={[styles.centered, { minHeight: 180 }]}>
            <ActivityIndicator color={colors.primary} />
          </View>
        ) : userExams.length === 0 ? (
          <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={{ color: colors.text, fontWeight: '700', fontSize: typography.size.md }}>No exams yet</Text>
            <Text style={{ color: colors.textMuted, marginTop: 6 }}>
              Add an exam to start syllabus, planner, and analytics tracking.
            </Text>
          </View>
        ) : (
          userExams.map((ue) => {
            const isSelected = selectedExam?.id != null && ue.exam_id === selectedExam.id;
            const examName = ue.exam?.name ?? 'Custom exam';
            return (
              <View
                key={ue.id}
                style={[
                  styles.myExamCard,
                  {
                    backgroundColor: colors.card,
                    borderColor: isSelected ? colors.primary : colors.border,
                  },
                ]}
              >
                <Pressable
                  onPress={() => setSelectedExam(ue.exam ?? null)}
                  style={({ pressed }) => [
                    styles.myExamMain,
                    { opacity: pressed ? 0.88 : 1 },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text, fontWeight: '800', fontSize: typography.size.md }}>
                      {examName}
                    </Text>
                    {isSelected ? (
                      <Text style={{ color: colors.primary, marginTop: 4, fontWeight: '700', fontSize: typography.size.xs }}>
                        Selected exam
                      </Text>
                    ) : null}
                  </View>
                </Pressable>

                <View style={styles.myExamActions}>
                  {ue.exam_id ? (
                    <Pressable
                      onPress={() => navigateToHomeStackScreen('ExamDetail', { examId: ue.exam_id! })}
                      style={({ pressed }) => [
                        styles.myExamActionBtn,
                        { borderColor: colors.border, backgroundColor: colors.background, opacity: pressed ? 0.86 : 1 },
                      ]}
                    >
                      <Text style={{ color: colors.text, fontWeight: '700', fontSize: typography.size.xs }}>Open</Text>
                    </Pressable>
                  ) : null}

                  <Pressable
                    onPress={() => onRemoveExam(ue.id)}
                    disabled={loadingMutate}
                    style={({ pressed }) => [
                      styles.myExamActionBtn,
                      {
                        borderColor: colors.danger,
                        backgroundColor: `${colors.danger}12`,
                        opacity: pressed || loadingMutate ? 0.7 : 1,
                      },
                    ]}
                  >
                    <Text style={{ color: colors.danger, fontWeight: '700', fontSize: typography.size.xs }}>
                      Remove
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

export { AchievementsScreen } from '@/screens/profile/AchievementsScreen';
export { LeaderboardScreen } from '@/screens/profile/LeaderboardScreen';

export { MentorListScreen } from '@/screens/profile/MentorListScreen';
export { MentorDetailScreen } from '@/screens/profile/MentorDetailScreen';
export { MentorContentDetailScreen } from '@/screens/profile/MentorContentDetailScreen';

export function SubscriptionScreen() {
  return <PremiumUpgradeScreen />;
}

export function FeedbackScreen() {
  return <ScreenShell title="Feedback" />;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 14,
  },
  avatarRow: {
    flexDirection: 'row',
    gap: 12,
  },
  avatarWrap: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatar: {
    width: 80,
    height: 80,
  },
  avatarInitials: {
    fontSize: 28,
    fontWeight: '800',
  },
  avatarEdit: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerInfo: {
    flex: 1,
    justifyContent: 'center',
    gap: 4,
  },
  name: {
    fontWeight: '800',
  },
  meta: {
    fontSize: 13,
  },
  planBadge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    marginTop: 2,
  },
  planBadgeLabel: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  editBtn: {
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  editBtnLabel: {
    fontSize: 14,
    fontWeight: '700',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statBlock: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 14,
    minHeight: 72,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF08',
    paddingHorizontal: 6,
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
  },
  statLabel: {
    fontSize: 11,
    marginTop: 3,
    textAlign: 'center',
  },
  sectionWrap: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    paddingHorizontal: 2,
  },
  menuRow: {
    minHeight: 52,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  premiumLockedRow: {
    borderColor: '#FCD34D',
    backgroundColor: '#FFFBEB',
  },
  menuLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
  },
  menuLabel: {
    fontSize: 15,
    fontWeight: '600',
    flexShrink: 1,
  },
  menuRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  countBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  countBadgeLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  lockEmoji: {
    fontSize: 14,
  },
  upgradeWrap: {
    borderRadius: 14,
  },
  proNote: {
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  proNoteText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#7E22CE',
  },
  myExamPrimaryBtn: {
    minHeight: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  myExamRefreshBtn: {
    minHeight: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  emptyCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  myExamCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  myExamMain: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  myExamActions: {
    flexDirection: 'row',
    gap: 10,
  },
  myExamActionBtn: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
});
