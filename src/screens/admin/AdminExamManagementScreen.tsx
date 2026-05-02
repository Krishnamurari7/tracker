import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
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

import { ADMIN_EXAM_CATEGORIES, type AdminExamCategory } from '@/lib/adminConstants';
import {
  adminDeleteExam,
  adminListExams,
  adminUpsertExam,
} from '@/services/adminService';
import { AdminAccessDeniedFallback, useAdminAccessGuard } from '@/screens/admin/useAdminAccessGuard';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { Exam, TablesInsert } from '@/types/database.types';

const DATE_STATUSES = ['confirmed', 'tentative', 'postponed'] as const;
const MODES = ['online', 'offline', 'hybrid'] as const;

function emptyForm(): TablesInsert<'exams'> {
  return {
    name: '',
    name_hindi: '',
    category: 'Other',
    conducting_body: '',
    exam_date: null,
    date_status: 'tentative',
    mode: null,
    total_marks: null,
    duration_minutes: null,
    negative_marking: false,
    negative_mark_value: null,
    official_website: '',
    registration_start: null,
    registration_end: null,
    admit_card_date: null,
    result_date: null,
    is_active: true,
  };
}

function examToForm(e: Exam): TablesInsert<'exams'> & { id: string } {
  return {
    id: e.id,
    name: e.name,
    name_hindi: e.name_hindi ?? '',
    category: e.category,
    conducting_body: e.conducting_body ?? '',
    exam_date: e.exam_date,
    date_status: (e.date_status as TablesInsert<'exams'>['date_status']) ?? 'tentative',
    mode: e.mode,
    total_marks: e.total_marks,
    duration_minutes: e.duration_minutes,
    negative_marking: e.negative_marking ?? false,
    negative_mark_value: e.negative_mark_value,
    official_website: e.official_website ?? '',
    registration_start: e.registration_start,
    registration_end: e.registration_end,
    admit_card_date: e.admit_card_date,
    result_date: e.result_date,
    is_active: e.is_active ?? true,
  };
}

