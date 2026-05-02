import type { NavigatorScreenParams } from '@react-navigation/native';

import type { Quote, Task } from '@/types/database.types';

export type AuthStackParamList = {
  Onboarding: undefined;
  Login: undefined;
  ResetPassword: undefined;
  ProfileSetup: undefined;
  ExamSelection: undefined;
  StudyPreference: undefined;
};

export type HomeStackParamList = {
  Home: undefined;
  ExamDetail: { examId: string };
  AddExam: undefined;
  SavedQuotes: undefined;
  TopperStories: undefined;
  TopperArticle: { contentId: string };
};

export type PlannerStackParamList = {
  Planner: { focusDate?: string; view?: 'daily' | 'weekly' | 'monthly' } | undefined;
  AddTask: { date?: string; startMinutes?: number; task?: Task } | undefined;
  TaskDetail: { taskId: string };
  AIPlanner: undefined;
};

export type ActiveFocusParams = {
  studyMinutes: number;
  breakMinutes: number;
  sessionCount: number;
  soundId: string | null;
  subject: string;
  chapter: string | null;
  sessionType: 'pomodoro' | 'quick_review' | 'deep_focus' | 'custom';
  /** Zero-based index of this study block (0 = Session 1 of N). */
  sessionCycleIndex: number;
};

export type SessionSummaryParams = {
  completedSessionCount: number;
  plannedSessionCount: number;
  sessionId?: string;
};

export type FocusStackParamList = {
  FocusSetup: undefined;
  ActiveFocus: ActiveFocusParams;
  Break: ActiveFocusParams;
  SessionSummary: SessionSummaryParams;
};

export type AnalyticsStackParamList = {
  AnalyticsOverview: undefined;
  SubjectBreakdown: undefined;
  FocusAnalytics: undefined;
  SubjectHealth: undefined;
  Predictions: undefined;
  ExportReport: undefined;
};

export type ProfileStackParamList = {
  Profile: undefined;
  EditProfile: undefined;
  MyExams: undefined;
  SyllabusTracker: undefined;
  RevisionSchedule: undefined;
  Achievements: undefined;
  Leaderboard: undefined;
  MentorList: undefined;
  MentorDetail: { mentorId: string };
  MentorContentDetail: { contentId: string };
  PYQ: undefined;
  Settings: undefined;
  Backup: undefined;
  Subscription: undefined;
  Feedback: undefined;
  AdminDashboard: undefined;
  AdminExamManagement: undefined;
  AdminSyllabusManagement: undefined;
  AdminQuoteManagement: undefined;
  AdminPYQManagement: undefined;
  AdminUserList: undefined;
  AdminUserDetail: { userId: string };
  AdminNotifications: undefined;
};

export type MainTabParamList = {
  HomeTab: NavigatorScreenParams<HomeStackParamList>;
  PlannerTab: NavigatorScreenParams<PlannerStackParamList>;
  FocusTab: NavigatorScreenParams<FocusStackParamList>;
  AnalyticsTab: NavigatorScreenParams<AnalyticsStackParamList>;
  ProfileTab: NavigatorScreenParams<ProfileStackParamList>;
};

export type StudyLogRouteParams = {
  /** yyyy-MM-dd */
  initialDate?: string;
  subject?: string;
  chapter?: string | null;
  topic?: string | null;
};

export type RootStackParamList = {
  Splash: undefined;
  Auth: undefined;
  Main: undefined;
  BannedAccount: undefined;
  PremiumUpgradeModal: undefined;
  QuoteDetailModal: { quoteId?: string; initialQuote?: Quote } | undefined;
  ShareModal: undefined;
  NotificationSettingsModal: undefined;
  StudyLog: StudyLogRouteParams | undefined;
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
