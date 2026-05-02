import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import * as ImagePicker from 'expo-image-picker';
import { Camera } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Toast from 'react-native-toast-message';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { INDIAN_STATES_AND_UTS } from '@/data/indianStates';
import { filterIndianCities } from '@/data/indianCities';
import enMessages from '@/i18n/en.json';
import hiMessages from '@/i18n/hi.json';
import { getMessages } from '@/i18n';
import { supabase } from '@/lib/supabase';
import type { AuthStackParamList } from '@/navigation/types';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore, type AppLanguage } from '@/stores/settingsStore';
import { useAppTheme } from '@/theme/ThemeProvider';

const SETUP_TOTAL_STEPS = 3;
const SETUP_CURRENT_STEP = 1;

const EDUCATION_DB_VALUES = [
  '10th Class',
  '12th Class',
  'Undergraduate',
  'Graduate',
  'Post Graduate',
  'Working Professional',
] as const;

type EducationKey = '10th' | '12th' | 'undergraduate' | 'graduate' | 'postGraduate' | 'working';

const EDUCATION_KEYS: EducationKey[] = [
  '10th',
  '12th',
  'undergraduate',
  'graduate',
  'postGraduate',
  'working',
];

function interpolateStep(template: string, current: number, total: number): string {
  return template.replace(/\{\{current\}\}/g, String(current)).replace(/\{\{total\}\}/g, String(total));
}

