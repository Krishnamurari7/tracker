import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useMemo, useState } from 'react';
import * as ImagePicker from 'expo-image-picker';
import { Camera } from 'lucide-react-native';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Toast from 'react-native-toast-message';

import { filterIndianCities } from '@/data/indianCities';
import { INDIAN_STATES_AND_UTS } from '@/data/indianStates';
import { supabase } from '@/lib/supabase';
import type { ProfileStackParamList } from '@/navigation/types';
import { useAuthStore } from '@/stores/authStore';
import { useAppTheme } from '@/theme/ThemeProvider';

const EDUCATION_LEVELS = [
  '10th Class',
  '12th Class',
  'Undergraduate',
  'Graduate',
  'Post Graduate',
  'Working Professional',
] as const;

function resolveMime(uri: string, mimeType: string | undefined): string {
  if (mimeType && mimeType.startsWith('image/')) return mimeType;
  const u = uri.toLowerCase();
  if (u.endsWith('.png')) return 'image/png';
  if (u.endsWith('.webp')) return 'image/webp';
  if (u.endsWith('.gif')) return 'image/gif';
  return 'image/jpeg';
}

function withVersion(url: string | null | undefined, version: string | null | undefined): string | null {
  if (!url) return null;
  if (!version) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}v=${encodeURIComponent(version)}`;
}

async function uploadAvatarToSupabase(userId: string, uri: string, mimeType: string | undefined): Promise<string> {
  const resolved = resolveMime(uri, mimeType);
  const lower = resolved.toLowerCase();
  const ext = lower.includes('png') ? 'png' : lower.includes('webp') ? 'webp' : lower.includes('gif') ? 'gif' : 'jpg';
  const path = `${userId}/${Date.now()}.${ext}`;

  const response = await fetch(uri);
  const arrayBuffer = await response.arrayBuffer();
  const body = new Uint8Array(arrayBuffer);

  const { error: upErr } = await supabase.storage.from('avatars').upload(path, body, {
    contentType: resolved,
    upsert: true,
  });
  if (upErr) throw upErr;

  const { data } = supabase.storage.from('avatars').getPublicUrl(path);
  return data.publicUrl;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'ER';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

export function EditProfileScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList>>();
  const { colors, spacing, typography } = useAppTheme();

  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);

  const [name, setName] = useState(user?.name ?? '');
  const [education, setEducation] = useState(user?.education_level ?? '');
  const [city, setCity] = useState(user?.city ?? '');
  const [stateVal, setStateVal] = useState(user?.state ?? '');
  const [cityFocused, setCityFocused] = useState(false);
  const [saving, setSaving] = useState(false);
  const [avatarUri, setAvatarUri] = useState<string | null>(null);
  const [avatarMime, setAvatarMime] = useState<string | undefined>(undefined);
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);

  const citySuggestions = useMemo(() => filterIndianCities(city, 8), [city]);
  const avatarPreview = useMemo(
    () => (avatarUri ? avatarUri : withVersion(user?.avatar_url, user?.updated_at ?? null)),
    [avatarUri, user?.avatar_url, user?.updated_at],
  );

  const onPickAvatar = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Toast.show({ type: 'error', text1: 'Photo permission denied' });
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
      setAvatarLoadFailed(false);
    } catch {
      Toast.show({ type: 'error', text1: 'Could not pick image' });
    }
  };

  const onSave = async () => {
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      Toast.show({ type: 'error', text1: 'Please enter a valid name' });
      return;
    }

    setSaving(true);
    let nextAvatar = user?.avatar_url ?? null;
    if (avatarUri) {
      try {
        const uid = user?.id;
        if (!uid) throw new Error('Not signed in');
        nextAvatar = await uploadAvatarToSupabase(uid, avatarUri, avatarMime);
      } catch (e) {
        setSaving(false);
        Toast.show({
          type: 'error',
          text1: 'Avatar upload failed',
          text2: e instanceof Error ? e.message : 'Try again',
        });
        return;
      }
    }
    const result = await updateProfile({
      name: trimmedName,
      education_level: education.trim() || null,
      city: city.trim() || null,
      state: stateVal.trim() || null,
      avatar_url: nextAvatar,
    });
    setSaving(false);

    if (!result.success) {
      Toast.show({ type: 'error', text1: result.error });
      return;
    }

    Toast.show({ type: 'success', text1: 'Profile updated' });
    navigation.goBack();
  };

  const styles = useMemo(
    () =>
      StyleSheet.create({
        root: { flex: 1, backgroundColor: colors.background },
        content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
        card: {
          backgroundColor: colors.card,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: 14,
          padding: spacing.md,
        },
        avatarWrap: { alignItems: 'center', marginBottom: spacing.md },
        avatarCircle: {
          width: 96,
          height: 96,
          borderRadius: 48,
          borderWidth: 2,
          borderColor: colors.border,
          backgroundColor: `${colors.primary}1A`,
          alignItems: 'center',
          justifyContent: 'center',
          overflow: 'hidden',
        },
        avatarImg: { width: 96, height: 96 },
        avatarText: { color: colors.primary, fontSize: 28, fontWeight: '800' },
        cameraBadge: {
          position: 'absolute',
          right: 3,
          bottom: 3,
          width: 28,
          height: 28,
          borderRadius: 14,
          backgroundColor: colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
        },
        avatarHint: { color: colors.primary, fontWeight: '700', marginTop: spacing.xs },
        sectionTitle: {
          color: colors.text,
          fontSize: typography.size.md,
          fontWeight: '700',
          marginBottom: spacing.sm,
        },
        label: {
          color: colors.textMuted,
          fontSize: typography.size.sm,
          fontWeight: '600',
          marginBottom: spacing.xs,
        },
        input: {
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.background,
          borderRadius: 12,
          color: colors.text,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.sm,
          fontSize: typography.size.md,
        },
        fieldGap: { marginBottom: spacing.md },
        chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
        chip: {
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.background,
          borderRadius: 999,
          paddingVertical: 8,
          paddingHorizontal: 12,
        },
        chipOn: {
          borderColor: colors.primary,
          backgroundColor: `${colors.primary}22`,
        },
        chipLabel: {
          color: colors.text,
          fontWeight: '600',
          fontSize: typography.size.sm,
        },
        suggestBox: {
          marginTop: spacing.xs,
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: 12,
          overflow: 'hidden',
          backgroundColor: colors.card,
        },
        suggestRow: {
          paddingVertical: 10,
          paddingHorizontal: 12,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: colors.border,
        },
        suggestText: { color: colors.text, fontSize: typography.size.sm },
        stateGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
        stateChip: {
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.background,
          borderRadius: 999,
          paddingVertical: 6,
          paddingHorizontal: 10,
        },
        stateChipOn: {
          borderColor: colors.primary,
          backgroundColor: `${colors.primary}22`,
        },
        stateLabel: { color: colors.text, fontSize: 12, fontWeight: '600' },
        actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
        actionBtn: {
          flex: 1,
          minHeight: 46,
          borderRadius: 12,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: 1,
        },
        cancelBtn: {
          borderColor: colors.border,
          backgroundColor: colors.card,
        },
        saveBtn: {
          borderColor: colors.primary,
          backgroundColor: colors.primary,
        },
        cancelText: { color: colors.text, fontWeight: '700', fontSize: typography.size.sm },
        saveText: { color: '#FFFFFF', fontWeight: '800', fontSize: typography.size.sm },
      }),
    [colors, spacing, typography],
  );

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Basic info</Text>

          <Pressable style={styles.avatarWrap} onPress={() => void onPickAvatar()}>
            <View style={styles.avatarCircle}>
              {avatarPreview && !avatarLoadFailed ? (
                <Image
                  source={{ uri: avatarPreview }}
                  style={styles.avatarImg}
                  onError={() => setAvatarLoadFailed(true)}
                />
              ) : (
                <Text style={styles.avatarText}>{initials(name || user?.name || '')}</Text>
              )}
              <View style={styles.cameraBadge}>
                <Camera size={14} color="#FFFFFF" />
              </View>
            </View>
            <Text style={styles.avatarHint}>Tap to change photo</Text>
          </Pressable>

          <Text style={styles.label}>Full name</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder="Enter your name"
            placeholderTextColor={colors.textMuted}
            style={[styles.input, styles.fieldGap]}
            autoCapitalize="words"
          />

          <Text style={styles.label}>Education level</Text>
          <View style={[styles.chips, styles.fieldGap]}>
            {EDUCATION_LEVELS.map((level) => {
              const active = education === level;
              return (
                <Pressable
                  key={level}
                  onPress={() => setEducation(level)}
                  style={[styles.chip, active && styles.chipOn]}
                >
                  <Text style={styles.chipLabel}>{level}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>City</Text>
          <TextInput
            value={city}
            onChangeText={setCity}
            placeholder="Enter city"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
            onFocus={() => setCityFocused(true)}
            onBlur={() => setTimeout(() => setCityFocused(false), 120)}
          />
          {cityFocused && citySuggestions.length > 0 ? (
            <View style={[styles.suggestBox, styles.fieldGap]}>
              {citySuggestions.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => {
                    setCity(c);
                    setCityFocused(false);
                  }}
                  style={styles.suggestRow}
                >
                  <Text style={styles.suggestText}>{c}</Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <View style={styles.fieldGap} />
          )}

          <Text style={styles.label}>State (optional)</Text>
          <View style={[styles.stateGrid, styles.fieldGap]}>
            {INDIAN_STATES_AND_UTS.slice(0, 12).map((state) => {
              const active = stateVal === state;
              return (
                <Pressable
                  key={state}
                  onPress={() => setStateVal(state)}
                  style={[styles.stateChip, active && styles.stateChipOn]}
                >
                  <Text style={styles.stateLabel}>{state}</Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.label}>Or type state manually</Text>
          <TextInput
            value={stateVal}
            onChangeText={setStateVal}
            placeholder="Enter state"
            placeholderTextColor={colors.textMuted}
            style={styles.input}
          />
        </View>

        <View style={styles.actions}>
          <Pressable style={[styles.actionBtn, styles.cancelBtn]} onPress={() => navigation.goBack()} disabled={saving}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
          <Pressable style={[styles.actionBtn, styles.saveBtn]} onPress={() => void onSave()} disabled={saving}>
            <Text style={styles.saveText}>{saving ? 'Saving...' : 'Save'}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}
