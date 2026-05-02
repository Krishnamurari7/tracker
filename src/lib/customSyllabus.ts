import type { Chapter, Subject } from '@/types/database.types';

export type CustomSyllabusSubject = {
  name: string;
  chapters: string[];
};

function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function idSafe(value: string): string {
  return normalizeKey(value).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

function parseLine(line: string): CustomSyllabusSubject | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  const [subjectPart, chapterPart] = trimmed.split(':', 2);
  const subjectName = subjectPart?.trim() ?? '';
  if (!subjectName) return null;
  const chapters = (chapterPart ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
  return {
    name: subjectName,
    chapters,
  };
}

export function parseCustomSyllabusText(raw: string): CustomSyllabusSubject[] {
  const lines = raw
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const subjectByKey = new Map<string, CustomSyllabusSubject>();
  for (const line of lines) {
    const parsed = parseLine(line);
    if (!parsed) continue;
    const key = normalizeKey(parsed.name);
    const existing = subjectByKey.get(key);
    if (!existing) {
      subjectByKey.set(key, {
        name: parsed.name,
        chapters: [...new Set(parsed.chapters.map((chapter) => chapter.trim()).filter(Boolean))],
      });
      continue;
    }
    const mergedChapters = new Set([...existing.chapters, ...parsed.chapters].map((chapter) => chapter.trim()).filter(Boolean));
    subjectByKey.set(key, {
      name: existing.name,
      chapters: [...mergedChapters],
    });
  }

  return [...subjectByKey.values()];
}

export function mergeWithLocalSyllabus(
  examId: string,
  dbSubjects: Subject[],
  dbChapters: Chapter[],
  localSubjects: CustomSyllabusSubject[],
): { subjects: Subject[]; chapters: Chapter[] } {
  const subjects = [...dbSubjects];
  const chapters = [...dbChapters];

  const subjectIdByKey = new Map<string, string>();
  for (const subject of subjects) {
    subjectIdByKey.set(normalizeKey(subject.name), subject.id);
  }

  for (const localSubject of localSubjects) {
    const key = normalizeKey(localSubject.name);
    if (!key) continue;
    if (!subjectIdByKey.has(key)) {
      const localId = `__local_subject__${idSafe(examId)}__${idSafe(localSubject.name) || 'subject'}`;
      subjects.push({
        id: localId,
        exam_id: examId,
        name: localSubject.name,
        total_chapters: localSubject.chapters.length,
        color: null,
        sort_order: 9000 + subjects.length,
      });
      subjectIdByKey.set(key, localId);
    }
  }

  const chapterKeySet = new Set(
    chapters.map((chapter) => `${chapter.subject_id ?? '__none__'}::${normalizeKey(chapter.name)}`),
  );

  for (const localSubject of localSubjects) {
    const subjectId = subjectIdByKey.get(normalizeKey(localSubject.name));
    if (!subjectId) continue;
    localSubject.chapters.forEach((chapterName, chapterIndex) => {
      const cName = chapterName.trim();
      if (!cName) return;
      const key = `${subjectId}::${normalizeKey(cName)}`;
      if (chapterKeySet.has(key)) return;
      chapters.push({
        id: `__local_chapter__${idSafe(examId)}__${idSafe(localSubject.name)}__${idSafe(cName) || chapterIndex}`,
        subject_id: subjectId,
        name: cName,
        weightage: null,
        difficulty: null,
        recommended_hours: null,
        topics: null,
        video_links: null,
        sort_order: 9000 + chapterIndex,
      });
      chapterKeySet.add(key);
    });
  }

  return { subjects, chapters };
}
