import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Crown,
  ExternalLink,
  Lock,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import Toast from 'react-native-toast-message';

import { BannerAdSlot } from '@/components/ads/BannerAdSlot';
import { supabase } from '@/lib/supabase';
import type { ProfileStackParamList } from '@/navigation/types';
import {
  HIGH_WEIGHTAGE_MIN,
  type SyllabusStatus,
  fetchProgressForExam,
  fetchSyllabusForExam,
  nextStatus,
  statusFromRow,
  syncRevisionOnStatusChange,
  upsertSyllabusProgress,
} from '@/services/syllabusTrackerService';
import { useExamStore } from '@/stores/examStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { useAppTheme } from '@/theme/ThemeProvider';
import type { Chapter, Subject, SyllabusProgress } from '@/types/database.types';

type Nav = NativeStackNavigationProp<ProfileStackParamList, 'SyllabusTracker'>;

type StatusFilter = 'all' | SyllabusStatus;
type PremiumChapterFilter = null | 'high_weightage' | 'difficult';

const STATUS_LABEL: Record<SyllabusStatus, string> = {
  not_started: 'Not Started',
  in_progress: 'In Progress',
  completed: 'Completed',
  needs_revision: 'Needs Revision',
};

const STATUS_DOT: Record<SyllabusStatus, string> = {
  not_started: '#D1D5DB',
  in_progress: '#FBBF24',
  completed: '#10B981',
  needs_revision: '#FB923C',
};

