import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Toast from 'react-native-toast-message';

import {
  adminDeleteChapter,
  adminDeleteSubject,
  adminListChaptersForSubject,
  adminListExams,
  adminListSubjectsForExam,
  adminUpsertChapter,
  adminUpsertSubject,
} from '@/services/adminService';
import { AdminAccessDeniedFallback, useAdminAccessGuard } from '@/screens/admin/useAdminAccessGuard';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { Chapter, Exam, Subject } from '@/types/database.types';

type SubjectBlock = { subject: Subject; chapters: Chapter[] };

const DIFFICULTIES = ['easy', 'medium', 'hard'] as const;

export function AdminSyllabusManagementScreen() {
  const isStaff = useAdminAccessGuard();
  const { colors, spacing } = useAppTheme();
  const textField = {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    padding: 10,
    color: colors.text,
    backgroundColor: colors.background,
    marginBottom: 12,
  } as const;
  const [exams, setExams] = useState<Exam[]>([]);
  const [examSearch, setExamSearch] = useState('');
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null);
  const [blocks, setBlocks] = useState<SubjectBlock[]>([]);
  const [loading, setLoading] = useState(false);

  const [subModal, setSubModal] = useState(false);
  const [subName, setSubName] = useState('');
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);

  const [chModal, setChModal] = useState(false);
  const [chSubject, setChSubject] = useState<Subject | null>(null);
  const [editingChapter, setEditingChapter] = useState<Chapter | null>(null);
  const [chName, setChName] = useState('');
  const [chWeight, setChWeight] = useState('0');
  const [chDiff, setChDiff] = useState<(typeof DIFFICULTIES)[number]>('medium');
  const [chHours, setChHours] = useState('2');
  const [chTopics, setChTopics] = useState('');

  const loadExams = useCallback(async () => {
    try {
      const rows = await adminListExams(examSearch, null);
      setExams(rows);
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Failed exams' });
    }
  }, [examSearch]);

  useFocusEffect(
    useCallback(() => {
      void loadExams();
    }, [loadExams]),
  );

  const loadSyllabus = useCallback(async (exam: Exam) => {
    setLoading(true);
    try {
      const subjects = await adminListSubjectsForExam(exam.id);
      const next = await Promise.all(
        subjects.map(async (s) => ({
          subject: s,
          chapters: await adminListChaptersForSubject(s.id),
        })),
      );
      setBlocks(next);
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Failed syllabus' });
    } finally {
      setLoading(false);
    }
  }, []);

  const pickExam = (e: Exam) => {
    setSelectedExam(e);
    void loadSyllabus(e);
  };

  const openNewSubject = () => {
    setEditingSubject(null);
    setSubName('');
    setSubModal(true);
  };

  const openEditSubject = (s: Subject) => {
    setEditingSubject(s);
    setSubName(s.name);
    setSubModal(true);
  };

  const saveSubject = async () => {
    if (!selectedExam || !subName.trim()) return;
    try {
      await adminUpsertSubject({
        id: editingSubject?.id,
        exam_id: selectedExam.id,
        name: subName.trim(),
        sort_order: editingSubject?.sort_order ?? blocks.length,
      });
      Toast.show({ type: 'success', text1: 'Subject saved' });
      setSubModal(false);
      void loadSyllabus(selectedExam);
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Save failed' });
    }
  };

  const delSubject = (s: Subject) => {
    if (!selectedExam) return;
    Alert.alert('Delete subject?', s.name, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await adminDeleteSubject(s.id);
              Toast.show({ type: 'success', text1: 'Deleted' });
              void loadSyllabus(selectedExam);
            } catch (e) {
              Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Delete failed' });
            }
          })();
        },
      },
    ]);
  };

  const openNewChapter = (s: Subject) => {
    setChSubject(s);
    setEditingChapter(null);
    setChName('');
    setChWeight('0');
    setChDiff('medium');
    setChHours('2');
    setChTopics('');
    setChModal(true);
  };

  const openEditChapter = (s: Subject, c: Chapter) => {
    setChSubject(s);
    setEditingChapter(c);
    setChName(c.name);
    setChWeight(String(c.weightage ?? 0));
    setChDiff((c.difficulty as (typeof DIFFICULTIES)[number]) ?? 'medium');
    setChHours(String(c.recommended_hours ?? 2));
    setChTopics((c.topics ?? []).join(', '));
    setChModal(true);
  };

  const saveChapter = async () => {
    if (!chSubject || !chName.trim()) return;
    const topics = chTopics
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    try {
      await adminUpsertChapter({
        id: editingChapter?.id,
        subject_id: chSubject.id,
        name: chName.trim(),
        weightage: Number(chWeight) || 0,
        difficulty: chDiff,
        recommended_hours: Number(chHours) || 0,
        topics,
        sort_order: editingChapter?.sort_order ?? 0,
      });
      Toast.show({ type: 'success', text1: 'Chapter saved' });
      setChModal(false);
      if (selectedExam) void loadSyllabus(selectedExam);
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Save failed' });
    }
  };

  const delChapter = (s: Subject, c: Chapter) => {
    if (!selectedExam) return;
    Alert.alert('Delete chapter?', c.name, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            try {
              await adminDeleteChapter(c.id, s.id);
              Toast.show({ type: 'success', text1: 'Deleted' });
              void loadSyllabus(selectedExam);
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
            placeholder="Search exams…"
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
              <Text
                style={{ color: selectedExam?.id === item.id ? '#fff' : colors.text, fontSize: 12 }}
                numberOfLines={1}
              >
                {item.name}
              </Text>
            </Pressable>
          )}
        />
        {selectedExam ? (
          <Pressable
            onPress={openNewSubject}
            style={{ backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, padding: 12, borderRadius: 8 }}
          >
            <Text style={{ color: colors.primary, fontWeight: '700', textAlign: 'center' }}>+ Add subject</Text>
          </Pressable>
        ) : null}
      </View>

      {loading ? (
        <Text style={{ padding: spacing.md, color: colors.textMuted }}>Loading syllabus…</Text>
      ) : (
        <ScrollView contentContainerStyle={{ padding: spacing.md, paddingBottom: 120 }}>
          {blocks.map(({ subject, chapters }) => (
            <View key={subject.id} style={[styles.block, { borderColor: colors.border, backgroundColor: colors.card }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Pressable onPress={() => openEditSubject(subject)} style={{ flex: 1 }}>
                  <Text style={{ color: colors.text, fontWeight: '800' }}>{subject.name}</Text>
                  <Text style={{ color: colors.textMuted, fontSize: 12 }}>{chapters.length} chapters</Text>
                </Pressable>
                <Pressable onPress={() => delSubject(subject)}>
                  <Text style={{ color: colors.danger }}>Del</Text>
                </Pressable>
              </View>
              <Pressable onPress={() => openNewChapter(subject)} style={{ marginTop: 8 }}>
                <Text style={{ color: colors.primary, fontWeight: '600' }}>+ Chapter</Text>
              </Pressable>
              {chapters.map((c) => (
                <Pressable
                  key={c.id}
                  onPress={() => openEditChapter(subject, c)}
                  style={[styles.chRow, { borderTopColor: colors.border }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: colors.text }}>{c.name}</Text>
                    <Text style={{ color: colors.textMuted, fontSize: 11 }}>
                      w:{c.weightage ?? 0} · {c.difficulty} · {c.recommended_hours ?? 0}h
                    </Text>
                  </View>
                  <Pressable onPress={() => delChapter(subject, c)} hitSlop={6}>
                    <Text style={{ color: colors.danger, fontSize: 12 }}>×</Text>
                  </Pressable>
                </Pressable>
              ))}
            </View>
          ))}
        </ScrollView>
      )}

      <Modal visible={subModal} transparent animationType="fade">
        <View style={styles.overlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.card }]}>
            <Text style={{ color: colors.text, fontWeight: '700', marginBottom: 8 }}>Subject name</Text>
            <TextInput
              value={subName}
              onChangeText={setSubName}
              placeholder="Name"
              placeholderTextColor={colors.textMuted}
              style={{
                borderWidth: 1,
                borderColor: colors.border,
                borderRadius: 8,
                padding: 10,
                color: colors.text,
                marginBottom: 12,
              }}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Pressable onPress={() => setSubModal(false)} style={[styles.btn, { flex: 1, borderColor: colors.border }]}>
                <Text style={{ color: colors.text }}>Cancel</Text>
              </Pressable>
              <Pressable
                onPress={() => void saveSubject()}
                style={[styles.btn, { flex: 1, backgroundColor: colors.primary }]}
              >
                <Text style={{ color: '#fff', fontWeight: '700' }}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={chModal} animationType="slide">
        <View style={{ flex: 1, backgroundColor: colors.background, padding: spacing.md, paddingTop: 48 }}>
          <Text style={{ color: colors.text, fontWeight: '800', fontSize: 18, marginBottom: 12 }}>Chapter</Text>
          <TextInput
            value={chName}
            onChangeText={setChName}
            placeholder="Name"
            placeholderTextColor={colors.textMuted}
            style={textField}
          />
          <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 4 }}>Weightage</Text>
          <TextInput value={chWeight} onChangeText={setChWeight} keyboardType="decimal-pad" style={textField} />
          <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 4 }}>Difficulty</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
            {DIFFICULTIES.map((d) => (
              <Pressable
                key={d}
                onPress={() => setChDiff(d)}
                style={{
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  borderRadius: 8,
                  backgroundColor: chDiff === d ? colors.primary : colors.card,
                  borderWidth: 1,
                  borderColor: colors.border,
                }}
              >
                <Text style={{ color: chDiff === d ? '#fff' : colors.text, textTransform: 'capitalize' }}>{d}</Text>
              </Pressable>
            ))}
          </View>
          <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 4 }}>Recommended hours</Text>
          <TextInput value={chHours} onChangeText={setChHours} keyboardType="decimal-pad" style={textField} />
          <Text style={{ color: colors.textMuted, fontSize: 12, marginBottom: 4 }}>Topics (comma-separated)</Text>
          <TextInput value={chTopics} onChangeText={setChTopics} multiline style={[textField, { minHeight: 80 }]} />
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 24 }}>
            <Pressable onPress={() => setChModal(false)} style={[styles.btn, { flex: 1, borderColor: colors.border }]}>
              <Text style={{ color: colors.text }}>Cancel</Text>
            </Pressable>
            <Pressable onPress={() => void saveChapter()} style={[styles.btn, { flex: 1, backgroundColor: colors.primary }]}>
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
    maxWidth: 200,
  },
  block: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 12,
  },
  chRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderTopWidth: 1,
    marginTop: 4,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 24,
  },
  modalBox: {
    borderRadius: 12,
    padding: 16,
  },
  btn: {
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    borderWidth: 1,
  },
});