function parseIsoOrNull(s: string): string | null {
  const t = s.trim();
  if (!t) return null;
  const d = new Date(t);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

export function AdminExamManagementScreen() {
  const isStaff = useAdminAccessGuard();
  const { colors, spacing, typography } = useAppTheme();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [exams, setExams] = useState<Exam[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [catPicker, setCatPicker] = useState(false);
  const [form, setForm] = useState<TablesInsert<'exams'> & { id?: string }>(emptyForm());

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await adminListExams(search, categoryFilter);
      setExams(rows);
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Load failed' });
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const openCreate = () => {
    setForm(emptyForm());
    setModalOpen(true);
  };

  const openEdit = (e: Exam) => {
    setForm(examToForm(e));
    setModalOpen(true);
  };

  const save = async () => {
    if (!form.name.trim()) {
      Toast.show({ type: 'error', text1: 'Name (English) required' });
      return;
    }
    try {
      const examDateRaw = form.exam_date;
      const examDateParsed =
        examDateRaw == null || (typeof examDateRaw === 'string' && !examDateRaw.trim())
          ? null
          : typeof examDateRaw === 'string'
            ? parseIsoOrNull(examDateRaw)
            : examDateRaw;

      const payload: TablesInsert<'exams'> & { id?: string } = {
        ...form,
        name_hindi: form.name_hindi || null,
        conducting_body: form.conducting_body || null,
        official_website: form.official_website || null,
        exam_date: examDateParsed,
        registration_start:
          typeof form.registration_start === 'string'
            ? parseIsoOrNull(form.registration_start)
            : form.registration_start,
        registration_end:
          typeof form.registration_end === 'string'
            ? parseIsoOrNull(form.registration_end)
            : form.registration_end,
        admit_card_date:
          typeof form.admit_card_date === 'string'
            ? parseIsoOrNull(form.admit_card_date)
            : form.admit_card_date,
        result_date:
          typeof form.result_date === 'string' ? parseIsoOrNull(form.result_date) : form.result_date,
        total_marks: form.total_marks != null ? Number(form.total_marks) : null,
        duration_minutes: form.duration_minutes != null ? Number(form.duration_minutes) : null,
        negative_mark_value:
          form.negative_mark_value != null && form.negative_mark_value !== ('' as unknown as number)
            ? Number(form.negative_mark_value)
            : null,
      };
      await adminUpsertExam(payload);
      Toast.show({ type: 'success', text1: 'Saved' });
      setModalOpen(false);
      void load();
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Save failed' });
    }
  };

  const remove = (e: Exam) => {
    Alert.alert('Delete exam?', e.name, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await adminDeleteExam(e.id);
              Toast.show({ type: 'success', text1: 'Deleted' });
              void load();
            } catch (err) {
              Toast.show({ type: 'error', text1: err instanceof Error ? err.message : 'Delete failed' });
            }
          })();
        },
      },
    ]);
  };

  const inp = (label: string, key: keyof TablesInsert<'exams'>, multiline = false) => (
    <View style={{ marginBottom: spacing.sm }}>
      <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 4 }}>{label}</Text>
      <TextInput
        value={String(form[key] ?? '')}
        onChangeText={(t) => setForm((f) => ({ ...f, [key]: t }))}
        placeholder={label}
        placeholderTextColor={colors.textMuted}
        multiline={multiline}
        style={{
          borderWidth: 1,
          borderColor: colors.border,
          borderRadius: 8,
          padding: 10,
          color: colors.text,
          backgroundColor: colors.background,
          minHeight: multiline ? 72 : 40,
        }}
      />
    </View>
  );

  if (!isStaff) {
    return <AdminAccessDeniedFallback />;
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <View style={{ padding: spacing.md, gap: spacing.sm }}>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search name…"
          placeholderTextColor={colors.textMuted}
          style={{
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 8,
            padding: 10,
            color: colors.text,
          }}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Pressable
            onPress={() => setCategoryFilter(null)}
            style={[styles.chip, { borderColor: colors.border, backgroundColor: categoryFilter ? colors.card : colors.primary }]}
          >
            <Text style={{ color: categoryFilter ? colors.text : '#fff', fontSize: 12 }}>All</Text>
          </Pressable>
          {ADMIN_EXAM_CATEGORIES.map((c) => (
            <Pressable
              key={c}
              onPress={() => setCategoryFilter(c === categoryFilter ? null : c)}
              style={[
                styles.chip,
                {
                  borderColor: colors.border,
                  backgroundColor: categoryFilter === c ? colors.primary : colors.card,
                },
              ]}
            >
              <Text style={{ color: categoryFilter === c ? '#fff' : colors.text, fontSize: 12 }}>{c}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <Pressable
          onPress={openCreate}
          style={{ backgroundColor: colors.primary, padding: 12, borderRadius: 8, alignItems: 'center' }}
        >
          <Text style={{ color: '#fff', fontWeight: '700' }}>Add exam</Text>
        </Pressable>
      </View>

      {loading ? (
        <Text style={{ padding: spacing.md, color: colors.textMuted }}>Loading…</Text>
      ) : (
        <FlatList
          data={exams}
          keyExtractor={(i) => i.id}
          contentContainerStyle={{ paddingHorizontal: spacing.md, paddingBottom: spacing.xxl }}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => openEdit(item)}
              style={[styles.row, { borderColor: colors.border, backgroundColor: colors.card }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '600' }}>{item.name}</Text>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                  {item.category} · {item.date_status ?? '—'}
                </Text>
              </View>
              <Pressable onPress={() => remove(item)} hitSlop={8}>
                <Text style={{ color: colors.danger, fontWeight: '700' }}>Delete</Text>
              </Pressable>
            </Pressable>
          )}
        />
      )}

      <Modal visible={modalOpen} animationType="slide" onRequestClose={() => setModalOpen(false)}>
        <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: 48 }}>
          <ScrollView contentContainerStyle={{ padding: spacing.md, paddingBottom: 120 }}>
            <Text style={{ color: colors.text, fontSize: typography.size.lg, fontWeight: '800', marginBottom: spacing.md }}>
              {form.id ? 'Edit exam' : 'New exam'}
            </Text>
            {inp('Name (English)', 'name')}
            {inp('Name (Hindi)', 'name_hindi')}
            <Pressable
              onPress={() => setCatPicker(true)}
              style={[styles.fieldBtn, { borderColor: colors.border }]}
            >
              <Text style={{ color: colors.textMuted, fontSize: 12 }}>Category</Text>
              <Text style={{ color: colors.text, fontWeight: '600' }}>{form.category}</Text>
            </Pressable>
            {inp('Conducting body', 'conducting_body')}
            {inp('Exam date (ISO, e.g. 2026-05-01T00:00:00.000Z)', 'exam_date' as keyof TablesInsert<'exams'>)}
            <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 6 }}>Date status</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.sm }}>
              {DATE_STATUSES.map((s) => (
                <Pressable
                  key={s}
                  onPress={() => setForm((f) => ({ ...f, date_status: s }))}
                  style={[
                    styles.chip,
                    {
                      borderColor: colors.border,
                      backgroundColor: form.date_status === s ? colors.primary : colors.card,
                    },
                  ]}
                >
                  <Text style={{ color: form.date_status === s ? '#fff' : colors.text, fontSize: 12, textTransform: 'capitalize' }}>
                    {s}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 6 }}>Mode</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing.sm }}>
              <Pressable
                onPress={() => setForm((f) => ({ ...f, mode: null }))}
                style={[styles.chip, { borderColor: colors.border, backgroundColor: form.mode == null ? colors.primary : colors.card }]}
              >
                <Text style={{ color: form.mode == null ? '#fff' : colors.text, fontSize: 12 }}>—</Text>
              </Pressable>
              {MODES.map((m) => (
                <Pressable
                  key={m}
                  onPress={() => setForm((f) => ({ ...f, mode: m }))}
                  style={[
                    styles.chip,
                    {
                      borderColor: colors.border,
                      backgroundColor: form.mode === m ? colors.primary : colors.card,
                    },
                  ]}
                >
                  <Text style={{ color: form.mode === m ? '#fff' : colors.text, fontSize: 12 }}>{m}</Text>
                </Pressable>
              ))}
            </View>
            {inp('Total marks', 'total_marks' as keyof TablesInsert<'exams'>)}
            {inp('Duration (minutes)', 'duration_minutes' as keyof TablesInsert<'exams'>)}
            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing.sm, gap: 12 }}>
              <Text style={{ color: colors.text, flex: 1 }}>Negative marking</Text>
              <Switch
                value={Boolean(form.negative_marking)}
                onValueChange={(v) => setForm((f) => ({ ...f, negative_marking: v }))}
              />
            </View>
            {inp('Negative mark value (e.g. 0.25)', 'negative_mark_value' as keyof TablesInsert<'exams'>)}
            {inp('Official website URL', 'official_website')}
            {inp('Registration start (ISO)', 'registration_start' as keyof TablesInsert<'exams'>)}
            {inp('Registration end (ISO)', 'registration_end' as keyof TablesInsert<'exams'>)}
            {inp('Admit card date (ISO)', 'admit_card_date' as keyof TablesInsert<'exams'>)}
            {inp('Result date (ISO)', 'result_date' as keyof TablesInsert<'exams'>)}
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
              data={[...ADMIN_EXAM_CATEGORIES]}
              keyExtractor={(c) => c}
              renderItem={({ item: c }) => (
                <Pressable
                  onPress={() => {
                    setForm((f) => ({ ...f, category: c as AdminExamCategory }));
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

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 8,
  },
  fieldBtn: {
    borderWidth: 1,
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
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
