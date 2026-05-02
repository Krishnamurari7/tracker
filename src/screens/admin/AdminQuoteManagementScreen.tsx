import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState, type ReactNode } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import Toast from 'react-native-toast-message';

import { ADMIN_QUOTE_CATEGORIES } from '@/lib/adminConstants';
import { adminDeleteQuote, adminListQuotes, adminUpsertQuote } from '@/services/adminService';
import { AdminAccessDeniedFallback, useAdminAccessGuard } from '@/screens/admin/useAdminAccessGuard';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { Quote, TablesInsert } from '@/types/database.types';

export function AdminQuoteManagementScreen() {
  const isStaff = useAdminAccessGuard();
  const { colors, spacing, typography } = useAppTheme();
  const [search, setSearch] = useState('');
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [catPicker, setCatPicker] = useState(false);
  const [form, setForm] = useState<TablesInsert<'quotes'> & { id?: string }>({
    text_en: '',
    text_hi: '',
    author: '',
    category: 'motivation',
    is_active: true,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await adminListQuotes(search);
      setQuotes(rows);
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Load failed' });
    } finally {
      setLoading(false);
    }
  }, [search]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const openCreate = () => {
    setForm({ text_en: '', text_hi: '', author: '', category: 'motivation', is_active: true });
    setModalOpen(true);
  };

  const openEdit = (q: Quote) => {
    setForm({
      id: q.id,
      text_en: q.text_en,
      text_hi: q.text_hi ?? '',
      author: q.author ?? '',
      category: q.category ?? 'motivation',
      is_active: q.is_active ?? true,
    });
    setModalOpen(true);
  };

  const save = async () => {
    if (!form.text_en.trim()) {
      Toast.show({ type: 'error', text1: 'English text required' });
      return;
    }
    try {
      await adminUpsertQuote({
        ...form,
        text_hi: form.text_hi || null,
        author: form.author || null,
      });
      Toast.show({ type: 'success', text1: 'Saved' });
      setModalOpen(false);
      void load();
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Save failed' });
    }
  };

  const remove = (q: Quote) => {
    Alert.alert('Delete quote?', q.text_en.slice(0, 48), [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await adminDeleteQuote(q.id);
              Toast.show({ type: 'success', text1: 'Deleted' });
              void load();
            } catch (e) {
              Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Delete failed' });
            }
          })();
        },
      },
    ]);
  };

  if (!isStaff) {
    return <AdminAccessDeniedFallback />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ padding: spacing.md, gap: spacing.sm }}>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search…"
          placeholderTextColor={colors.textMuted}
          style={{
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 8,
            padding: 10,
            color: colors.text,
          }}
        />
        <Pressable
          onPress={openCreate}
          style={{ backgroundColor: colors.primary, padding: 12, borderRadius: 8, alignItems: 'center' }}
        >
          <Text style={{ color: '#fff', fontWeight: '700' }}>Add quote</Text>
        </Pressable>
      </View>

      {loading ? (
        <Text style={{ padding: spacing.md, color: colors.textMuted }}>Loading…</Text>
      ) : (
        <FlatList
          data={quotes}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ paddingHorizontal: spacing.md, paddingBottom: spacing.xxl }}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => openEdit(item)}
              style={[styles.row, { borderColor: colors.border, backgroundColor: colors.card }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text }} numberOfLines={2}>
                  {item.text_en}
                </Text>
                <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                  {item.author ?? '—'} · {item.category} · {item.is_active ? 'active' : 'off'}
                </Text>
              </View>
              <Pressable onPress={() => remove(item)}>
                <Text style={{ color: colors.danger }}>Del</Text>
              </Pressable>
            </Pressable>
          )}
        />
      )}

      <Modal visible={modalOpen} animationType="slide" onRequestClose={() => setModalOpen(false)}>
        <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: 48 }}>
          <ScrollView contentContainerStyle={{ padding: spacing.md, paddingBottom: 100 }}>
            <Text style={{ color: colors.text, fontSize: typography.size.lg, fontWeight: '800', marginBottom: spacing.md }}>
              {form.id ? 'Edit quote' : 'New quote'}
            </Text>
            <Field label="English" colors={colors}>
              <TextInput
                value={form.text_en}
                onChangeText={(t) => setForm((f) => ({ ...f, text_en: t }))}
                multiline
                placeholderTextColor={colors.textMuted}
                style={{
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 8,
                  padding: 10,
                  color: colors.text,
                  minHeight: 80,
                }}
              />
            </Field>
            <Field label="Hindi" colors={colors}>
              <TextInput
                value={form.text_hi ?? ''}
                onChangeText={(t) => setForm((f) => ({ ...f, text_hi: t }))}
                multiline
                placeholderTextColor={colors.textMuted}
                style={{
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 8,
                  padding: 10,
                  color: colors.text,
                  minHeight: 72,
                }}
              />
            </Field>
            <Field label="Author" colors={colors}>
              <TextInput
                value={form.author ?? ''}
                onChangeText={(t) => setForm((f) => ({ ...f, author: t }))}
                placeholderTextColor={colors.textMuted}
                style={{
                  borderWidth: 1,
                  borderColor: colors.border,
                  borderRadius: 8,
                  padding: 10,
                  color: colors.text,
                }}
              />
            </Field>
            <Pressable
              onPress={() => setCatPicker(true)}
              style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: 10, marginBottom: 12 }}
            >
              <Text style={{ color: colors.textMuted, fontSize: 12 }}>Category</Text>
              <Text style={{ color: colors.text, fontWeight: '600' }}>{form.category}</Text>
            </Pressable>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 24 }}>
              <Text style={{ color: colors.text, flex: 1 }}>Active (visible in app)</Text>
              <Switch
                value={Boolean(form.is_active)}
                onValueChange={(v) => setForm((f) => ({ ...f, is_active: v }))}
              />
            </View>
          </ScrollView>
          <View style={[styles.footer, { borderTopColor: colors.border, backgroundColor: colors.card }]}>
            <Pressable onPress={() => setModalOpen(false)} style={styles.footerBtn}>
              <Text style={{ color: colors.text }}>Cancel</Text>
            </Pressable>
            <Pressable onPress={() => void save()} style={[styles.footerBtn, { backgroundColor: colors.primary }]}>
              <Text style={{ color: '#fff', fontWeight: '700' }}>Save</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal visible={catPicker} transparent animationType="fade">
        <Pressable style={styles.overlay} onPress={() => setCatPicker(false)}>
          <View style={[styles.pickerCard, { backgroundColor: colors.card }]}>
            <FlatList
              data={[...ADMIN_QUOTE_CATEGORIES]}
              keyExtractor={(c) => c}
              renderItem={({ item: c }) => (
                <Pressable
                  onPress={() => {
                    setForm((f) => ({ ...f, category: c }));
                    setCatPicker(false);
                  }}
                  style={{ padding: 14 }}
                >
                  <Text style={{ color: colors.text }}>{c}</Text>
                </Pressable>
              )}
            />
          </View>
        </Pressable>
      </Modal>
    </View>
  );
}

function Field({
  label,
  children,
  colors,
}: {
  label: string;
  children: ReactNode;
  colors: { textMuted: string };
}) {
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 4 }}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 8,
    gap: 8,
  },
  footer: {
    flexDirection: 'row',
    borderTopWidth: 1,
    padding: 12,
    gap: 12,
  },
  footerBtn: {
    flex: 1,
    padding: 14,
    borderRadius: 8,
    alignItems: 'center',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'center',
    padding: 24,
  },
  pickerCard: {
    maxHeight: 360,
    borderRadius: 12,
    overflow: 'hidden',
  },
});
