import { create } from 'zustand';

import {
  fetchAnalyticsOverview,
  type AnalyticsOverviewData,
  type AnalyticsTimeRange,
} from '@/services/analyticsOverviewService';

type AnalyticsUiState = {
  unreadInsightsCount: number;
  setUnreadInsightsCount: (count: number) => void;
  incrementUnreadInsights: (by?: number) => void;
  clearUnreadInsights: () => void;

  overviewByRange: Partial<Record<AnalyticsTimeRange, AnalyticsOverviewData>>;
  overviewLoading: boolean;
  overviewError: string | null;
  overviewFetchedUserId: string | null;
  loadAnalyticsOverview: (
    userId: string,
    range: AnalyticsTimeRange,
    dailyGoalHours: number,
    options?: { force?: boolean },
  ) => Promise<void>;
  clearAnalyticsOverviewCache: () => void;
};

export const useAnalyticsStore = create<AnalyticsUiState>((set, get) => ({
  unreadInsightsCount: 0,
  setUnreadInsightsCount: (count) => set({ unreadInsightsCount: Math.max(0, count) }),
  incrementUnreadInsights: (by = 1) =>
    set((s) => ({ unreadInsightsCount: Math.max(0, s.unreadInsightsCount + by) })),
  clearUnreadInsights: () => set({ unreadInsightsCount: 0 }),

  overviewByRange: {},
  overviewLoading: false,
  overviewError: null,
  overviewFetchedUserId: null,

  loadAnalyticsOverview: async (userId, range, dailyGoalHours, options) => {
    const force = options?.force ?? false;
    if (!force && get().overviewByRange[range] && get().overviewFetchedUserId === userId) {
      return;
    }
    set({ overviewLoading: true, overviewError: null });
    try {
      const data = await fetchAnalyticsOverview(userId, range, dailyGoalHours);
      set((s) => ({
        overviewByRange: { ...s.overviewByRange, [range]: data },
        overviewFetchedUserId: userId,
        overviewLoading: false,
      }));
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Could not load analytics';
      set({ overviewError: message, overviewLoading: false });
    }
  },

  clearAnalyticsOverviewCache: () =>
    set({ overviewByRange: {}, overviewFetchedUserId: null, overviewError: null }),
}));