function CircularProgress({
  pct,
  size,
  stroke,
  track,
  color,
  textColor,
  pctLabel,
  subLabel,
}: {
  pct: number;
  size: number;
  stroke: number;
  track: string;
  color: string;
  textColor: string;
  pctLabel: string;
  subLabel: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const dash = (Math.min(100, Math.max(0, pct)) / 100) * c;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${dash} ${c}`}
          strokeLinecap="round"
          rotation="-90"
          origin={`${size / 2}, ${size / 2}`}
        />
      </Svg>
      <Text style={{ fontSize: 22, fontWeight: '800', color: textColor }}>{pctLabel}</Text>
      <Text style={{ fontSize: 12, fontWeight: '600', color: textColor, opacity: 0.85 }}>{subLabel}</Text>
    </View>
  );
}

function MiniBar({
  pct,
  color,
  track,
}: {
  pct: number;
  color: string;
  track: string;
}) {
  const w = Math.min(100, Math.max(0, pct));
  return (
    <View style={[styles.miniBarTrack, { backgroundColor: track }]}>
      <View style={[styles.miniBarFill, { width: `${w}%`, backgroundColor: color }]} />
    </View>
  );
}

function Chip({
  label,
  active,
  onPress,
  locked,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  locked?: boolean;
}) {
  const { colors, typography, spacing } = useAppTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        {
          backgroundColor: active ? `${colors.primary}22` : colors.card,
          borderColor: active ? colors.primary : colors.border,
          opacity: pressed ? 0.88 : 1,
          paddingHorizontal: spacing.md,
        },
      ]}
    >
      {locked ? <Lock size={14} color={colors.textMuted} style={{ marginRight: 6 }} /> : null}
      <Text
        style={{
          color: active ? colors.primary : colors.text,
          fontWeight: '600',
          fontSize: typography.size.sm,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function SyllabusTrackerScreen() {
  const { colors, typography, spacing } = useAppTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const userExams = useExamStore((s) => s.userExams);
  const fetchUserExams = useExamStore((s) => s.fetchUserExams);
  const isPremium = useSubscriptionStore((s) => s.isPremium);
  const checkSubscription = useSubscriptionStore((s) => s.checkSubscription);

  const [userId, setUserId] = useState<string | null>(null);
  const [selectedExamId, setSelectedExamId] = useState<string | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [progressByChapter, setProgressByChapter] = useState<Record<string, SyllabusProgress>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({});
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>({});
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [premiumChapterFilter, setPremiumChapterFilter] = useState<PremiumChapterFilter>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});

  const freeTrackedExamId = userExams[0]?.exam_id ?? null;

  useEffect(() => {
    void supabase.auth.getUser().then(({ data }) => setUserId(data.user?.id ?? null));
  }, []);

  useEffect(() => {
    void fetchUserExams();
    void checkSubscription();
  }, [fetchUserExams, checkSubscription]);

  useEffect(() => {
    if (!selectedExamId && userExams.length > 0) {
      const first = userExams.find((ue) => ue.exam_id)?.exam_id;
      if (first) setSelectedExamId(first);
    }
  }, [userExams, selectedExamId]);

  useEffect(() => {
    if (!isPremium && freeTrackedExamId && selectedExamId && selectedExamId !== freeTrackedExamId) {
      setSelectedExamId(freeTrackedExamId);
    }
  }, [isPremium, freeTrackedExamId, selectedExamId]);

  const loadExamData = useCallback(async () => {
    if (!userId || !selectedExamId) {
      setSubjects([]);
      setChapters([]);
      setProgressByChapter({});
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [{ subjects: s, chapters: c }, prog] = await Promise.all([
        fetchSyllabusForExam(selectedExamId),
        fetchProgressForExam(selectedExamId, userId),
      ]);
      setSubjects(s);
      setChapters(c);
      const map: Record<string, SyllabusProgress> = {};
      for (const p of prog) {
        if (p.chapter_id) map[p.chapter_id] = p;
      }
      setProgressByChapter(map);
      const drafts: Record<string, string> = {};
      for (const p of prog) {
        if (p.chapter_id && p.notes) drafts[p.chapter_id] = p.notes;
      }
      setNotesDraft((prev) => ({ ...drafts, ...prev }));
    } catch (e) {
      Toast.show({
        type: 'error',
        text1: 'Could not load syllabus',
        text2: e instanceof Error ? e.message : 'Try again',
      });
    } finally {
      setLoading(false);
    }
  }, [userId, selectedExamId]);

  useEffect(() => {
    void loadExamData();
  }, [loadExamData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadExamData();
    setRefreshing(false);
  }, [loadExamData]);

  const chaptersBySubject = useMemo(() => {
    const m: Record<string, Chapter[]> = {};
    for (const ch of chapters) {
      const sid = ch.subject_id ?? '';
      if (!m[sid]) m[sid] = [];
      m[sid].push(ch);
    }
    for (const k of Object.keys(m)) {
      m[k].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
    }
    return m;
  }, [chapters]);

  const getChapterStatus = useCallback(
    (chapterId: string): SyllabusStatus => statusFromRow(progressByChapter[chapterId]?.status),
    [progressByChapter],
  );

  const filterChapter = useCallback(
    (ch: Chapter): boolean => {
      const st = getChapterStatus(ch.id);
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (isPremium && premiumChapterFilter === 'high_weightage') {
        const w = Number(ch.weightage ?? 0);
        if (Number.isNaN(w) || w < HIGH_WEIGHTAGE_MIN) return false;
      }
      if (isPremium && premiumChapterFilter === 'difficult') {
        const d = (ch.difficulty ?? '').trim().toLowerCase();
        if (d !== 'hard' && d !== 'difficult') return false;
      }
      return true;
    },
    [getChapterStatus, statusFilter, isPremium, premiumChapterFilter],
  );

  const filteredSubjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return subjects
      .map((s) => {
        const subjectMatch = q.length > 0 && s.name.toLowerCase().includes(q);
        const filtered = (chaptersBySubject[s.id] ?? []).filter((ch) => {
          if (!filterChapter(ch)) return false;
          if (!q) return true;
          if (subjectMatch) return true;
          if (ch.name.toLowerCase().includes(q)) return true;
          return (ch.topics ?? []).some((t) => t.toLowerCase().includes(q));
        });
        return { subject: s, chapters: filtered };
      })
      .filter((x) => x.chapters.length > 0);
  }, [subjects, chaptersBySubject, filterChapter, searchQuery]);

  const allFilteredChapters = useMemo(
    () => filteredSubjects.flatMap((x) => x.chapters),
    [filteredSubjects],
  );

  const allExamChapters = useMemo(() => chapters, [chapters]);
  const hasActiveFilters =
    statusFilter !== 'all' || premiumChapterFilter !== null || searchQuery.trim().length > 0;

  const overallPct = useMemo(() => {
    const total = allExamChapters.length;
    if (total === 0) return 0;
    const done = allExamChapters.filter((ch) => getChapterStatus(ch.id) === 'completed').length;
    return Math.round((done / total) * 100);
  }, [allExamChapters, getChapterStatus]);

  const subjectSummaries = useMemo(() => {
    return subjects.map((s) => {
      const chs = chaptersBySubject[s.id] ?? [];
      const total = chs.length;
      const done = chs.filter((ch) => getChapterStatus(ch.id) === 'completed').length;
      const pct = total === 0 ? 0 : Math.round((done / total) * 100);
      return { subject: s, done, total, pct };
    });
  }, [subjects, chaptersBySubject, getChapterStatus]);

  const onSelectExamTab = useCallback(
    (examId: string) => {
      if (!isPremium && userExams.length > 1 && examId !== freeTrackedExamId) {
        Toast.show({
          type: 'info',
          text1: 'Premium',
          text2: "Track every exam's syllabus with Premium.",
        });
        navigation.navigate('Subscription');
        return;
      }
      setSelectedExamId(examId);
      setStatusFilter('all');
      setPremiumChapterFilter(null);
      setSearchQuery('');
    },
    [isPremium, userExams.length, freeTrackedExamId, navigation],
  );

  const onPressPremiumFilterChip = useCallback(() => {
    if (isPremium) return;
    Toast.show({
      type: 'info',
      text1: 'Premium',
      text2: 'Unlock premium filters in Syllabus Tracker.',
    });
    navigation.navigate('Subscription');
  }, [isPremium, navigation]);

  const toggleSubject = useCallback((id: string) => {
    setExpandedSubjects((p) => ({ ...p, [id]: !p[id] }));
  }, []);

  const toggleChapterExpand = useCallback((id: string) => {
    setExpandedChapters((p) => ({ ...p, [id]: !p[id] }));
  }, []);

  const persistNotes = useCallback(
    async (chapterId: string, examId: string, text: string) => {
      if (!userId || !isPremium) return;
      const existing = progressByChapter[chapterId];
      const st = getChapterStatus(chapterId);
      const completedAt =
        st === 'completed' ? existing?.completed_at ?? new Date().toISOString() : null;
      const topics = existing?.completed_topics ?? [];
      const { error } = await upsertSyllabusProgress({
        user_id: userId,
        chapter_id: chapterId,
        exam_id: examId,
        status: st,
        notes: text.trim() || null,
        completed_at: completedAt,
        completed_topics: topics,
      });
      if (error) {
        Toast.show({ type: 'error', text1: 'Could not save notes', text2: error.message });
        return;
      }
      setProgressByChapter((p) => ({
        ...p,
        [chapterId]: {
          ...(existing ?? ({} as SyllabusProgress)),
          id: existing?.id ?? '',
          user_id: userId,
          chapter_id: chapterId,
          exam_id: examId,
          status: st,
          notes: text.trim() || null,
          completed_at: completedAt,
          completed_topics: topics,
          updated_at: new Date().toISOString(),
        },
      }));
    },
    [userId, isPremium, progressByChapter, getChapterStatus],
  );

  const onCycleChapterStatus = useCallback(
    async (ch: Chapter, subjectName: string) => {
      if (!userId || !selectedExamId) return;
      const cur = getChapterStatus(ch.id);
      const st = nextStatus(cur);
      const existing = progressByChapter[ch.id];
      const completedAt =
        st === 'completed' ? new Date().toISOString() : null;
      const topics = existing?.completed_topics ?? [];

      try {
        const { error } = await upsertSyllabusProgress({
          user_id: userId,
          chapter_id: ch.id,
          exam_id: selectedExamId,
          status: st,
          notes: existing?.notes ?? null,
          completed_at: completedAt,
          completed_topics: topics,
        });
        if (error) throw error;

        await syncRevisionOnStatusChange({
          userId,
          examId: selectedExamId,
          chapterId: ch.id,
          subjectName,
          chapterName: ch.name,
          nextStatus: st,
          completedAtIso: completedAt,
          isPremium,
        });

        setProgressByChapter((p) => ({
          ...p,
          [ch.id]: {
            ...(existing ?? ({} as SyllabusProgress)),
            id: existing?.id ?? '',
            user_id: userId,
            chapter_id: ch.id,
            exam_id: selectedExamId,
            status: st,
            notes: existing?.notes ?? null,
            completed_at: completedAt,
            completed_topics: topics,
            updated_at: new Date().toISOString(),
          },
        }));
      } catch (e) {
        Toast.show({
          type: 'error',
          text1: 'Could not update',
          text2: e instanceof Error ? e.message : 'Try again',
        });
      }
    },
    [userId, selectedExamId, getChapterStatus, progressByChapter, isPremium],
  );

  const onToggleTopic = useCallback(
    async (ch: Chapter, topic: string) => {
      if (!userId || !selectedExamId) return;
      const existing = progressByChapter[ch.id];
      const st = getChapterStatus(ch.id);
      const cur = new Set(existing?.completed_topics ?? []);
      if (cur.has(topic)) cur.delete(topic);
      else cur.add(topic);
      const nextTopics = Array.from(cur);
      const completedAt =
        st === 'completed' ? existing?.completed_at ?? new Date().toISOString() : null;

      try {
        const { error } = await upsertSyllabusProgress({
          user_id: userId,
          chapter_id: ch.id,
          exam_id: selectedExamId,
          status: st,
          notes: existing?.notes ?? null,
          completed_at: completedAt,
          completed_topics: nextTopics,
        });
        if (error) throw error;

        setProgressByChapter((p) => ({
          ...p,
          [ch.id]: {
            ...(existing ?? ({} as SyllabusProgress)),
            id: existing?.id ?? '',
            user_id: userId,
            chapter_id: ch.id,
            exam_id: selectedExamId,
            status: st,
            notes: existing?.notes ?? null,
            completed_at: completedAt,
            completed_topics: nextTopics,
            updated_at: new Date().toISOString(),
          },
        }));
      } catch (e) {
        Toast.show({
          type: 'error',
          text1: 'Could not update topics',
          text2: e instanceof Error ? e.message : 'Try again',
        });
      }
    },
    [userId, selectedExamId, getChapterStatus, progressByChapter],
  );

  const labelColor = colors.text;

  if (!userId) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background }]}>
        <Text style={{ color: colors.textMuted }}>Sign in to track your syllabus.</Text>
      </View>
    );
  }

  if (userExams.length === 0) {
    return (
      <View style={[styles.centered, { backgroundColor: colors.background, padding: spacing.lg }]}>
        <Text style={{ color: colors.text, textAlign: 'center', fontSize: typography.size.md }}>
          Add an exam from Home to see subjects and chapters here.
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      {userExams.length > 1 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[styles.examTabs, { paddingHorizontal: spacing.lg, paddingTop: spacing.sm }]}
        >
          {userExams.map((ue) => {
            const eid = ue.exam_id;
            if (!eid) return null;
            const name = ue.exam?.name ?? 'Exam';
            const locked = !isPremium && userExams.length > 1 && eid !== freeTrackedExamId;
            const active = selectedExamId === eid;
            return (
              <Pressable
                key={ue.id}
                onPress={() => onSelectExamTab(eid)}
                style={({ pressed }) => [
                  styles.examTab,
                  {
                    borderColor: active ? colors.primary : colors.border,
                    backgroundColor: active ? `${colors.primary}18` : colors.card,
                    opacity: pressed ? 0.9 : 1,
                  },
                ]}
              >
                {locked ? <Lock size={14} color={colors.textMuted} style={{ marginRight: 6 }} /> : null}
                <Text
                  numberOfLines={1}
                  style={{
                    fontWeight: '700',
                    color: active ? colors.primary : colors.text,
                    maxWidth: 140,
                    fontSize: typography.size.sm,
                  }}
                >
                  {name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {!isPremium && userExams.length > 1 ? (
        <Pressable
          onPress={() => navigation.navigate('Subscription')}
          style={[
            styles.premiumBanner,
            {
              marginHorizontal: spacing.lg,
              marginTop: spacing.sm,
              backgroundColor: `${colors.primary}14`,
              borderColor: colors.primary,
            },
          ]}
        >
          <Crown size={18} color={colors.primary} />
          <Text style={{ flex: 1, marginLeft: spacing.sm, color: colors.text, fontWeight: '600' }}>
            Track more exams&apos; syllabus with Premium
          </Text>
        </Pressable>
      ) : null}

      {loading ? (
        <View style={styles.centered}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={{
              paddingBottom: insets.bottom + spacing.xl + (!isPremium ? 56 : 0),
              paddingHorizontal: spacing.lg,
              paddingTop: spacing.md,
            }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} />}
          >
          <View style={[styles.progressCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.progressRow}>
              <CircularProgress
                pct={overallPct}
                size={132}
                stroke={10}
                track={colors.border}
                color={colors.primary}
                textColor={labelColor}
                pctLabel={`${overallPct}%`}
                subLabel="Complete"
              />
              <View style={{ flex: 1, marginLeft: spacing.lg }}>
                <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginBottom: 4 }}>
                  Overall progress
                </Text>
                <Text style={{ color: labelColor, fontSize: typography.size.lg, fontWeight: '800' }}>
                  {overallPct}% Complete
                </Text>
                <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, marginTop: 6 }}>
                  {allExamChapters.filter((c) => getChapterStatus(c.id) === 'completed').length} /{' '}
                  {allExamChapters.length} chapters complete
                </Text>
              </View>
            </View>
            {subjectSummaries.length > 0 ? (
              <View style={{ marginTop: spacing.lg, gap: spacing.sm }}>
                {subjectSummaries.map(({ subject: s, done, total, pct }) => (
                  <View key={s.id}>
                    <View style={styles.subjectMiniHead}>
                      <View style={[styles.colorDot, { backgroundColor: s.color ?? colors.primary }]} />
                      <Text
                        style={{ flex: 1, color: colors.text, fontWeight: '600', fontSize: typography.size.sm }}
                        numberOfLines={1}
                      >
                        {s.name}
                      </Text>
                      <Text style={{ color: colors.textMuted, fontSize: typography.size.xs }}>
                        {done}/{total}
                      </Text>
                    </View>
                    <MiniBar pct={pct} color={s.color ?? colors.primary} track={colors.border} />
                  </View>
                ))}
              </View>
            ) : null}
          </View>

          <View style={styles.filterHeaderRow}>
            <Text style={[styles.sectionTitle, { color: colors.text, marginTop: spacing.lg }]}>Filters</Text>
            {hasActiveFilters ? (
              <Pressable
                onPress={() => {
                  setStatusFilter('all');
                  setPremiumChapterFilter(null);
                  setSearchQuery('');
                }}
                hitSlop={8}
              >
                <Text style={{ color: colors.primary, fontWeight: '700', marginTop: spacing.lg }}>
                  Reset
                </Text>
              </Pressable>
            ) : null}
          </View>
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search subject, chapter, topic..."
            placeholderTextColor={colors.textMuted}
            style={[
              styles.searchInput,
              {
                borderColor: colors.border,
                color: colors.text,
                backgroundColor: colors.card,
                marginTop: spacing.sm,
              },
            ]}
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: spacing.sm, paddingVertical: spacing.sm }}
          >
            <Chip
              label="All"
              active={statusFilter === 'all' && premiumChapterFilter === null}
              onPress={() => {
                setStatusFilter('all');
                setPremiumChapterFilter(null);
              }}
            />
            {( ['not_started', 'in_progress', 'completed', 'needs_revision'] as const).map((st) => (
              <Chip
                key={st}
                label={STATUS_LABEL[st]}
                active={statusFilter === st}
                onPress={() => {
                  setStatusFilter((prev) => (prev === st ? 'all' : st));
                  setPremiumChapterFilter(null);
                }}
              />
            ))}
            <Chip
              label="High weightage"
              active={isPremium && premiumChapterFilter === 'high_weightage'}
              locked={!isPremium}
              onPress={() => {
                if (!isPremium) {
                  onPressPremiumFilterChip();
                  return;
                }
                setPremiumChapterFilter((p) => (p === 'high_weightage' ? null : 'high_weightage'));
              }}
            />
            <Chip
              label="Difficult"
              active={isPremium && premiumChapterFilter === 'difficult'}
              locked={!isPremium}
              onPress={() => {
                if (!isPremium) {
                  onPressPremiumFilterChip();
                  return;
                }
                setPremiumChapterFilter((p) => (p === 'difficult' ? null : 'difficult'));
              }}
            />
          </ScrollView>

          {filteredSubjects.length === 0 ? (
            <Text style={{ color: colors.textMuted, marginTop: spacing.md }}>
              {searchQuery.trim().length > 0
                ? 'No chapters match your search and filters.'
                : 'No chapters match these filters.'}
            </Text>
          ) : (
            filteredSubjects.map(({ subject: s, chapters: chs }) => {
              const open = expandedSubjects[s.id] ?? false;
              const total = chs.length;
              const done = chs.filter((ch) => getChapterStatus(ch.id) === 'completed').length;
              const pct = total === 0 ? 0 : Math.round((done / total) * 100);
              return (
                <View
                  key={s.id}
                  style={[
                    styles.subjectCard,
                    { backgroundColor: colors.card, borderColor: colors.border, marginTop: spacing.md },
                  ]}
                >
                  <Pressable onPress={() => toggleSubject(s.id)} style={styles.subjectHeader}>
                    <View style={{ flex: 1 }}>
                      <View style={styles.subjectTitleRow}>
                        <View style={[styles.colorDotLg, { backgroundColor: s.color ?? colors.primary }]} />
                        <Text style={{ color: colors.text, fontWeight: '800', fontSize: typography.size.md }}>
                          {s.name}
                        </Text>
                      </View>
                      <Text style={{ color: colors.textMuted, fontSize: typography.size.sm, marginTop: 4 }}>
                        {done}/{total} chapters done
                      </Text>
                      <MiniBar
                        pct={pct}
                        color={s.color ?? colors.primary}
                        track={colors.border}
                      />
                    </View>
                    {open ? (
                      <ChevronDown size={22} color={colors.textMuted} />
                    ) : (
                      <ChevronRight size={22} color={colors.textMuted} />
                    )}
                  </Pressable>

                  {open ? (
                    <View style={{ paddingHorizontal: spacing.md, paddingBottom: spacing.md }}>
                      {chs.map((ch) => {
                        const st = getChapterStatus(ch.id);
                        const topics = ch.topics?.filter(Boolean) ?? [];
                        const hasTopics = topics.length > 0;
                        const chOpen = expandedChapters[ch.id] ?? false;
                        const prog = progressByChapter[ch.id];
                        const doneTopics = new Set(prog?.completed_topics ?? []);

                        return (
                          <View
                            key={ch.id}
                            style={[
                              styles.chapterBlock,
                              { borderColor: colors.border, backgroundColor: colors.background },
                            ]}
                          >
                            <View style={styles.chapterTopRow}>
                              {hasTopics ? (
                                <Pressable
                                  onPress={() => toggleChapterExpand(ch.id)}
                                  hitSlop={8}
                                  style={{ paddingRight: spacing.sm }}
                                >
                                  {chOpen ? (
                                    <ChevronDown size={18} color={colors.textMuted} />
                                  ) : (
                                    <ChevronRight size={18} color={colors.textMuted} />
                                  )}
                                </Pressable>
                              ) : (
                                <View style={{ width: 18 }} />
                              )}
                              <Pressable
                                onPress={() => void onCycleChapterStatus(ch, s.name)}
                                style={{ flex: 1 }}
                              >
                                <Text style={{ color: colors.text, fontWeight: '700', fontSize: typography.size.sm }}>
                                  {ch.name}
                                </Text>
                                <View style={styles.statusRow}>
                                  <View
                                    style={[
                                      styles.statusDot,
                                      { backgroundColor: STATUS_DOT[st] },
                                    ]}
                                  />
                                  <Text style={{ color: colors.textMuted, fontSize: typography.size.xs }}>
                                    {STATUS_LABEL[st]}
                                  </Text>
                                </View>
                              </Pressable>
                            </View>

                            <View style={styles.premiumRow}>
                              {isPremium ? (
                                <>
                                  <View style={[styles.badge, { borderColor: colors.border }]}>
                                    <Text style={[styles.badgeText, { color: colors.textMuted }]}>
                                      {(ch.weightage ?? 0) > 0
                                        ? `${Number(ch.weightage).toFixed(1)}% of paper`
                                        : '—'}
                                    </Text>
                                  </View>
                                  <View style={[styles.badge, { borderColor: colors.border }]}>
                                    <Text style={[styles.badgeText, { color: colors.textMuted }]}>
                                      {((ch.difficulty ?? 'medium') as string).replace(/^\w/, (c) =>
                                        c.toUpperCase(),
                                      )}
                                    </Text>
                                  </View>
                                  <View style={[styles.badge, { borderColor: colors.border }]}>
                                    <Text style={[styles.badgeText, { color: colors.textMuted }]}>
                                      {ch.recommended_hours != null
                                        ? `${ch.recommended_hours}h rec.`
                                        : '—'}
                                    </Text>
                                  </View>
                                </>
                              ) : (
                                <>
                                  <Lock size={14} color={colors.textMuted} />
                                  <Text style={{ color: colors.textMuted, fontSize: typography.size.xs }}>
                                    Weightage, difficulty, hours — Premium
                                  </Text>
                                </>
                              )}
                            </View>

                            {isPremium ? (
                              <View style={{ marginTop: spacing.sm }}>
                                <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, marginBottom: 4 }}>
                                  Personal notes
                                </Text>
                                <TextInput
                                  value={notesDraft[ch.id] ?? prog?.notes ?? ''}
                                  onChangeText={(t) => setNotesDraft((p) => ({ ...p, [ch.id]: t }))}
                                  onBlur={() =>
                                    void persistNotes(
                                      ch.id,
                                      selectedExamId!,
                                      notesDraft[ch.id] ?? prog?.notes ?? '',
                                    )
                                  }
                                  placeholder="Add notes…"
                                  placeholderTextColor={colors.textMuted}
                                  multiline
                                  style={[
                                    styles.notesInput,
                                    {
                                      borderColor: colors.border,
                                      color: colors.text,
                                      backgroundColor: colors.card,
                                    },
                                  ]}
                                />
                              </View>
                            ) : null}

                            {isPremium && (ch.video_links?.length ?? 0) > 0 ? (
                              <View style={{ marginTop: spacing.sm }}>
                                <Text style={{ color: colors.textMuted, fontSize: typography.size.xs, marginBottom: 4 }}>
                                  Videos
                                </Text>
                                {(ch.video_links ?? []).map((url, i) => (
                                  <Pressable
                                    key={`${ch.id}-v-${i}`}
                                    onPress={() => void Linking.openURL(url)}
                                    style={styles.videoLink}
                                  >
                                    <ExternalLink size={16} color={colors.primary} />
                                    <Text
                                      numberOfLines={1}
                                      style={{ flex: 1, marginLeft: 8, color: colors.primary, fontWeight: '600' }}
                                    >
                                      {url}
                                    </Text>
                                  </Pressable>
                                ))}
                              </View>
                            ) : null}

                            {!isPremium && (ch.video_links?.length ?? 0) > 0 ? (
                              <View style={styles.lockedVideos}>
                                <Lock size={14} color={colors.textMuted} />
                                <Text style={{ color: colors.textMuted, fontSize: typography.size.xs }}>
                                  Video links available in Premium
                                </Text>
                              </View>
                            ) : null}

                            {hasTopics && chOpen ? (
                              <View style={{ marginTop: spacing.sm, gap: spacing.xs }}>
                                {topics.map((topic) => {
                                  const checked = doneTopics.has(topic);
                                  return (
                                    <Pressable
                                      key={topic}
                                      onPress={() => void onToggleTopic(ch, topic)}
                                      style={styles.topicRow}
                                    >
                                      <View
                                        style={[
                                          styles.topicBox,
                                          {
                                            borderColor: colors.primary,
                                            backgroundColor: checked ? colors.primary : 'transparent',
                                          },
                                        ]}
                                      >
                                        {checked ? (
                                          <Check size={14} color="#FFFFFF" strokeWidth={3} />
                                        ) : null}
                                      </View>
                                      <Text style={{ color: colors.text, flex: 1, fontSize: typography.size.sm }}>
                                        {topic}
                                      </Text>
                                    </Pressable>
                                  );
                                })}
                              </View>
                            ) : null}
                          </View>
                        );
                      })}
                    </View>
                  ) : null}
                </View>
              );
            })
          )}
          </ScrollView>
          {!isPremium ? <BannerAdSlot /> : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  examTabs: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  examTab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  premiumBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  progressCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
  },
  progressRow: { flexDirection: 'row', alignItems: 'center' },
  miniBarTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: 6,
  },
  miniBarFill: { height: 6, borderRadius: 3 },
  subjectMiniHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  colorDot: { width: 8, height: 8, borderRadius: 4 },
  colorDotLg: { width: 10, height: 10, borderRadius: 5, marginRight: 8 },
  sectionTitle: { fontWeight: '800', fontSize: 16 },
  filterHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  searchInput: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 8,
  },
  subjectCard: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  subjectHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    gap: 12,
  },
  subjectTitleRow: { flexDirection: 'row', alignItems: 'center' },
  chapterBlock: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    marginTop: 10,
  },
  chapterTopRow: { flexDirection: 'row', alignItems: 'flex-start' },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  premiumRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  badge: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  badgeText: { fontSize: 11, fontWeight: '600' },
  notesInput: {
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 72,
    padding: 10,
    textAlignVertical: 'top',
    fontSize: 14,
  },
  videoLink: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  lockedVideos: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  topicRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  topicBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
