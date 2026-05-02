import { CommonActions, createNavigationContainerRef } from '@react-navigation/native';

import type { Quote } from '@/types/database.types';

import type {
  HomeStackParamList,
  ProfileStackParamList,
  RootStackParamList,
  StudyLogRouteParams,
} from './types';

export const navigationRef = createNavigationContainerRef<RootStackParamList>();

function prefillHasValues(p: StudyLogRouteParams): boolean {
  return Object.values(p).some((v) => {
    if (v == null) return false;
    if (typeof v === 'string') return v.trim() !== '';
    return true;
  });
}

export function navigateToStudyLog(prefill?: StudyLogRouteParams) {
  if (!navigationRef.isReady()) return;
  navigationRef.navigate('StudyLog', prefill && prefillHasValues(prefill) ? prefill : undefined);
}

export function navigateToPremiumUpgrade() {
  if (!navigationRef.isReady()) return;
  navigationRef.navigate('PremiumUpgradeModal');
}

export function navigateToNotificationSettingsModal() {
  if (!navigationRef.isReady()) return;
  navigationRef.navigate('NotificationSettingsModal');
}

/** Reset root to main app (e.g. after successful purchase). */
export function resetNavigationToMain() {
  if (!navigationRef.isReady()) return;
  navigationRef.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'Main' }] }));
}

export function navigateToQuoteDetail(params: { quoteId?: string; initialQuote?: Quote }) {
  if (!navigationRef.isReady()) return;
  navigationRef.navigate('QuoteDetailModal', params);
}

/** Jump to a Home stack screen from anywhere (e.g. Profile tab). */
export function navigateToHomeStackScreen<T extends keyof HomeStackParamList>(
  screen: T,
  params?: HomeStackParamList[T],
) {
  if (!navigationRef.isReady()) return;
  const homeParams = params === undefined ? { screen } : { screen, params };
  navigationRef.dispatch(
    CommonActions.navigate({
      name: 'Main',
      params: {
        screen: 'HomeTab',
        params: homeParams,
      },
    } as never),
  );
}

/** Jump to a Profile stack screen from anywhere (e.g. Home tab). */
export function navigateToProfileStackScreen<T extends keyof ProfileStackParamList>(
  screen: T,
  params?: ProfileStackParamList[T],
) {
  if (!navigationRef.isReady()) return;
  const profileParams = params === undefined ? { screen } : { screen, params };
  navigationRef.dispatch(
    CommonActions.navigate({
      name: 'Main',
      params: {
        screen: 'ProfileTab',
        params: profileParams,
      },
    } as never),
  );
}

export function navigateToPlannerTab(params?: { focusDate?: string }) {
  if (!navigationRef.isReady()) return;
  const plannerParams =
    params?.focusDate != null
      ? { screen: 'Planner' as const, params: { focusDate: params.focusDate } }
      : { screen: 'Planner' as const };
  navigationRef.dispatch(
    CommonActions.navigate({
      name: 'Main',
      params: {
        screen: 'PlannerTab',
        params: plannerParams,
      },
    } as never),
  );
}

export function navigateToExamDetail(examId: string) {
  if (!navigationRef.isReady()) return;
  navigationRef.dispatch(
    CommonActions.navigate({
      name: 'Main',
      params: {
        screen: 'HomeTab',
        params: { screen: 'ExamDetail', params: { examId } },
      },
    } as never),
  );
}

export function navigateToTaskDetail(taskId: string) {
  if (!navigationRef.isReady()) return;
  navigationRef.dispatch(
    CommonActions.navigate({
      name: 'Main',
      params: {
        screen: 'PlannerTab',
        params: { screen: 'TaskDetail', params: { taskId } },
      },
    } as never),
  );
}
