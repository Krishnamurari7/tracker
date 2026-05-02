import type { Chapter, Subject } from '@/types/database.types';

/**
 * Return only database-backed syllabus.
 * We intentionally do not inject any preset/default catalog so users can keep
 * their own exam syllabus fully custom.
 */
export function mergeSyllabusWithPreset(_examId: string, dbSubjects: Subject[], dbChapters: Chapter[]): {
  subjects: Subject[];
  chapters: Chapter[];
} {
  return {
    subjects: [...dbSubjects],
    chapters: [...dbChapters],
  };
}
