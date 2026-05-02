import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { parseCustomSyllabusText, type CustomSyllabusSubject } from '@/lib/customSyllabus';
import { mmkvPersistStorage } from '@/lib/zustandStorage';

type CustomSyllabusState = {
  byExamId: Record<string, CustomSyllabusSubject[]>;
  setExamSyllabusFromText: (examId: string, rawText: string) => void;
  clearExamSyllabus: (examId: string) => void;
};

export const useCustomSyllabusStore = create<CustomSyllabusState>()(
  persist(
    (set) => ({
      byExamId: {},
      setExamSyllabusFromText: (examId, rawText) => {
        const parsed = parseCustomSyllabusText(rawText);
        set((state) => {
          if (!examId) return state;
          return {
            byExamId: {
              ...state.byExamId,
              [examId]: parsed,
            },
          };
        });
      },
      clearExamSyllabus: (examId) => {
        set((state) => {
          const { [examId]: removed, ...rest } = state.byExamId;
          void removed;
          return { byExamId: rest };
        });
      },
    }),
    {
      name: 'examready-custom-syllabus',
      storage: mmkvPersistStorage,
      partialize: (state) => ({ byExamId: state.byExamId }),
    },
  ),
);