function resolveMime(uri: string, mimeType: string | undefined): string {
  if (mimeType) return mimeType;
  const u = uri.toLowerCase();
  if (u.endsWith('.png')) return 'image/png';
  if (u.endsWith('.webp')) return 'image/webp';
  if (u.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

async function uploadAvatarToSupabase(userId: string, uri: string, mimeType: string | undefined): Promise<string> {
  const resolved = resolveMime(uri, mimeType);
  const lower = resolved.toLowerCase();
  const ext = lower.includes('png') ? 'png' : lower.includes('webp') ? 'webp' : lower.includes('gif') ? 'gif' : 'jpg';
  const contentType = resolved;
  const path = `${userId}/${Date.now()}.${ext}`;

  const response = await fetch(uri);
  const arrayBuffer = await response.arrayBuffer();
  const body = new Uint8Array(arrayBuffer);

  const { error: upErr } = await supabase.storage.from('avatars').upload(path, body, {
    contentType,
    upsert: true,
  });
  if (upErr) throw upErr;

  const { data } = supabase.storage.from('avatars').getPublicUrl(path);
  return data.publicUrl;
}

export function ProfileSetupScreen() {
  const { colors, typography, spacing } = useAppTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<AuthStackParamList>>();

  const session = useAuthStore((s) => s.session);
  const profile = useAuthStore((s) => s.user);
  const refreshSession = useAuthStore((s) => s.refreshSession);

  const language = useSettingsStore((s) => s.language);
  const setLanguage = useSettingsStore((s) => s.setLanguage);

  const messages = useMemo(() => getMessages(enMessages, hiMessages, language), [language]);

  const educationOptions = useMemo(
    () =>
      EDUCATION_KEYS.map((key, i) => ({
        key,
        value: EDUCATION_DB_VALUES[i],
        label: messages.profileSetup.educationLevels[key],
      })),
    [messages],
  );

  const [fullName, setFullName] = useState(() => profile?.name?.trim() || '');
  const [education, setEducation] = useState<string | null>(profile?.education_level ?? null);
  const [city, setCity] = useState(profile?.city ?? '');
  const [stateVal, setStateVal] = useState(profile?.state ?? '');
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [avatarMime, setAvatarMime] = useState<string | undefined>(undefined);
  const [existingAvatarUrl] = useState(profile?.avatar_url ?? null);

  const [cityFocused, setCityFocused] = useState(false);
  const citySuggestions = useMemo(() => filterIndianCities(city, 8), [city]);

  const [educationModal, setEducationModal] = useState(false);
  const [stateModal, setStateModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const educationLabel = useMemo(() => {
    if (!education) return '';
    const found = educationOptions.find((o) => o.value === education);
    return found?.label ?? education;
  }, [education, educationOptions]);

  const onPickAvatar = useCallback(async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Toast.show({ type: 'error', text1: messages.profileSetup.permissionDenied });
      return;
    }
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
      });
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      setAvatarUri(asset.uri);
      setAvatarMime(asset.mimeType ?? undefined);
    } catch {
      Toast.show({ type: 'error', text1: messages.profileSetup.pickImageFailed });
    }
  }, [messages.profileSetup.permissionDenied, messages.profileSetup.pickImageFailed]);

  const onContinue = useCallback(async () => {
    const trimmed = fullName.trim();
    if (trimmed.length < 2) {
      Toast.show({ type: 'error', text1: messages.profileSetup.fullName, text2: messages.profileSetup.fullNameError });
      return;
    }

    const uid = session?.user?.id;
    if (!uid) {
      Toast.show({ type: 'error', text1: messages.profileSetup.saveFailed });
      return;
    }

    setSubmitting(true);
    try {
      let finalAvatar = existingAvatarUrl;
      if (avatarUri) {
        try {
          finalAvatar = await uploadAvatarToSupabase(uid, avatarUri, avatarMime);
        } catch (e) {
          const msg = e instanceof Error ? e.message : messages.profileSetup.uploadFailed;
          Toast.show({ type: 'error', text1: messages.profileSetup.uploadFailed, text2: msg });
          setSubmitting(false);
          return;
        }
      }

      const lang: AppLanguage = language === 'hi' ? 'hi' : 'en';

      const { error } = await supabase.from('profiles').upsert(
        {
          id: uid,
          name: trimmed,
          email: session.user.email ?? profile?.email ?? null,
          phone: session.user.phone ?? profile?.phone ?? null,
          avatar_url: finalAvatar,
          city: city.trim() || null,
          state: stateVal.trim() || null,
          education_level: education,
          language: lang,
          // Mark complete only after StudyPreference (step 3 of 3).
          profile_setup_completed: false,
        },
        { onConflict: 'id' },
      );

      if (error) {
        Toast.show({ type: 'error', text1: messages.profileSetup.saveFailed, text2: error.message });
        setSubmitting(false);
        return;
      }

      await refreshSession();
      navigation.replace('ExamSelection');
    } catch (e) {
      const msg = e instanceof Error ? e.message : messages.profileSetup.saveFailed;
      Toast.show({ type: 'error', text1: messages.profileSetup.saveFailed, text2: msg });
    } finally {
      setSubmitting(false);
    }
  }, [
    avatarMime,
    avatarUri,
    city,
    education,
    existingAvatarUrl,
    fullName,
    language,
    messages.profileSetup,
    navigation,
    profile?.email,
    profile?.phone,
    refreshSession,
    session?.user,
    stateVal,
  ]);

  const displayAvatar = avatarUri ?? existingAvatarUrl;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scroll,
            {
              paddingTop: Math.max(insets.top, spacing.lg),
              paddingBottom: Math.max(insets.bottom, spacing.xl) + spacing.lg,
              paddingHorizontal: spacing.lg,
            },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={[styles.stepLabel, { color: colors.textMuted, fontSize: typography.size.sm }]}>
            {interpolateStep(messages.profileSetup.step, SETUP_CURRENT_STEP, SETUP_TOTAL_STEPS)}
          </Text>
          <View style={[styles.progressTrack, { backgroundColor: colors.border, marginTop: spacing.sm }]}>
            <View
              style={[
                styles.progressFill,
                {
                  backgroundColor: colors.primary,
                  width: `${(SETUP_CURRENT_STEP / SETUP_TOTAL_STEPS) * 100}%`,
                },
              ]}
            />
          </View>

          <Text style={[styles.title, { color: colors.text, fontSize: typography.size.xxl, marginTop: spacing.lg }]}>
            {messages.profileSetup.title}
          </Text>

          <Pressable
            accessibilityRole="button"
            onPress={() => void onPickAvatar()}
            style={({ pressed }) => [styles.avatarWrap, { opacity: pressed ? 0.9 : 1, marginTop: spacing.lg }]}
          >
            <View style={[styles.avatarCircle, { borderColor: colors.border, backgroundColor: colors.card }]}>
              {displayAvatar ? (
                <Image source={{ uri: displayAvatar }} style={styles.avatarImage} />
              ) : (
                <Text style={[styles.avatarPlaceholder, { color: colors.textMuted, fontSize: typography.size.xl }]}>
                  {trimmedInitials(fullName)}
                </Text>
              )}
              <View style={[styles.cameraBadge, { backgroundColor: colors.primary }]}>
                <Camera color="#FFFFFF" size={18} strokeWidth={2.2} />
              </View>
            </View>
            <Text style={[styles.avatarHint, { color: colors.primary, fontSize: typography.size.sm, marginTop: spacing.sm }]}>
              {messages.profileSetup.avatarHint}
            </Text>
          </Pressable>

          <FieldLabel color={colors.textMuted} size={typography.size.sm} text={messages.profileSetup.fullName} spacingTop={spacing.lg} />
          <TextInput
            value={fullName}
            onChangeText={setFullName}
            placeholder={messages.profileSetup.fullName}
            placeholderTextColor={colors.textMuted}
            autoCapitalize="words"
            style={[
              styles.input,
              {
                borderColor: colors.border,
                backgroundColor: colors.card,
                color: colors.text,
                fontSize: typography.size.md,
                marginTop: spacing.xs,
              },
            ]}
          />

          <FieldLabel color={colors.textMuted} size={typography.size.sm} text={messages.profileSetup.education} spacingTop={spacing.md} />
          <Pressable
            accessibilityRole="button"
            onPress={() => setEducationModal(true)}
            style={({ pressed }) => [
              styles.input,
              styles.selector,
              {
                borderColor: colors.border,
                backgroundColor: colors.card,
                opacity: pressed ? 0.92 : 1,
                marginTop: spacing.xs,
              },
            ]}
          >
            <Text
              style={{
                color: educationLabel ? colors.text : colors.textMuted,
                fontSize: typography.size.md,
              }}
            >
              {educationLabel || messages.profileSetup.educationPlaceholder}
            </Text>
          </Pressable>

          <FieldLabel color={colors.textMuted} size={typography.size.sm} text={messages.profileSetup.city} spacingTop={spacing.md} />
          <TextInput
            value={city}
            onChangeText={setCity}
            placeholder={messages.profileSetup.cityPlaceholder}
            placeholderTextColor={colors.textMuted}
            onFocus={() => setCityFocused(true)}
            onBlur={() => setTimeout(() => setCityFocused(false), 150)}
            style={[
              styles.input,
              {
                borderColor: colors.border,
                backgroundColor: colors.card,
                color: colors.text,
                fontSize: typography.size.md,
                marginTop: spacing.xs,
              },
            ]}
          />
          {cityFocused && citySuggestions.length > 0 ? (
            <View
              style={[
                styles.suggestBox,
                { borderColor: colors.border, backgroundColor: colors.card, marginTop: spacing.xs },
              ]}
            >
              {citySuggestions.map((c) => (
                <Pressable
                  key={c}
                  accessibilityRole="button"
                  onPress={() => {
                    setCity(c);
                    setCityFocused(false);
                  }}
                  style={({ pressed }) => [
                    styles.suggestRow,
                    { borderBottomColor: colors.border, opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  <Text style={{ color: colors.text, fontSize: typography.size.md }}>{c}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          <FieldLabel color={colors.textMuted} size={typography.size.sm} text={messages.profileSetup.state} spacingTop={spacing.md} />
          <Pressable
            accessibilityRole="button"
            onPress={() => setStateModal(true)}
            style={({ pressed }) => [
              styles.input,
              styles.selector,
              {
                borderColor: colors.border,
                backgroundColor: colors.card,
                opacity: pressed ? 0.92 : 1,
                marginTop: spacing.xs,
              },
            ]}
          >
            <Text
              style={{
                color: stateVal ? colors.text : colors.textMuted,
                fontSize: typography.size.md,
              }}
            >
              {stateVal || messages.profileSetup.statePlaceholder}
            </Text>
          </Pressable>

          <FieldLabel color={colors.textMuted} size={typography.size.sm} text={messages.profileSetup.language} spacingTop={spacing.lg} />
          <View style={[styles.langRow, { marginTop: spacing.sm, gap: spacing.sm }]}>
            {(['en', 'hi'] as const).map((code) => {
              const active = language === code;
              return (
                <Pressable
                  key={code}
                  accessibilityRole="button"
                  onPress={() => void setLanguage(code)}
                  style={[
                    styles.langPill,
                    {
                      borderColor: active ? colors.primary : colors.border,
                      backgroundColor: active ? colors.primary : colors.card,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: typography.size.md,
                      fontWeight: '700',
                      color: active ? '#FFFFFF' : colors.text,
                    }}
                  >
                    {code === 'en' ? 'English' : 'हिंदी'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            accessibilityRole="button"
            disabled={submitting}
            onPress={() => void onContinue()}
            style={({ pressed }) => [
              styles.continueBtn,
              {
                backgroundColor: colors.primary,
                marginTop: spacing.xl,
                opacity: submitting ? 0.65 : pressed ? 0.92 : 1,
              },
            ]}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={[styles.continueText, { fontSize: typography.size.md }]}>{messages.profileSetup.continue}</Text>
            )}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      <Modal visible={educationModal} animationType="slide" transparent>
        <Pressable style={styles.modalBackdrop} onPress={() => setEducationModal(false)}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[styles.modalSheet, { backgroundColor: colors.card, paddingBottom: insets.bottom + spacing.md }]}
          >
            <Text style={[styles.modalTitle, { color: colors.text, fontSize: typography.size.lg }]}>{messages.profileSetup.education}</Text>
            <FlatList
              data={educationOptions}
              keyExtractor={(item) => item.value}
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setEducation(item.value);
                    setEducationModal(false);
                  }}
                  style={({ pressed }) => [
                    styles.modalRow,
                    { borderBottomColor: colors.border, opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  <Text style={{ color: colors.text, fontSize: typography.size.md }}>{item.label}</Text>
                </Pressable>
              )}
            />
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={stateModal} animationType="slide" transparent>
        <Pressable style={styles.modalBackdrop} onPress={() => setStateModal(false)}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={[styles.modalSheet, { backgroundColor: colors.card, paddingBottom: insets.bottom + spacing.md, maxHeight: '70%' }]}
          >
            <Text style={[styles.modalTitle, { color: colors.text, fontSize: typography.size.lg }]}>{messages.profileSetup.state}</Text>
            <FlatList
              data={INDIAN_STATES_AND_UTS}
              keyExtractor={(item) => item}
              renderItem={({ item }) => (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setStateVal(item);
                    setStateModal(false);
                  }}
                  style={({ pressed }) => [
                    styles.modalRow,
                    { borderBottomColor: colors.border, opacity: pressed ? 0.85 : 1 },
                  ]}
                >
                  <Text style={{ color: colors.text, fontSize: typography.size.md }}>{item}</Text>
                </Pressable>
              )}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function trimmedInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

function FieldLabel({
  text,
  color,
  size,
  spacingTop,
}: {
  text: string;
  color: string;
  size: number;
  spacingTop: number;
}) {
  return (
    <Text style={[styles.fieldLabel, { color, fontSize: size, marginTop: spacingTop, fontWeight: '600' }]}>{text}</Text>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  flex: { flex: 1 },
  scroll: { flexGrow: 1 },
  stepLabel: { fontWeight: '600' },
  progressTrack: { height: 4, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  title: { fontWeight: '800' },
  avatarWrap: { alignSelf: 'center', alignItems: 'center' },
  avatarCircle: {
    width: 112,
    height: 112,
    borderRadius: 999,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: { width: '100%', height: '100%' },
  avatarPlaceholder: { fontWeight: '700' },
  cameraBadge: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 34,
    height: 34,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
 },
  avatarHint: { fontWeight: '600' },
  fieldLabel: {},
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 14 : 10,
  },
  selector: { justifyContent: 'center', minHeight: 48 },
  suggestBox: { borderWidth: 1, borderRadius: 12, overflow: 'hidden' },
  suggestRow: { paddingVertical: 12, paddingHorizontal: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  langRow: { flexDirection: 'row', flexWrap: 'wrap' },
  langPill: {
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  continueBtn: {
    borderRadius: 14,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueText: { color: '#FFFFFF', fontWeight: '800' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 16,
    maxHeight: '55%',
  },
  modalTitle: { fontWeight: '800', marginBottom: 8 },
  modalRow: { paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
});
