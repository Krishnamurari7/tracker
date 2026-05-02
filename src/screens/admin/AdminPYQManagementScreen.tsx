import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Toast from 'react-native-toast-message';

import {
  adminDeletePyqPaper,
  adminListExams,
  adminListPyqPapers,
  adminUpsertPyqPaper,
} from '@/services/adminService';
import { AdminAccessDeniedFallback, useAdminAccessGuard } from '@/screens/admin/useAdminAccessGuard';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { Exam, PYQPaper, TablesInsert } from '@/types/database.types';

type PaperForm = TablesInsert<'pyq_papers'> & { id?: string };

function emptyForm(examId: string | null): PaperForm {
  return {
    exam_id: examId,
    year: new Date().getFullYear(),
    shift: '',
    subject: '',
    pdf_url: '',
  };
}

function paperToForm(p: PYQPaper): PaperForm {
  return {
    id: p.id,
    exam_id: p.exam_id,
    year: p.year,
    shift: p.shift ?? '',
    subject: p.subject ?? '',
    pdf_url: p.pdf_url,
    uploaded_at: p.uploaded_at,
  };
}

export function AdminPYQManagementScreen() {
  const isStaff = useAdminAccessGuard();
  const { colors, spacing, typography } = useAppTheme();
  const [examSearch, setExamSearch] = useState('');
  const [exams, setExams] = useState<Exam[]>([]);
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null);
  const [papers, setPapers] = useState<PYQPaper[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<PaperForm>(emptyForm(null));

  const loadExams = useCallback(async () => {
    try {
      const rows = await adminListExams(examSearch, null);
      setExams(rows);
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Failed to load exams' });
    }
  }, [examSearch]);

  const loadPapers = useCallback(async (examId: string) => {
    setLoading(true);
    try {
      const rows = await adminListPyqPapers(examId);
      setPapers(rows);
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Failed to load papers' });
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadExams();
    }, [loadExams]),
  );

  const pickExam = (exam: Exam) => {
    setSelectedExam(exam);
    void loadPapers(exam.id);
  };

  const openCreate = () => {
    if (!selectedExam) {
      Toast.show({ type: 'info', text1: 'Select an exam first' });
      return;
    }
    setForm(emptyForm(selectedExam.id));
    setModalOpen(true);
  };

  const openEdit = (paper: PYQPaper) => {
    setForm(paperToForm(paper));
    setModalOpen(true);
  };

  const save = async () => {
    if (!selectedExam) return;
    if (!form.pdf_url.trim()) {
      Toast.show({ type: 'error', text1: 'PDF URL required' });
      return;
    }
    if (!/^https?:\/\//i.test(form.pdf_url.trim())) {
      Toast.show({ type: 'error', text1: 'Please enter a valid http/https URL' });
      return;
    }
    const year = Number(form.year);
    if (!Number.isFinite(year) || year < 1990 || year > 2100) {
      Toast.show({ type: 'error', text1: 'Enter a valid year (1990-2100)' });
      return;
    }
    try {
      await adminUpsertPyqPaper({
        ...form,
        exam_id: selectedExam.id,
        year,
        shift: form.shift?.trim() ? form.shift.trim() : null,
        subject: form.subject?.trim() ? form.subject.trim() : null,
        pdf_url: form.pdf_url.trim(),
      });
      Toast.show({ type: 'success', text1: 'Paper saved' });
      setModalOpen(false);
      void loadPapers(selectedExam.id);
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Save failed' });
    }
  };

  const remove = (paper: PYQPaper) => {
    if (!selectedExam) return;
    Alert.alert('Delete paper?', `${paper.year} · ${paper.subject ?? 'All subjects'}`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await adminDeletePyqPaper(paper.id);
              Toast.show({ type: 'success', text1: 'Deleted' });
              void loadPapers(selectedExam.id);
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
        <Text style={{ color: colors.text, fontWeight: '700' }}>Select exam</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            value={examSearch}
            onChangeText={setExamSearch}
            placeholder="Search exams..."
            placeholderTextColor={colors.textMuted}
            style={{
              flex: 1,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 8,
              padding: 10,
              color: colors.text,
            }}
          />
          <Pressable
            onPress={() => void loadExams()}
            style={{ backgroundColor: colors.primary, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 8 }}
          >
            <Text style={{ color: '#fff', fontWeight: '700' }}>Go</Text>
          </Pressable>
        </View>
        <FlatList
          horizontal
          data={exams}
          keyExtractor={(e) => e.id}
          style={{ maxHeight: 44 }}
          contentContainerStyle={{ gap: 8 }}
          showsHorizontalScrollIndicator={false}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => pickExam(item)}
              style={[
                styles.examChip,
                {
                  borderColor: colors.border,
                  backgroundColor: selectedExam?.id === item.id ? colors.primary : colors.card,
                },
              ]}
            >
              <Text style={{ color: selectedExam?.id === item.id ? '#fff' : colors.text }} numberOfLines={1}>
                {item.name}
              </Text>
            </Pressable>
          )}
        />
        <Pressable
          onPress={openCreate}
          style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, padding: 12, borderRadius: 8 }}
        >
          <Text style={{ color: colors.primary, fontWeight: '700', textAlign: 'center' }}>+ Add paper</Text>
        </Pressable>
      </View>

      {loading ? (
        <Text style={{ padding: spacing.md, color: colors.textMuted }}>Loading papers...</Text>
      ) : (
        <FlatList
          data={papers}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xxl }}
          ListEmptyComponent={
            <Text style={{ color: colors.textMuted }}>
              {selectedExam ? 'No papers for this exam.' : 'Pick an exam to manage papers.'}
            </Text>
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => openEdit(item)}
              style={[styles.row, { borderColor: colors.border, backgroundColor: colors.card }]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: colors.text, fontWeight: '700' }}>
                  {item.year} {item.shift ? `· ${item.shift}` : ''}
                </Text>
                <Text style={{ color: colors.textMuted, fontSize: 12 }}>
                  {item.subject ?? 'All subjects'}
                </Text>
                <Text style={{ color: colors.textMuted, fontSize: 11 }} numberOfLines={1}>
                  {item.pdf_url}
                </Text>
              </View>
              <Pressable onPress={() => remove(item)}>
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
              {form.id ? 'Edit paper' : 'New paper'}
            </Text>
            <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 4 }}>Year</Text>
            <TextInput
              value={String(form.year ?? '')}
              onChangeText={(t) => setForm((f) => ({ ...f, year: Number(t) || '' as unknown as number }))}
              keyboardType="number-pad"
              placeholder="2025"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.card }]}
            />
            <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 4 }}>Shift (optional)</Text>
            <TextInput
              value={form.shift ?? ''}
              onChangeText={(t) => setForm((f) => ({ ...f, shift: t }))}
              placeholder="Shift 1"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.card }]}
            />
            <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 4 }}>Subject (optional)</Text>
            <TextInput
              value={form.subject ?? ''}
              onChangeText={(t) => setForm((f) => ({ ...f, subject: t }))}
              placeholder="Physics"
              placeholderTextColor={colors.textMuted}
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.card }]}
            />
            <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 4 }}>PDF URL</Text>
            <TextInput
              value={form.pdf_url}
              onChangeText={(t) => setForm((f) => ({ ...f, pdf_url: t }))}
              placeholder="https://..."
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              keyboardType="url"
              style={[styles.input, { borderColor: colors.border, color: colors.text, backgroundColor: colors.card }]}
            />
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
    </View>
  );
}

const styles = StyleSheet.create({
  examChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    maxWidth: 220,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    gap: 8,
  },
  input: {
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
});
