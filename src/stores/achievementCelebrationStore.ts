import { create } from 'zustand';

export type AchievementToastItem = {
  title: string;
  description: string | null;
  icon: string | null;
};

type State = {
  queue: AchievementToastItem[];
  enqueue: (items: AchievementToastItem[]) => void;
  shift: () => void;
};

export const useAchievementCelebrationStore = create<State>((set, get) => ({
  queue: [],
  enqueue: (items) => {
    if (!items.length) return;
    set({ queue: [...get().queue, ...items] });
  },
  shift: () => {
    const [, ...rest] = get().queue;
    set({ queue: rest });
  },
}));
