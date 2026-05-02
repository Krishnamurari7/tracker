import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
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
import WebView from 'react-native-webview';

import type { ProfileStackParamList } from '@/navigation/types';
import { supabase } from '@/lib/supabase';
import { useExamStore } from '@/stores/examStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { PYQPaper, UserExamWithExam } from '@/types/database.types';

const FREE_PAPERS_PER_EXAM = 2;
const DEFAULT_SHIFT_FILTER = 'all';
const DEFAULT_SUBJECT_FILTER = 'all';
const DEFAULT_YEAR_FILTER = 'all';
const RESUME_KEY_PREFIX = 'examready:pyq:last-opened:';

function normalizeText(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

function readableBytes(bytes: number | null): string {
  if (bytes == null || Number.isNaN(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function fileNameForPaper(examName: string, paper: PYQPaper): string {
  const shift = paper.shift ? `-${paper.shift}` : '';
  const subject = paper.subject ? `-${paper.subject}` : '';
  const base = `${examName}-${paper.year}${shift}${subject}`.replace(/[^a-zA-Z0-9-_]+/g, '_');
  return `${base}.pdf`;
}

function withPdfPage(url: string, page: number): string {
  const base = url.split('#')[0] ?? url;
  return `${base}#page=${Math.max(1, page)}&zoom=page-width`;
}

function viewerUriForPlatform(url: string, page: number): string {
  const clean = url.split('#')[0] ?? url;
  if (Platform.OS === 'ios' || Platform.OS === 'android') {
    // Mobile WebView does not reliably render PDFs directly across all devices.
    // Use Google's embedded viewer for consistent rendering.
    return `https://docs.google.com/gview?embedded=1&url=${encodeURIComponent(clean)}`;
  }
  return withPdfPage(clean, page);
}

export function PYQScreen() {
  const { colors, spacing, typography } = useAppTheme();
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList>>();
  const isPremium = useSubscriptionStore((s) => s.isPremium);
  const userExams = useExamStore((s) => s.userExams);
  const fetchUserExams = useExamStore((s) => s.fetchUserExams);

  const [selectedExam, setSelectedExam] = useState<UserExamWithExam | null>(null);
  const [loading, setLoading] = useState(true);
  const [papers, setPapers] = useState<PYQPaper[]>([]);
  const [yearFilter, setYearFilter] = useState<string>(DEFAULT_YEAR_FILTER);
  const [subjectFilter, setSubjectFilter] = useState<string>(DEFAULT_SUBJECT_FILTER);
  const [shiftFilter, setShiftFilter] = useState<string>(DEFAULT_SHIFT_FILTER);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [viewerPage, setViewerPage] = useState(1);
  const [viewerPaper, setViewerPaper] = useState<PYQPaper | null>(null);
  const [busyPaperId, setBusyPaperId] = useState<string | null>(null);
  const [fileSizeMap, setFileSizeMap] = useState<Record<string, number | null>>({});
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [resumePaperId, setResumePaperId] = useState<string | null>(null);
  const [resumePage, setResumePage] = useState(1);

  useEffect(() => {
    if (userExams.length > 0) return;
    void fetchUserExams();
  }, [fetchUserExams, userExams.length]);

  useEffect(() => {
    if (selectedExam) return;
    const first = userExams.find((x) => x.exam_id && x.exam) ?? null;
    if (first) {
      setSelectedExam(first);
    }
  }, [selectedExam, userExams]);

  useEffect(() => {
    const examId = selectedExam?.exam_id;
    if (!examId) {
      setPapers([]);
      setLoadError(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    void (async () => {
      const { data, error } = await supabase
        .from('pyq_papers')
        .select('*')
        .eq('exam_id', examId)
        .order('year', { ascending: false })
        .order('uploaded_at', { ascending: false });
      if (error) {
        Toast.show({ type: 'error', text1: error.message });
        setPapers([]);
        setLoadError(error.message);
      } else {
        setPapers((data ?? []) as PYQPaper[]);
        setLoadError(null);
      }
      setLoading(false);
    })();
  }, [selectedExam?.exam_id]);

  const years = useMemo(() => {
    const ys = Array.from(new Set(papers.map((p) => String(p.year)))).sort((a, b) => Number(b) - Number(a));
    return [DEFAULT_YEAR_FILTER, ...ys];
  }, [papers]);

  const subjects = useMemo(() => {
    const vals = Array.from(new Set(papers.map((p) => p.subject?.trim()).filter(Boolean) as string[])).sort();
    return [DEFAULT_SUBJECT_FILTER, ...vals];
  }, [papers]);

  const shifts = useMemo(() => {
    const vals = Array.from(new Set(papers.map((p) => p.shift?.trim()).filter(Boolean) as string[])).sort();
    return [DEFAULT_SHIFT_FILTER, ...vals];
  }, [papers]);

  const filteredPapers = useMemo(() => {
    const q = normalizeText(searchQuery);
    return papers.filter((p) => {
      if (yearFilter !== DEFAULT_YEAR_FILTER && String(p.year) !== yearFilter) return false;
      if (
        subjectFilter !== DEFAULT_SUBJECT_FILTER &&
        normalizeText(p.subject) !== normalizeText(subjectFilter)
      ) {
        return false;
      }
      if (shiftFilter !== DEFAULT_SHIFT_FILTER && normalizeText(p.shift) !== normalizeText(shiftFilter)) {
        return false;
      }
      if (q) {
        const haystack = normalizeText(`${p.year} ${p.subject ?? ''} ${p.shift ?? ''}`);
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [papers, searchQuery, shiftFilter, subjectFilter, yearFilter]);

  useEffect(() => {
    const missing = filteredPapers.filter((p) => fileSizeMap[p.id] == null);
    if (!missing.length) return;
    void (async () => {
      const pairs = await Promise.all(
        missing.map(async (p) => {
          try {
            const res = await fetch(p.pdf_url, { method: 'HEAD' });
            const contentLength = res.headers.get('content-length');
            const size = contentLength ? Number(contentLength) : null;
            return [p.id, Number.isFinite(size) ? size : null] as const;
          } catch {
            return [p.id, null] as const;
          }
        }),
      );
      setFileSizeMap((prev) => {
        const next = { ...prev };
        for (const [id, size] of pairs) next[id] = size;
        return next;
      });
    })();
  }, [fileSizeMap, filteredPapers]);

  const examName = selectedExam?.exam?.name ?? 'Exam';
  const resumePaper = useMemo(() => {
    if (!resumePaperId) return null;
    return papers.find((p) => p.id === resumePaperId) ?? null;
  }, [papers, resumePaperId]);

  const saveResumeState = async (paperId: string, page: number): Promise<void> => {
    const examId = selectedExam?.exam_id;
    if (!examId) return;
    await AsyncStorage.setItem(
      `${RESUME_KEY_PREFIX}${examId}`,
      JSON.stringify({ paperId, page: Math.max(1, page) }),
    );
  };

  useEffect(() => {
    const examId = selectedExam?.exam_id;
    if (!examId) {
      setResumePaperId(null);
      setResumePage(1);
      return;
    }
    void (async () => {
      try {
        const raw = await AsyncStorage.getItem(`${RESUME_KEY_PREFIX}${examId}`);
        if (!raw) {
          setResumePaperId(null);
          setResumePage(1);
          return;
        }
        const parsed = JSON.parse(raw) as { paperId?: string; page?: number };
        setResumePaperId(parsed.paperId ?? null);
        setResumePage(typeof parsed.page === 'number' && parsed.page > 0 ? parsed.page : 1);
      } catch {
        setResumePaperId(null);
        setResumePage(1);
      }
    })();
  }, [selectedExam?.exam_id]);

  const downloadPaper = async (paper: PYQPaper, fromViewer: boolean): Promise<void> => {
    setBusyPaperId(paper.id);
    try {
      if (!paper.pdf_url?.startsWith('http')) {
        throw new Error('Invalid paper URL');
      }
      const cacheDir = FileSystem.cacheDirectory;
      if (!cacheDir) {
        throw new Error('Could not access device storage');
      }
      const fileUri = `${cacheDir}${fileNameForPaper(examName, paper)}`;
      const result = await FileSystem.downloadAsync(paper.pdf_url, fileUri);
      if (!(await Sharing.isAvailableAsync())) {
        throw new Error('Sharing is not available on this device');
      }
      await Sharing.shareAsync(result.uri, {
        mimeType: 'application/pdf',
        dialogTitle: fromViewer ? 'Share paper' : 'Save or share paper',
        UTI: 'com.adobe.pdf',
      });
    } catch (e) {
      Toast.show({ type: 'error', text1: e instanceof Error ? e.message : 'Could not download paper' });
    } finally {
      setBusyPaperId(null);
    }
  };

  const openViewer = async (paper: PYQPaper): Promise<void> => {
    if (!paper.pdf_url?.startsWith('http')) {
      Toast.show({ type: 'error', text1: 'Invalid paper URL' });
      return;
    }
    if (Platform.OS === 'web') {
      try {
        await Linking.openURL(paper.pdf_url);
      } catch {
        Toast.show({ type: 'info', text1: 'Open this paper in a new tab.' });
      }
      return;
    }
    setViewerPaper(paper);
    setViewerPage(1);
    setViewerOpen(true);
    setResumePaperId(paper.id);
    setResumePage(1);
    void saveResumeState(paper.id, 1);
  };

  const hasEnrolledExam = userExams.length > 0;
  const hasActiveFilters =
    yearFilter !== DEFAULT_YEAR_FILTER ||
    subjectFilter !== DEFAULT_SUBJECT_FILTER ||
    shiftFilter !== DEFAULT_SHIFT_FILTER ||
    searchQuery.trim().length > 0;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <Text style={[styles.screenTitle, { color: colors.text, marginHorizontal: spacing.md }]}>Previous Year Papers 📄</Text>

      {!hasEnrolledExam ? (
        <View style={[styles.emptyCard, { marginHorizontal: spacing.md, borderColor: colors.border, backgroundColor: colors.card }]}>
          <Text style={{ color: colors.text, fontWeight: '700', fontSize: typography.size.md }}>
            No exam selected
          </Text>
          <Text style={{ color: colors.textMuted, marginTop: 6 }}>
            Add an exam first to see PYQ papers.
          </Text>
          <Pressable
            onPress={() => navigation.navigate('MyExams')}
            style={[styles.emptyBtn, { borderColor: colors.primary }]}
          >
            <Text style={{ color: colors.primary, fontWeight: '700' }}>Go to My Exams</Text>
          </Pressable>
        </View>
      ) : null}

      {hasEnrolledExam && resumePaper ? (
        <View style={{ paddingHorizontal: spacing.md, marginBottom: 8 }}>
          <Pressable
            onPress={() => {
              setViewerPaper(resumePaper);
              setViewerPage(Math.max(1, resumePage));
              setViewerOpen(true);
            }}
            style={[styles.resumeCard, { borderColor: colors.border, backgroundColor: colors.card }]}
          >
            <Text style={{ color: colors.text, fontWeight: '700' }}>Resume last paper</Text>
            <Text style={{ color: colors.textMuted, marginTop: 2, fontSize: typography.size.sm }}>
              {resumePaper.year} · {resumePaper.subject ?? 'All subjects'} · Page {Math.max(1, resumePage)}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {hasEnrolledExam ? (
      <View style={{ paddingHorizontal: spacing.md, marginBottom: 8 }}>
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search by year, subject, shift"
          placeholderTextColor={colors.textMuted}
          style={[
            styles.searchInput,
            {
              borderColor: colors.border,
              backgroundColor: colors.card,
              color: colors.text,
              fontSize: typography.size.sm,
            },
          ]}
        />
      </View>
      ) : null}

      {hasEnrolledExam ? (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: spacing.md, gap: 8 }}>
        {userExams.map((ue) => (
          <Pressable
            key={ue.id}
            onPress={() => {
              setSelectedExam((prev) => (prev?.id === ue.id ? prev : ue));
              setYearFilter(DEFAULT_YEAR_FILTER);
              setSubjectFilter(DEFAULT_SUBJECT_FILTER);
              setShiftFilter(DEFAULT_SHIFT_FILTER);
              setSearchQuery('');
            }}
            style={[
              styles.examChip,
              {
                borderColor: colors.border,
                backgroundColor: selectedExam?.id === ue.id ? colors.primary : colors.card,
              },
            ]}
          >
            <Text style={{ color: selectedExam?.id === ue.id ? '#fff' : colors.text, fontWeight: '600' }}>
              {ue.exam?.name ?? 'Custom exam'}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      ) : null}

      {hasEnrolledExam ? (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: spacing.md, gap: 8, marginTop: 10 }}>
        {years.map((y) => (
          <Pressable
            key={`year-${y}`}
            onPress={() => setYearFilter((prev) => (prev === y ? DEFAULT_YEAR_FILTER : y))}
            style={[styles.filterChip, { borderColor: colors.border, backgroundColor: yearFilter === y ? colors.primary : colors.card }]}
          >
            <Text style={{ color: yearFilter === y ? '#fff' : colors.text, fontSize: typography.size.sm }}>
              {y === DEFAULT_YEAR_FILTER ? 'Year: All' : `Year: ${y}`}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      ) : null}
      {hasEnrolledExam ? (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: spacing.md, gap: 8, marginTop: 8 }}>
        {subjects.map((s) => (
          <Pressable
            key={`sub-${s}`}
            onPress={() => setSubjectFilter((prev) => (prev === s ? DEFAULT_SUBJECT_FILTER : s))}
            style={[
              styles.filterChip,
              { borderColor: colors.border, backgroundColor: subjectFilter === s ? colors.primary : colors.card },
            ]}
          >
            <Text style={{ color: subjectFilter === s ? '#fff' : colors.text, fontSize: typography.size.sm }}>
              {s === DEFAULT_SUBJECT_FILTER ? 'Subject: All' : s}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      ) : null}
      {hasEnrolledExam ? (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: spacing.md, gap: 8, marginTop: 8 }}>
        {shifts.map((s) => (
          <Pressable
            key={`shift-${s}`}
            onPress={() => setShiftFilter((prev) => (prev === s ? DEFAULT_SHIFT_FILTER : s))}
            style={[styles.filterChip, { borderColor: colors.border, backgroundColor: shiftFilter === s ? colors.primary : colors.card }]}
          >
            <Text style={{ color: shiftFilter === s ? '#fff' : colors.text, fontSize: typography.size.sm }}>
              {s === DEFAULT_SHIFT_FILTER ? 'Shift: All' : s}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
      ) : null}

      {hasEnrolledExam && hasActiveFilters ? (
        <View style={{ paddingHorizontal: spacing.md, marginTop: 8 }}>
          <Pressable
            onPress={() => {
              setYearFilter(DEFAULT_YEAR_FILTER);
              setSubjectFilter(DEFAULT_SUBJECT_FILTER);
              setShiftFilter(DEFAULT_SHIFT_FILTER);
              setSearchQuery('');
            }}
            style={[styles.resetBtn, { borderColor: colors.border, backgroundColor: colors.card }]}
          >
            <Text style={{ color: colors.text, fontWeight: '600' }}>Reset filters</Text>
          </Pressable>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        hasEnrolledExam ? (
        <ScrollView contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xxl }}>
          {loadError ? (
            <View style={[styles.errorCard, { borderColor: colors.border, backgroundColor: colors.card }]}>
              <Text style={{ color: colors.text, fontWeight: '700' }}>Could not load papers</Text>
              <Text style={{ color: colors.textMuted, marginTop: 4 }}>{loadError}</Text>
            </View>
          ) : null}
          {!filteredPapers.length ? (
            <Text style={{ color: colors.textMuted }}>No papers available for this filter.</Text>
          ) : (
            filteredPapers.map((paper, idx) => {
              const locked = !isPremium && idx >= FREE_PAPERS_PER_EXAM;
              return (
                <View key={paper.id} style={[styles.card, { borderColor: colors.border, backgroundColor: colors.card }]}>
                  <Text style={{ color: colors.text, fontWeight: '700' }}>
                    {examName} {paper.year}
                  </Text>
                  <Text style={{ color: colors.textMuted, marginTop: 4, fontSize: typography.size.sm }}>
                    {paper.shift ? `${paper.shift} · ` : ''}
                    {paper.subject ?? 'All subjects'} · {readableBytes(fileSizeMap[paper.id] ?? null)}
                  </Text>

                  {locked ? (
                    <View style={{ marginTop: 10 }}>
                      <Text style={{ color: colors.textMuted, marginBottom: 8 }}>
                        Unlock all papers with Premium.
                      </Text>
                      <Pressable
                        style={[styles.btn, { borderColor: colors.primary }]}
                        onPress={() => navigation.navigate('Subscription')}
                      >
                        <Text style={{ color: colors.primary, fontWeight: '700' }}>Locked 🔒</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <View style={styles.buttonRow}>
                      <Pressable style={[styles.btn, { borderColor: colors.primary }]} onPress={() => void openViewer(paper)}>
                        <Text style={{ color: colors.primary, fontWeight: '700' }}>View PDF</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.btn, { borderColor: colors.border }]}
                        onPress={() => void downloadPaper(paper, false)}
                        disabled={busyPaperId === paper.id}
                      >
                        <Text style={{ color: colors.text, fontWeight: '600' }}>
                          {busyPaperId === paper.id ? 'Working…' : 'Download'}
                        </Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              );
            })
          )}
        </ScrollView>
        ) : null
      )}

      <Modal visible={viewerOpen} animationType="slide" onRequestClose={() => setViewerOpen(false)}>
        <View style={[styles.viewerRoot, { backgroundColor: colors.background }]}>
          <View style={[styles.viewerTop, { borderBottomColor: colors.border }]}>
            <Pressable onPress={() => setViewerOpen(false)}>
              <Text style={{ color: colors.primary, fontWeight: '700' }}>Close</Text>
            </Pressable>
            <Text style={{ color: colors.text, fontWeight: '700' }}>Page {viewerPage}</Text>
            <Pressable
              onPress={() => {
                if (viewerPaper) void downloadPaper(viewerPaper, true);
              }}
              disabled={!viewerPaper || busyPaperId === viewerPaper.id}
            >
              <Text style={{ color: colors.primary, fontWeight: '700' }}>
                {viewerPaper && busyPaperId === viewerPaper.id ? 'Working…' : 'Share'}
              </Text>
            </Pressable>
          </View>
          {viewerPaper ? (
            <WebView
              source={{ uri: viewerUriForPlatform(viewerPaper.pdf_url, viewerPage) }}
              style={styles.webview}
              startInLoadingState
              renderLoading={() => (
                <View style={styles.center}>
                  <ActivityIndicator color={colors.primary} />
                </View>
              )}
              onError={() => {
                Toast.show({
                  type: 'info',
                  text1: 'Viewer issue',
                  text2: 'Opening externally may work better for this paper.',
                });
              }}
            />
          ) : null}
          <View style={[styles.viewerBottom, { borderTopColor: colors.border }]}>
            <Pressable
              onPress={() =>
                setViewerPage((p) => {
                  const next = Math.max(1, p - 1);
                  if (viewerPaper) {
                    void saveResumeState(viewerPaper.id, next);
                    setResumePaperId(viewerPaper.id);
                    setResumePage(next);
                  }
                  return next;
                })
              }
              style={[styles.pageBtn, { borderColor: colors.border }]}
              disabled={viewerPage <= 1}
            >
              <Text style={{ color: viewerPage <= 1 ? colors.textMuted : colors.text }}>Prev</Text>
            </Pressable>
            <Pressable
              onPress={() =>
                setViewerPage((p) => {
                  const next = p + 1;
                  if (viewerPaper) {
                    void saveResumeState(viewerPaper.id, next);
                    setResumePaperId(viewerPaper.id);
                    setResumePage(next);
                  }
                  return next;
                })
              }
              style={[styles.pageBtn, { borderColor: colors.border }]}
            >
              <Text style={{ color: colors.text }}>Next</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  screenTitle: { fontSize: 20, fontWeight: '800', marginTop: 12, marginBottom: 10 },
  examChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 9 },
  searchInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  resumeCard: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  filterChip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 7 },
  resetBtn: { borderWidth: 1, borderRadius: 999, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 7 },
  card: { borderWidth: 1, borderRadius: 14, padding: 12, marginBottom: 10 },
  emptyCard: { borderWidth: 1, borderRadius: 14, padding: 14, marginBottom: 10 },
  emptyBtn: {
    marginTop: 10,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignSelf: 'flex-start',
  },
  errorCard: { borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 10 },
  buttonRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  btn: { borderWidth: 1, borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12, alignItems: 'center', flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  viewerRoot: { flex: 1 },
  viewerTop: {
    minHeight: 56,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  viewerBottom: {
    minHeight: 56,
    paddingHorizontal: 14,
    borderTopWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pageBtn: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 16, paddingVertical: 8 },
  webview: { flex: 1 },
});
