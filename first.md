# 🚀 ExamReady — Complete Cursor Prompts Guide
## React Native (Expo) + Supabase | Step-by-Step Build

---

# 📋 TABLE OF CONTENTS

1. [Phase 0 — Project Setup & Architecture](#phase-0)
2. [Phase 1 — Authentication & Onboarding](#phase-1)
3. [Phase 2 — Home Screen & Exam Countdown](#phase-2)
4. [Phase 3 — Study Planner (Daily/Weekly/Monthly)](#phase-3)
5. [Phase 4 — Focus Mode (Pomodoro Timer)](#phase-4)
6. [Phase 5 — Study Tracker & Logging](#phase-5)
7. [Phase 6 — Syllabus Tracker](#phase-6)
8. [Phase 7 — Analytics Dashboard](#phase-7)
9. [Phase 8 — Profile & Settings](#phase-8)
10. [Phase 9 — Motivational Features](#phase-9)
11. [Phase 10 — Mentor System](#phase-10)
12. [Phase 11 — Revision Scheduler (Spaced Repetition)](#phase-11)
13. [Phase 12 — Leaderboard & Gamification](#phase-12)
14. [Phase 13 — Premium & Subscription](#phase-13)
15. [Phase 14 — AI Timetable Generator](#phase-14)
16. [Phase 15 — Notifications & Reminders](#phase-15)
17. [Phase 16 — Admin Panel](#phase-16)
18. [Phase 17 — Ads Integration](#phase-17)
19. [Phase 18 — Cloud Backup & Sync](#phase-18)
20. [Phase 19 — PYQ (Previous Year Questions)](#phase-19)
21. [Phase 20 — Polish, Testing & Deployment](#phase-20)

---

<a name="phase-0"></a>
# ═══════════════════════════════════════════════
# PHASE 0 — PROJECT SETUP & ARCHITECTURE
# ═══════════════════════════════════════════════

## Prompt 0.1 — Initialize Project

```
Create a new React Native Expo project called "ExamReady" using TypeScript with the following setup:

1. Initialize with: npx create-expo-app ExamReady --template blank-typescript
2. Install these core dependencies:
   - @supabase/supabase-js
   - @react-navigation/native @react-navigation/bottom-tabs @react-navigation/native-stack
   - react-native-screens react-native-safe-area-context
   - @react-native-async-storage/async-storage
   - react-native-reanimated react-native-gesture-handler
   - expo-secure-store expo-notifications expo-linking
   - react-native-svg react-native-chart-kit
   - date-fns zustand react-native-mmkv
   - expo-haptics expo-av expo-image-picker
   - react-native-toast-message

3. Create this folder structure:
   src/
   ├── app/                    # Navigation & screens
   │   ├── (auth)/             # Auth screens
   │   ├── (tabs)/             # Main tab screens
   │   ├── (modals)/           # Modal screens
   │   └── _layout.tsx
   ├── components/             # Reusable components
   │   ├── ui/                 # Base UI (Button, Card, Input, etc.)
   │   ├── home/               # Home screen components
   │   ├── planner/            # Planner components
   │   ├── focus/              # Focus mode components
   │   ├── analytics/          # Chart/analytics components
   │   └── common/             # Shared components
   ├── lib/
   │   ├── supabase.ts         # Supabase client
   │   ├── constants.ts        # App constants
   │   └── utils.ts            # Utility functions
   ├── stores/                 # Zustand state management
   │   ├── authStore.ts
   │   ├── examStore.ts
   │   ├── taskStore.ts
   │   ├── focusStore.ts
   │   ├── settingsStore.ts
   │   └── subscriptionStore.ts
   ├── hooks/                  # Custom hooks
   ├── types/                  # TypeScript interfaces
   │   └── database.types.ts
   ├── services/               # API service layer
   │   ├── authService.ts
   │   ├── examService.ts
   │   ├── taskService.ts
   │   ├── focusService.ts
   │   ├── analyticsService.ts
   │   └── subscriptionService.ts
   ├── i18n/                   # Internationalization
   │   ├── en.json
   │   └── hi.json
   └── theme/
       ├── colors.ts
       ├── typography.ts
       └── spacing.ts

4. Set up the theme with these colors:
   - Primary: #6C63FF (Indigo)
   - Secondary: #FF6584 (Coral)
   - Success: #00C48C
   - Warning: #FFB800
   - Danger: #FF3D3D
   - Background: #F8F9FE (light), #0D0D1A (dark)
   - Card: #FFFFFF (light), #1A1A2E (dark)
   - Text: #1A1A2E (light), #F8F9FE (dark)

5. Create a ThemeProvider with light/dark mode support using React Context.
```

---

## Prompt 0.2 — Supabase Setup

```
Set up Supabase for ExamReady app:

1. Create src/lib/supabase.ts:
   - Initialize Supabase client with expo-secure-store for session persistence
   - Use AsyncStorage as fallback
   - Export typed supabase client
   - Add auto-refresh token logic

2. Create the complete database schema in Supabase SQL. Create a file called
   supabase/migrations/001_initial_schema.sql with these tables:

   -- PROFILES TABLE
   CREATE TABLE profiles (
     id UUID REFERENCES auth.users PRIMARY KEY,
     name TEXT NOT NULL,
     email TEXT,
     phone TEXT,
     avatar_url TEXT,
     city TEXT,
     state TEXT,
     education_level TEXT,
     language TEXT DEFAULT 'en' CHECK (language IN ('en', 'hi')),
     plan TEXT DEFAULT 'free' CHECK (plan IN ('free', 'premium', 'pro')),
     plan_expiry TIMESTAMPTZ,
     streak_count INTEGER DEFAULT 0,
     streak_last_date DATE,
     total_study_minutes INTEGER DEFAULT 0,
     daily_goal_hours NUMERIC(3,1) DEFAULT 4,
     preferred_study_time TEXT DEFAULT 'morning',
     role TEXT DEFAULT 'user' CHECK (role IN ('user', 'mentor', 'moderator', 'admin', 'super_admin')),
     theme TEXT DEFAULT 'light',
     notifications_enabled BOOLEAN DEFAULT true,
     reminder_time TIME DEFAULT '08:00',
     created_at TIMESTAMPTZ DEFAULT NOW(),
     updated_at TIMESTAMPTZ DEFAULT NOW()
   );

   -- EXAMS TABLE (master data, managed by admin)
   CREATE TABLE exams (
     id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
     name TEXT NOT NULL,
     name_hindi TEXT,
     category TEXT NOT NULL,
     conducting_body TEXT,
     exam_date TIMESTAMPTZ,
     date_status TEXT DEFAULT 'tentative' CHECK (date_status IN ('confirmed', 'tentative', 'postponed', 'cancelled')),
     mode TEXT CHECK (mode IN ('online', 'offline', 'hybrid')),
     total_marks INTEGER,
     duration_minutes INTEGER,
     negative_marking BOOLEAN DEFAULT false,
     negative_mark_value NUMERIC(3,2),
     official_website TEXT,
     registration_start TIMESTAMPTZ,
     registration_end TIMESTAMPTZ,
     admit_card_date TIMESTAMPTZ,
     result_date TIMESTAMPTZ,
     icon_url TEXT,
     color TEXT DEFAULT '#6C63FF',
     is_active BOOLEAN DEFAULT true,
     created_at TIMESTAMPTZ DEFAULT NOW()
   );

   -- USER_EXAMS (which exams a user is tracking)
   CREATE TABLE user_exams (
     id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
     user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
     exam_id UUID REFERENCES exams(id) ON DELETE CASCADE,
     target_score INTEGER,
     priority INTEGER DEFAULT 1,
     added_at TIMESTAMPTZ DEFAULT NOW(),
     UNIQUE(user_id, exam_id)
   );

   -- SUBJECTS (per exam)
   CREATE TABLE subjects (
     id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
     exam_id UUID REFERENCES exams(id) ON DELETE CASCADE,
     name TEXT NOT NULL,
     total_chapters INTEGER DEFAULT 0,
     color TEXT DEFAULT '#6C63FF',
     sort_order INTEGER DEFAULT 0
   );

   -- CHAPTERS (per subject)
   CREATE TABLE chapters (
     id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
     subject_id UUID REFERENCES subjects(id) ON DELETE CASCADE,
     name TEXT NOT NULL,
     weightage NUMERIC(4,1) DEFAULT 0,
     difficulty TEXT DEFAULT 'medium' CHECK (difficulty IN ('easy', 'medium', 'hard')),
     recommended_hours NUMERIC(4,1) DEFAULT 2,
     topics TEXT[] DEFAULT '{}',
     sort_order INTEGER DEFAULT 0
   );

   -- SYLLABUS_PROGRESS (user's chapter-level progress)
   CREATE TABLE syllabus_progress (
     id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
     user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
     chapter_id UUID REFERENCES chapters(id) ON DELETE CASCADE,
     exam_id UUID REFERENCES exams(id) ON DELETE CASCADE,
     status TEXT DEFAULT 'not_started' CHECK (status IN ('not_started', 'in_progress', 'completed', 'needs_revision')),
     notes TEXT,
     completed_at TIMESTAMPTZ,
     updated_at TIMESTAMPTZ DEFAULT NOW(),
     UNIQUE(user_id, chapter_id)
   );

   -- TASKS (daily study tasks)
   CREATE TABLE tasks (
     id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
     user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
     title TEXT NOT NULL,
     subject TEXT,
     chapter TEXT,
     topic TEXT,
     date DATE NOT NULL,
     duration_minutes INTEGER DEFAULT 60,
     priority TEXT DEFAULT 'medium' CHECK (priority IN ('high', 'medium', 'low')),
     completed BOOLEAN DEFAULT false,
     completed_at TIMESTAMPTZ,
     sort_order INTEGER DEFAULT 0,
     exam_id UUID REFERENCES exams(id),
     is_recurring BOOLEAN DEFAULT false,
     recurrence_pattern TEXT,
     notes TEXT,
     created_at TIMESTAMPTZ DEFAULT NOW()
   );

   -- STUDY_LOGS (actual study sessions logged)
   CREATE TABLE study_logs (
     id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
     user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
     date DATE NOT NULL DEFAULT CURRENT_DATE,
     subject TEXT NOT NULL,
     chapter TEXT,
     topic TEXT,
     duration_minutes INTEGER NOT NULL,
     quality_rating INTEGER CHECK (quality_rating BETWEEN 1 AND 5),
     notes TEXT,
     log_type TEXT DEFAULT 'manual' CHECK (log_type IN ('planned', 'manual', 'focus')),
     exam_id UUID REFERENCES exams(id),
     created_at TIMESTAMPTZ DEFAULT NOW()
   );

   -- FOCUS_SESSIONS
   CREATE TABLE focus_sessions (
     id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
     user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
     start_time TIMESTAMPTZ NOT NULL,
     end_time TIMESTAMPTZ,
     planned_minutes INTEGER NOT NULL,
     actual_minutes INTEGER DEFAULT 0,
     pause_count INTEGER DEFAULT 0,
     subject TEXT,
     chapter TEXT,
     focus_score INTEGER,
     sound TEXT,
     session_type TEXT DEFAULT 'pomodoro' CHECK (session_type IN ('pomodoro', 'custom', 'long', 'quick')),
     completed BOOLEAN DEFAULT false,
     created_at TIMESTAMPTZ DEFAULT NOW()
   );

   -- REVISION_SCHEDULE (spaced repetition)
   CREATE TABLE revision_schedule (
     id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
     user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
     chapter_id UUID REFERENCES chapters(id) ON DELETE CASCADE,
     exam_id UUID REFERENCES exams(id),
     subject TEXT NOT NULL,
     chapter_name TEXT NOT NULL,
     scheduled_date DATE NOT NULL,
     revision_number INTEGER NOT NULL CHECK (revision_number BETWEEN 1 AND 5),
     completed BOOLEAN DEFAULT false,
     completed_at TIMESTAMPTZ,
     created_at TIMESTAMPTZ DEFAULT NOW()
   );

   -- QUOTES (motivational)
   CREATE TABLE quotes (
     id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
     text_en TEXT NOT NULL,
     text_hi TEXT,
     author TEXT,
     category TEXT DEFAULT 'motivation',
     exam_tag TEXT,
     likes INTEGER DEFAULT 0,
     is_active BOOLEAN DEFAULT true
   );

   -- USER_SAVED_QUOTES
   CREATE TABLE user_saved_quotes (
     user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
     quote_id UUID REFERENCES quotes(id) ON DELETE CASCADE,
     saved_at TIMESTAMPTZ DEFAULT NOW(),
     PRIMARY KEY (user_id, quote_id)
   );

   -- MENTORS
   CREATE TABLE mentors (
     id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
     user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
     name TEXT NOT NULL,
     photo_url TEXT,
     bio TEXT,
     exam_cleared TEXT,
     rank TEXT,
     specialization TEXT[] DEFAULT '{}',
     verified BOOLEAN DEFAULT false,
     rating NUMERIC(2,1) DEFAULT 0,
     total_ratings INTEGER DEFAULT 0,
     followers_count INTEGER DEFAULT 0,
     total_earnings NUMERIC(10,2) DEFAULT 0,
     created_at TIMESTAMPTZ DEFAULT NOW()
   );

   -- MENTOR_CONTENT
   CREATE TABLE mentor_content (
     id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
     mentor_id UUID REFERENCES mentors(id) ON DELETE CASCADE,
     content_type TEXT CHECK (content_type IN ('tip', 'strategy', 'roadmap', 'quiz', 'story')),
     title TEXT NOT NULL,
     body TEXT NOT NULL,
     image_url TEXT,
     exam_tag TEXT,
     likes INTEGER DEFAULT 0,
     saves INTEGER DEFAULT 0,
     published BOOLEAN DEFAULT false,
     created_at TIMESTAMPTZ DEFAULT NOW()
   );

   -- MENTOR_FOLLOWERS
   CREATE TABLE mentor_followers (
     user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
     mentor_id UUID REFERENCES mentors(id) ON DELETE CASCADE,
     followed_at TIMESTAMPTZ DEFAULT NOW(),
     PRIMARY KEY (user_id, mentor_id)
   );

   -- LEADERBOARD
   CREATE TABLE leaderboard_entries (
     id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
     user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
     week_start DATE NOT NULL,
     study_minutes INTEGER DEFAULT 0,
     tasks_completed INTEGER DEFAULT 0,
     streak_days INTEGER DEFAULT 0,
     focus_sessions INTEGER DEFAULT 0,
     score INTEGER DEFAULT 0,
     UNIQUE(user_id, week_start)
   );

   -- SUBSCRIPTIONS
   CREATE TABLE subscriptions (
     id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
     user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
     plan TEXT NOT NULL CHECK (plan IN ('premium', 'pro')),
     amount NUMERIC(10,2) NOT NULL,
     currency TEXT DEFAULT 'INR',
     start_date TIMESTAMPTZ NOT NULL,
     end_date TIMESTAMPTZ NOT NULL,
     status TEXT DEFAULT 'active' CHECK (status IN ('active', 'expired', 'cancelled', 'pending')),
     payment_id TEXT,
     platform TEXT CHECK (platform IN ('android', 'ios', 'web')),
     auto_renew BOOLEAN DEFAULT false,
     created_at TIMESTAMPTZ DEFAULT NOW()
   );

   -- FEEDBACK
   CREATE TABLE feedback (
     id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
     user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
     feedback_type TEXT CHECK (feedback_type IN ('bug', 'feature', 'complaint', 'praise')),
     message TEXT NOT NULL,
     screenshot_url TEXT,
     status TEXT DEFAULT 'new' CHECK (status IN ('new', 'in_progress', 'resolved')),
     admin_response TEXT,
     created_at TIMESTAMPTZ DEFAULT NOW()
   );

   -- PYQ PAPERS
   CREATE TABLE pyq_papers (
     id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
     exam_id UUID REFERENCES exams(id) ON DELETE CASCADE,
     year INTEGER NOT NULL,
     shift TEXT,
     subject TEXT,
     pdf_url TEXT NOT NULL,
     uploaded_at TIMESTAMPTZ DEFAULT NOW()
   );

   -- STREAK_FREEZES
   CREATE TABLE streak_freezes (
     id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
     user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
     used_date DATE,
     is_used BOOLEAN DEFAULT false,
     source TEXT DEFAULT 'free' CHECK (source IN ('free', 'purchased', 'reward')),
     created_at TIMESTAMPTZ DEFAULT NOW()
   );

   -- ACHIEVEMENTS / BADGES
   CREATE TABLE achievements (
     id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
     name TEXT NOT NULL,
     description TEXT,
     icon TEXT,
     category TEXT,
     requirement_type TEXT,
     requirement_value INTEGER,
     sort_order INTEGER DEFAULT 0
   );

   CREATE TABLE user_achievements (
     user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
     achievement_id UUID REFERENCES achievements(id) ON DELETE CASCADE,
     earned_at TIMESTAMPTZ DEFAULT NOW(),
     PRIMARY KEY (user_id, achievement_id)
   );

3. Add Row Level Security (RLS) policies:
   - Users can only read/write their own data
   - Exams, quotes, achievements are publicly readable
   - Admin/super_admin can read/write everything
   - Mentor content is publicly readable when published

4. Create database functions:
   - update_streak(): auto-update streak on study log insert
   - calculate_leaderboard_score(): compute weekly scores
   - get_daily_stats(user_uuid): return today's summary
   - get_weekly_analytics(user_uuid): return weekly breakdown

5. Create database triggers:
   - on profiles insert: auto-grant 1 free streak freeze per month
   - on study_logs insert: update profiles.total_study_minutes
   - on tasks update (completed): log to study_logs automatically
```

---

## Prompt 0.3 — Navigation Setup

```
Set up React Navigation for ExamReady with this structure:

1. Root Navigator (Native Stack):
   - AuthStack (when not logged in)
   - MainTabs (when logged in)
   - Modals (overlays from anywhere)

2. AuthStack (Native Stack):
   - SplashScreen
   - OnboardingScreen (3 slides)
   - LoginScreen (Phone OTP + Google)
   - OTPVerificationScreen
   - ProfileSetupScreen
   - ExamSelectionScreen
   - StudyPreferenceScreen

3. MainTabs (Bottom Tab Navigator with 5 tabs):
   - HomeTab → HomeStack
     - HomeScreen
     - ExamDetailScreen
     - AddExamScreen
   - PlannerTab → PlannerStack
     - PlannerScreen (Daily/Weekly/Monthly views)
     - AddTaskScreen
     - TaskDetailScreen
     - AIPlannerScreen (Premium)
   - FocusTab → FocusStack (center tab, bigger icon)
     - FocusSetupScreen
     - ActiveFocusScreen
     - BreakScreen
     - SessionSummaryScreen
   - AnalyticsTab → AnalyticsStack
     - AnalyticsOverviewScreen
     - SubjectBreakdownScreen
     - FocusAnalyticsScreen (Premium)
     - SubjectHealthScreen (Premium)
   - ProfileTab → ProfileStack
     - ProfileScreen
     - EditProfileScreen
     - MyExamsScreen
     - SyllabusTrackerScreen
     - RevisionScheduleScreen (Premium)
     - AchievementsScreen
     - LeaderboardScreen
     - MentorListScreen
     - MentorDetailScreen
     - PYQScreen
     - SettingsScreen
     - SubscriptionScreen
     - FeedbackScreen

4. Modal Stack (presented modally from anywhere):
   - PremiumUpgradeModal
   - QuoteDetailModal
   - ShareModal
   - NotificationSettingsModal

5. Custom bottom tab bar:
   - 5 tabs with icons from lucide-react-native or expo-vector-icons
   - Center tab (Focus) should be elevated/larger with a gradient background
   - Show badge on Analytics tab if there are unread insights
   - Active tab: filled icon + primary color
   - Inactive tab: outline icon + grey
   - Haptic feedback on tab press
   - Tab labels: Home, Planner, Focus, Stats, Profile

6. Create a useAuth hook that:
   - Listens to Supabase auth state changes
   - Redirects to AuthStack or MainTabs accordingly
   - Stores session in secure storage
   - Auto-refreshes expired tokens
```

---

## Prompt 0.4 — TypeScript Types & State Management

```
Create complete TypeScript types and Zustand stores for ExamReady:

1. src/types/database.types.ts — Define interfaces for every table:
   - Profile, Exam, UserExam, Subject, Chapter
   - SyllabusProgress, Task, StudyLog, FocusSession
   - RevisionSchedule, Quote, Mentor, MentorContent
   - LeaderboardEntry, Subscription, Feedback, PYQPaper
   - Achievement, UserAchievement, StreakFreeze

2. Zustand Stores:

   a) authStore.ts:
      - user: Profile | null
      - session: Session | null
      - isLoading: boolean
      - login(), logout(), updateProfile(), refreshSession()

   b) examStore.ts:
      - userExams: UserExam[] (with joined exam data)
      - allExams: Exam[] (master list)
      - selectedExam: Exam | null
      - fetchUserExams(), addExam(), removeExam(), fetchAllExams()

   c) taskStore.ts:
      - todayTasks: Task[]
      - weekTasks: Map<string, Task[]>
      - fetchTasks(date), addTask(), updateTask(), toggleComplete(), deleteTask(), reorderTasks()

   d) focusStore.ts:
      - activeSession: FocusSession | null
      - sessionHistory: FocusSession[]
      - isRunning: boolean
      - elapsedSeconds: number
      - startSession(), pauseSession(), resumeSession(), endSession(), fetchHistory()

   e) studyLogStore.ts:
      - todayLogs: StudyLog[]
      - weeklyStats: WeeklyStats
      - logStudy(), fetchLogs(), getSubjectBreakdown()

   f) settingsStore.ts:
      - theme: 'light' | 'dark'
      - language: 'en' | 'hi'
      - notificationsEnabled: boolean
      - reminderTime: string
      - toggleTheme(), setLanguage(), updateSettings()

   g) subscriptionStore.ts:
      - currentPlan: 'free' | 'premium' | 'pro'
      - subscription: Subscription | null
      - isPremium: boolean (computed)
      - checkSubscription(), subscribe(), cancelSubscription()

3. Each store should:
   - Use immer middleware for immutable updates
   - Use persist middleware with MMKV for offline support
   - Have proper error handling with try/catch
   - Return loading states for async operations
```

---

<a name="phase-1"></a>
# ═══════════════════════════════════════════════
# PHASE 1 — AUTHENTICATION & ONBOARDING
# ═══════════════════════════════════════════════

## Prompt 1.1 — Splash Screen

```
Create SplashScreen for ExamReady:

1. Full-screen gradient background (primary → secondary diagonal)
2. App logo centered (use a placeholder Text component with app name "ExamReady" in bold white, 36px)
3. Tagline below: "Har Exam Ki Taiyari, Ek App Se" in white, 14px
4. Animated loading indicator at bottom (3 pulsing dots)
5. Use react-native-reanimated for:
   - Logo fade-in + scale-up animation (0.5s)
   - Tagline slide-up animation (delayed 0.3s)
6. After 2 seconds, check auth state:
   - If logged in → navigate to MainTabs
   - If first time → navigate to Onboarding
   - If returning user (not logged in) → navigate to Login
7. Store "has_seen_onboarding" flag in AsyncStorage
```

---

## Prompt 1.2 — Onboarding Screens

```
Create OnboardingScreen with 3 swipeable slides:

1. Use a FlatList with horizontal paging (snap to each slide)
2. Slides data:
   Slide 1:
   - Illustration: A large countdown timer icon (SVG or emoji 📅)
   - Title: "Track Every Exam"
   - Subtitle: "Add your exams and see live countdowns. Never miss a date!"

   Slide 2:
   - Illustration: Calendar/planner icon (📝)
   - Title: "Smart Study Planning"
   - Subtitle: "Create your daily study schedule. AI generates plans for you!"

   Slide 3:
   - Illustration: Chart/trophy icon (🏆)
   - Title: "Crush Your Goals"
   - Subtitle: "Track progress, build streaks, and top the leaderboard!"

3. Bottom section:
   - Dot pagination indicator (3 dots, active = primary color filled)
   - "Next" button for slides 1 & 2
   - "Get Started" button on slide 3 (larger, gradient background)
   - "Skip" text button in top-right corner

4. Animations:
   - Each slide content fades in when active
   - Illustrations have subtle floating animation (translateY oscillation)

5. On "Get Started" → navigate to LoginScreen
6. Set has_seen_onboarding = true in AsyncStorage
7. Support Hindi/English based on device locale (use i18n)
```

---

## Prompt 1.3 — Login Screen

```
Create LoginScreen for ExamReady:

1. Design:
   - Top section: App logo + "Welcome to ExamReady" heading
   - Subtext: "Start your exam preparation journey"

2. Phone + OTP Login (Primary method):
   - Country code picker (default +91 India)
   - Phone number input with validation (10 digits)
   - "Send OTP" button (primary gradient)
   - On press: call Supabase auth.signInWithOtp({ phone })
   - Navigate to OTPVerificationScreen with phone number

3. Google Sign-In (Secondary):
   - "Continue with Google" button (white bg, Google logo, grey border)
   - Use expo-auth-session with Supabase Google OAuth
   - On success: check if profile exists → if not, go to ProfileSetup

4. Skip option:
   - "Skip for now" text link at bottom
   - Creates anonymous/guest session with limited features
   - Show tooltip: "Some features require login"

5. Bottom:
   - "By continuing, you agree to our Terms & Privacy Policy" (links)

6. Error handling:
   - Show toast for invalid phone
   - Rate limit: disable button for 60s after OTP sent
   - Network error handling
```

---

## Prompt 1.4 — OTP Verification Screen

```
Create OTPVerificationScreen:

1. Header: "Enter OTP" + "We sent a 6-digit code to +91 XXXXXXXX"
2. 6-digit OTP input:
   - Use 6 individual TextInput boxes in a row
   - Auto-focus first box
   - Auto-advance to next box on input
   - Auto-submit when all 6 digits entered
   - Support paste (split pasted text into boxes)
   - Backspace moves to previous box

3. Verify button below (disabled until 6 digits entered)
4. Resend section:
   - "Didn't receive code?"
   - Countdown timer: "Resend in 00:30"
   - "Resend OTP" button (enabled after countdown)
   - Max 3 resend attempts

5. On verify:
   - Call supabase.auth.verifyOtp({ phone, token, type: 'sms' })
   - If new user (no profile) → navigate to ProfileSetupScreen
   - If existing user → navigate to MainTabs
   - Show error toast if OTP invalid

6. Back button to go back to LoginScreen
7. Keyboard: numeric keypad, auto-focus on mount
```

---

## Prompt 1.5 — Profile Setup Screen

```
Create ProfileSetupScreen (shown only on first login):

1. Progress indicator at top (Step 1 of 3)
2. Title: "Set Up Your Profile"
3. Form fields:
   - Profile photo: circular avatar with camera icon overlay
     - Tap to pick from gallery (expo-image-picker)
     - Upload to Supabase Storage bucket 'avatars'
   - Full Name (required, TextInput)
   - Education Level (dropdown/picker):
     - 10th Class, 12th Class, Undergraduate, Graduate, Post Graduate, Working Professional
   - City (TextInput with autocomplete from Indian cities list)
   - State (dropdown of Indian states)

4. Language preference:
   - Two toggle pills: "English" | "हिंदी"
   - Changes app language immediately

5. "Continue" button at bottom
6. Save to Supabase profiles table using upsert
7. Validation: Name is required, min 2 characters
8. Navigate to ExamSelectionScreen on success
```

---

## Prompt 1.6 — Exam Selection Screen

```
Create ExamSelectionScreen (Step 2 of 3):

1. Title: "Which exams are you preparing for?"
2. Subtitle: "Select up to 3 exams"

3. Exam categories as horizontal scrollable chips:
   - All, Engineering, Medical, Government, MBA, Tech/PG, Board Exams

4. Exam list below (filtered by selected category):
   - Each exam shown as a selectable card:
     - Exam name (English + Hindi)
     - Conducting body (NTA, UPSC, etc.)
     - Exam date (if known) or "Date TBA"
     - Category badge
     - Checkbox/selected state (primary border + checkmark)
   - Fetch exams from Supabase 'exams' table
   - Search bar at top to filter by name

5. Selected exams shown as chips at bottom (removable with X)
6. Free users: max 3 exams (show "Upgrade for unlimited" after 3)
7. "Continue" button (disabled if no exam selected)

8. On continue:
   - Insert selected exams into user_exams table
   - If exam date is empty, show date picker to set custom date
   - Navigate to StudyPreferenceScreen
```

---

## Prompt 1.7 — Study Preference Screen

```
Create StudyPreferenceScreen (Step 3 of 3):

1. Title: "Your Study Preferences"
2. Subtitle: "Help us personalize your experience"

3. Daily study hours:
   - Slider component (2 to 12 hours, step 0.5)
   - Show selected value: "6 hours per day"
   - Different values for weekday vs weekend (two sliders)

4. Preferred study time:
   - 4 selectable cards in 2x2 grid:
     - 🌅 Morning (6 AM - 12 PM)
     - ☀️ Afternoon (12 PM - 5 PM)
     - 🌆 Evening (5 PM - 9 PM)
     - 🌙 Night (9 PM - 2 AM)
   - Allow multiple selection

5. Strong subjects (multi-select pills based on selected exams' subjects):
   - "Select subjects you're confident in"
   - Show subjects from selected exams

6. Weak subjects (multi-select):
   - "Select subjects that need more focus"

7. "Start My Journey 🚀" button (large, gradient, animated)

8. On submit:
   - Update profile with preferences
   - Navigate to MainTabs (Home screen)
   - Show confetti animation or welcome toast
   - Trigger first daily notification schedule
```

---

<a name="phase-2"></a>
# ═══════════════════════════════════════════════
# PHASE 2 — HOME SCREEN & EXAM COUNTDOWN
# ═══════════════════════════════════════════════

## Prompt 2.1 — Home Screen Layout

```
Create HomeScreen as the main landing screen with a scrollable layout:

1. Top bar:
   - Left: "Hello, {userName}!" with small greeting based on time of day
   - Right: Notification bell icon (with badge count) + settings gear icon
   - Greeting logic: Good Morning (5-12), Good Afternoon (12-17), Good Evening (17-21), Study Time (21-5)

2. Scrollable content (ScrollView with RefreshControl):

   Section 1: Exam Countdown Cards (horizontal FlatList)
   - Swipeable cards showing each tracked exam
   - Card component (create as ExamCountdownCard):
     - Exam name (bold, 16px)
     - Days remaining (huge text, 48px, bold)
     - "days left" subtitle
     - Live ticker: HH:MM:SS (updates every second)
     - Exam date formatted (DD MMM YYYY)
     - Color-coded urgency border:
       Green (#00C48C): 90+ days
       Yellow (#FFB800): 30-90 days
       Orange (#FF8C00): 7-30 days
       Red (#FF3D3D): <7 days (add pulse animation)
     - "Start Studying" CTA button
   - "+" card at end to add new exam
   - Card height: 180px, width: screen_width - 60px

   Section 2: Today's Tasks (TodayTasksWidget)
   - Section header: "Today's Plan" + "See All" link
   - Progress bar: "3/7 tasks done — 43%"
   - List of top 5 tasks:
     - Checkbox + Subject (color dot) + Title + Duration
     - Tap checkbox to mark complete (with haptic + strikethrough animation)
   - "Add Task" button at bottom
   - Pull from tasks table where date = today

   Section 3: Study Streak Widget (StudyStreakWidget)
   - 🔥 emoji + streak count + "day streak!"
   - 7-day mini calendar (Mon-Sun) with green/grey dots
   - "Best streak: X days" subtitle
   - If streak at risk: warning badge "Study today to keep your streak!"

   Section 4: Quick Stats (QuickStatsWidget)
   - 2x2 grid of stat cards:
     - Today's Study Time (with live counter if in focus mode)
     - This Week's Hours
     - Most Studied Subject
     - Tasks Completed Today
   - Each card: icon + value + label, subtle gradient background

   Section 5: Daily Quote (DailyQuoteCard)
   - Motivational quote in a styled card
   - Author name below
   - Share button (WhatsApp/Instagram icons)
   - Save/heart button
   - Fetch random quote from quotes table (change daily)

   Section 6: Mentor Tips (if available)
   - "Tips from Toppers" header
   - Horizontal scroll of mentor tip cards (2-3 items)
   - Each card: mentor photo + name + tip preview + "Read More"

3. Floating Action Button (bottom right):
   - "+" icon, primary gradient
   - On press: show speed dial (Add Task, Start Focus, Log Study)

4. Pull-to-refresh: refetch all data
5. Loading skeletons while data loads
```

---

## Prompt 2.2 — Exam Countdown Detail Screen

```
Create ExamDetailScreen showing full exam information:

1. Header:
   - Back button
   - Exam name as title
   - Share button (share countdown to WhatsApp)

2. Full Countdown Display:
   - Large circular countdown showing days
   - Below: Months | Days | Hours | Minutes | Seconds (live ticking)
   - Use useEffect with setInterval(1000ms)
   - Background: subtle gradient matching exam color

3. Exam Information Panel (expandable sections):
   Section: "Exam Details"
   - Conducting Body
   - Mode (Online/Offline/Hybrid)
   - Total Marks
   - Duration
   - Negative Marking (Yes/No + value)
   - Number of Questions

   Section: "Important Dates" (timeline view)
   - Registration Start → Registration End → Admit Card → Exam Date → Result Date
   - Visual timeline with dots and lines
   - Completed dates in green, upcoming in blue, current in orange

   Section: "Quick Links"
   - Official Website (open in browser)
   - Previous Year Papers
   - Recommended Books

4. Custom Reminders:
   - Toggle switches for: 30 days, 15 days, 7 days, 3 days, 1 day before
   - Schedule local notifications using expo-notifications

5. Action Buttons at bottom:
   - "Start Studying" (primary, full width)
   - "View Syllabus" (outlined)
   - "Remove Exam" (text, red, with confirmation dialog)

6. Share feature:
   - Generate text: "Only {X} days left for {ExamName}! 💪 #ExamReady"
   - Share via react-native Share API
```

---

## Prompt 2.3 — Add Exam Screen

```
Create AddExamScreen for users to add new exams:

1. Search bar at top with auto-suggest from exams database
2. Category filter tabs (horizontal scroll): All, Engineering, Medical, Govt, MBA, etc.

3. Exam list:
   - Fetch from Supabase exams table
   - Show: name, conducting body, date (if available), category badge
   - Tap to select → show confirmation bottom sheet

4. Confirmation bottom sheet:
   - Exam name + details
   - Exam date (auto-filled or date picker if not set)
   - Target score (optional number input)
   - Priority selector (1-5 stars)
   - "Add Exam" confirm button

5. Custom exam option:
   - "Can't find your exam?" link at bottom
   - Opens form: Custom exam name, date picker, category dropdown
   - Saves as custom user_exam entry

6. Validation:
   - Free users: max 3 exams (show upgrade prompt)
   - No duplicate exams
   - Date must be in the future

7. On success: navigate back to Home, show success toast, refresh countdown cards
```

---

<a name="phase-3"></a>
# ═══════════════════════════════════════════════
# PHASE 3 — STUDY PLANNER
# ═══════════════════════════════════════════════

## Prompt 3.1 — Planner Screen with Tab Views

```
Create PlannerScreen with 3 view modes (Daily, Weekly, Monthly):

1. Top section:
   - Date display: "Monday, 14 April 2026"
   - Left/Right arrows to navigate days/weeks/months
   - "Today" button to jump back to current date

2. View mode toggle (3 pills): Daily | Weekly | Monthly

3. DAILY VIEW:
   - Hour-by-hour timeline from 6 AM to 12 AM
   - Each hour slot: thin line separator + time label on left
   - Tasks shown as colored blocks on the timeline:
     - Block height proportional to duration
     - Subject color on left border
     - Task title + duration text inside block
     - Tap to edit, long press to drag-rearrange
   - Empty slots are tappable ("+ Add task at 10:00 AM")
   - Current time indicator (red horizontal line + dot)

4. WEEKLY VIEW:
   - 7-column grid (Mon-Sun)
   - Each column shows:
     - Day name + date number
     - Total tasks count badge
     - Color-coded task dots/bars stacked vertically
     - Total hours planned that day
   - Tap any day to switch to Daily View for that day
   - "Copy Last Week" button (duplicates all tasks from previous week)
   - Active day highlighted with primary color border

5. MONTHLY VIEW:
   - Standard calendar grid
   - Each day cell shows:
     - Day number
     - Study hours color intensity (heatmap style):
       0 hrs = grey, 1-2 hrs = light green, 3-5 = medium, 6+ = dark green
     - Small dots for task count (max 3 dots)
   - Exam dates marked with special icon (🎯)
   - Tap day to switch to Daily View

6. Floating "+" button to add new task
7. Pull-to-refresh on all views
8. Empty state: illustration + "No tasks yet. Start planning!" + "Add Task" button
```

---

## Prompt 3.2 — Add/Edit Task Screen

```
Create AddTaskScreen (also used for editing):

1. If editing, pre-populate all fields from the task object passed via navigation params

2. Form fields:
   a) Task Title (required):
      - TextInput, placeholder: "e.g., Practice Newton's Laws problems"
      - Max 100 characters

   b) Subject (required):
      - Dropdown populated from user's exam subjects
      - Each option shows subject color dot + name
      - "Other" option for custom subject

   c) Chapter/Topic (optional):
      - Cascading dropdown: select subject → shows chapters → shows topics
      - Pull from chapters table based on selected exam's syllabus

   d) Date:
      - Date picker, default = today
      - Quick options: "Today", "Tomorrow", "Pick Date"

   e) Start Time:
      - Time picker (30-min intervals)
      - Default: next available slot

   f) Duration:
      - Horizontal scroll picker: 15m, 30m, 45m, 1h, 1.5h, 2h, 2.5h, 3h, Custom
      - Or TextInput for custom minutes

   g) Priority:
      - 3 toggleable pills: 🔴 High | 🟡 Medium | 🟢 Low
      - Default: Medium

   h) Exam (if tracking multiple):
      - Dropdown of user's exams

   i) Notes (optional):
      - TextInput, multiline, placeholder: "Any additional notes..."

   j) Recurring (Premium):
      - Toggle: "Repeat this task"
      - Options: Daily, Weekdays, Weekly, Custom days
      - Show premium lock if free user

3. Bottom buttons:
   - "Save Task" (primary)
   - "Delete Task" (red, only in edit mode, with confirmation)

4. Validation:
   - Title required
   - Subject required
   - Free users: max 7 tasks per day (show count "5/7 tasks")
   - Premium: unlimited

5. On save:
   - Upsert to Supabase tasks table
   - Refresh task list
   - Show success toast
   - Navigate back
```

---

## Prompt 3.3 — Task Detail & Management

```
Create task management features:

1. TaskCard component (reusable):
   - Left: colored circle checkbox (subject color)
   - Center: title (bold) + subject • duration + priority indicator
   - Right: time display (e.g., "10:00 AM")
   - Swipe right: mark complete (green reveal)
   - Swipe left: delete (red reveal)
   - On check: strikethrough animation + haptic + confetti micro-animation
   - Completed tasks move to bottom of list with reduced opacity

2. Task completion logic:
   - On toggle complete:
     - Update task.completed = true + completed_at in Supabase
     - Auto-create study_log entry with the task's subject/duration
     - Update user's total_study_minutes
     - Check streak: if first task today, update streak
     - Check achievements (e.g., "Complete 10 tasks" badge)
     - Show interstitial ad every 5th completion (free users only)

3. Task reordering:
   - Long press to activate drag mode
   - Use react-native-gesture-handler DragList
   - Save new sort_order to Supabase

4. Bulk actions (via long press selection):
   - Select multiple tasks with checkboxes
   - Bottom bar: "Complete All" | "Delete" | "Move to Date"

5. Task filters (horizontal chips below date):
   - All | Incomplete | Completed | High Priority
```

---

<a name="phase-4"></a>
# ═══════════════════════════════════════════════
# PHASE 4 — FOCUS MODE (POMODORO TIMER)
# ═══════════════════════════════════════════════

## Prompt 4.1 — Focus Setup Screen

```
Create FocusSetupScreen where users configure their focus session:

1. Title: "Ready to Focus? ⏱️"

2. Timer Mode Selection (4 cards in 2x2 grid):
   - 🍅 Pomodoro: 25 min study + 5 min break
   - ⚡ Quick Review: 15 min study + 3 min break
   - 📚 Deep Focus: 50 min study + 10 min break
   - ⚙️ Custom: User sets study + break time
   - Selected card: primary border + checkmark

3. For Custom mode, show:
   - Study duration slider: 10-120 minutes (step 5)
   - Break duration slider: 1-30 minutes (step 1)

4. Number of sessions:
   - Stepper: 1 to 8 sessions
   - Show total time: "Total: 2h 30m (including breaks)"

5. Subject Selection (required):
   - Horizontal scrollable pills from user's subjects
   - "Other" option with custom input

6. Chapter/Topic (optional):
   - TextInput for what you'll study

7. Ambient Sound Preview:
   - Horizontal scroll of sound cards with play/preview button:
     - 🌧️ Rain (free)
     - ☕ Coffee Shop (free)
     - 📚 Library Silence (free — just disables)
     - 🎵 Lo-fi Music (premium 🔒)
     - 🌊 Ocean Waves (premium 🔒)
     - 🌿 Nature (premium 🔒)
     - 🔔 Temple Bells (premium 🔒)
     - 🧠 Binaural Beats (premium 🔒)
   - Locked sounds show lock icon + "Premium" badge
   - Use expo-av for sound playback

8. "Start Focus Session" button (large, gradient, with animation)
9. On press: create focus_session in Supabase + navigate to ActiveFocusScreen
```

---

## Prompt 4.2 — Active Focus Session Screen

```
Create ActiveFocusScreen — the main timer running screen:

1. Full-screen immersive design:
   - Dark background (or user's theme)
   - Minimal UI to reduce distraction

2. Circular Timer (center):
   - Large circular progress ring (animated)
   - Time remaining in center: "18:45" (large, bold, white)
   - Session label below: "Session 2 of 4"
   - Subject + topic display below

3. Progress Ring:
   - Stroke width: 8px
   - Track color: rgba(white, 0.1)
   - Progress color: gradient (primary → secondary)
   - Animate smoothly using react-native-reanimated
   - Full = session duration, depletes as time passes

4. Controls (bottom section):
   - Pause/Resume button (large, center)
     - Tap to pause: icon changes to play, timer stops, increment pauseCount
     - Show "Paused" text and subtle pulsing animation
   - End Session button (smaller, red outline)
     - Confirmation dialog: "End session early? You've studied 12 minutes."
     - Options: "Continue" | "End Session"

5. Sound control:
   - Small speaker icon (top right) with volume slider
   - Tap to mute/unmute ambient sound
   - Sound plays continuously using expo-av Audio

6. Session progress dots:
   - Bottom: dots showing completed sessions vs remaining
   - ● ● ○ ○ (2 done, 2 remaining)

7. Timer Logic:
   - Use useRef for interval, store startTime
   - Background timer: keep running when app backgrounded (expo-task-manager if needed)
   - On complete: vibrate (expo-haptics) + play completion sound
   - Auto-transition to BreakScreen

8. Lock screen: disable back button during active session (show confirmation)

9. When timer completes:
   - Play celebration sound
   - Navigate to BreakScreen (if more sessions remain)
   - Navigate to SessionSummaryScreen (if last session)
```

---

## Prompt 4.3 — Break Screen

```
Create BreakScreen shown between focus sessions:

1. Header: "Take a Break! 🧘" + break timer countdown

2. Break Timer:
   - Circular progress (different color — green/teal)
   - Time remaining
   - Auto-starts when screen opens

3. Break Activity Suggestions (random, rotating):
   - "💪 Do some stretches"
   - "👀 Look at something 20 feet away for 20 seconds (20-20-20 rule)"
   - "💧 Drink some water"
   - "🚶 Take a short walk"
   - "🧘 Take 5 deep breaths"
   - Show one suggestion with a cute illustration/icon

4. Quick Quiz (optional, fun):
   - "Want a brain teaser while you rest?"
   - Show a simple GK/trivia question
   - Not graded, just for fun

5. "Skip Break" button (small, outlined)
6. When break ends:
   - Play gentle notification sound
   - Auto-navigate to next ActiveFocusScreen session
   - Or show "Ready for next session?" prompt
```

---

## Prompt 4.4 — Session Summary Screen

```
Create SessionSummaryScreen shown after all focus sessions complete:

1. Header: "Great Focus Session! 🎉" with confetti animation

2. Session Stats Card:
   - Total Study Time: "1 hour 40 minutes"
   - Sessions Completed: "4/4"
   - Total Pauses: "2"
   - Focus Score: 85/100 (calculated: 100 - (pauses * 5) - (early_end_penalty))
     Display as circular progress with color:
     90-100: 🟢 Excellent
     70-89: 🟡 Good
     50-69: 🟠 Fair
     <50: 🔴 Needs Improvement

3. Subject & Topic logged:
   - "Physics — Newton's Laws of Motion"

4. Rate Your Focus:
   - "How focused were you?" 
   - 5-star rating (tap to rate)

5. Today's Total:
   - "You've studied 3h 20m today" (cumulative)
   - Progress bar toward daily goal

6. Streak update:
   - If this contributed to today's study goal: "🔥 Streak: 15 days!"

7. Actions:
   - "Start Another Session" button
   - "Go to Home" button
   - "Share Progress" (generate shareable card image)

8. Ad placement (free users):
   - Rewarded video: "Watch a short video to see detailed focus analytics"

9. On screen load:
   - Update focus_session in Supabase with end_time, actual_minutes, focus_score
   - Create study_log entry
   - Update profile total_study_minutes
   - Check and update streak
   - Update leaderboard entry
```

---

<a name="phase-5"></a>
# ═══════════════════════════════════════════════
# PHASE 5 — STUDY TRACKER & LOGGING
# ═══════════════════════════════════════════════

## Prompt 5.1 — Manual Study Log Entry

```
Create a StudyLogModal/Screen for manually logging study time:

1. Accessible from: FAB on Home, "+" on analytics, after task completion

2. Form:
   a) Date: picker (default today, can select up to 3 days back)
   b) Subject: dropdown from user's exam subjects
   c) Chapter: cascading from subject
   d) Topic: text input (optional)
   e) Duration:
      - Quick select buttons: 30m, 1h, 1.5h, 2h, 3h
      - Or custom: hours picker (0-12) + minutes picker (0-55, step 5)
   f) Quality Rating:
      - "How well did you understand?"
      - 5 star rating with labels:
        1⭐ = Didn't understand
        2⭐ = Partially understood
        3⭐ = Average
        4⭐ = Good understanding
        5⭐ = Mastered it
   g) Notes: multiline text (optional, "Key learnings, doubts, etc.")

3. "Log Study Session" button
4. On save:
   - Insert into study_logs table
   - Update profile.total_study_minutes
   - Check streak status
   - Update today's stats
   - Show success animation + toast

5. Recent logs section below form:
   - "Today's Study Log" header
   - List of today's logged sessions:
     - Subject color dot + subject name + chapter
     - Duration + quality stars
     - Tap to edit, swipe to delete
```

---

<a name="phase-6"></a>
# ═══════════════════════════════════════════════
# PHASE 6 — SYLLABUS TRACKER
# ═══════════════════════════════════════════════

## Prompt 6.1 — Syllabus Tracker Screen

```
Create SyllabusTrackerScreen for tracking exam syllabus completion:

1. If user has multiple exams, show exam selector at top (horizontal tabs)

2. Overall Progress Section:
   - Large circular progress: "47% Complete"
   - Subject-wise mini progress bars below

3. Subject List (expandable accordion):
   For each subject:
   - Subject name + color indicator
   - Progress: "8/15 chapters done"
   - Mini progress bar
   - Tap to expand → show chapters

4. Chapter List (inside expanded subject):
   For each chapter:
   - Chapter name
   - Status indicator (colored dot + text):
     ⚪ Not Started
     🟡 In Progress
     🟢 Completed
     🟠 Needs Revision
   - Tap to cycle status: Not Started → In Progress → Completed → Needs Revision
   - On status change to "Completed":
     - Set completed_at timestamp
     - If Premium: auto-generate revision schedule (5 revisions at Day 1, 3, 7, 15, 30)
   - Expandable to show topics as checkboxes (if topics exist)

   - Premium features per chapter (show lock for free):
     - Weightage percentage badge (e.g., "8% of paper")
     - Difficulty badge (Easy/Medium/Hard)
     - Recommended hours
     - Personal notes (add/edit)
     - Video resource links

5. Filters (horizontal chips):
   - All | Not Started | In Progress | Completed | Needs Revision
   - Premium: High Weightage | Difficult Chapters

6. Free user limits:
   - Can track 1 exam's syllabus only
   - Show "Track more exams' syllabus with Premium" banner

7. Data: 
   - Pull subjects + chapters from Supabase (exams → subjects → chapters)
   - Pull progress from syllabus_progress table
   - Upsert progress on status change
```

---

<a name="phase-7"></a>
# ═══════════════════════════════════════════════
# PHASE 7 — ANALYTICS DASHBOARD
# ═══════════════════════════════════════════════

## Prompt 7.1 — Analytics Overview Screen

```
Create AnalyticsOverviewScreen with study analytics:

1. Time Range Selector (top):
   - Tabs: Today | This Week | This Month | All Time
   - Changes all charts/stats below

2. Study Time Summary Card:
   - Total hours studied in selected range
   - Comparison: "+2.5 hrs vs last week" (with green/red arrow)
   - Daily average

3. Study Time Chart (Line/Bar):
   - X-axis: days of week (or dates for month)
   - Y-axis: hours studied
   - Daily target line (dashed horizontal line)
   - Use react-native-chart-kit or victory-native
   - Color: primary gradient fill

4. Subject Distribution (Pie Chart):
   - Pie chart with each subject as a slice
   - Colors matching subject colors
   - Legend below with hours per subject
   - Tap slice for details

5. Quick Stats Grid (2x2):
   - Total Sessions: count of focus sessions
   - Average Focus Score: average of all session scores
   - Best Day: "Tuesday — 6.5 hrs"
   - Current Streak: "🔥 15 days"

6. Weekly Trend (simple):
   - "You studied 23% more this week!" (or less)
   - Sparkline mini chart

7. Premium Analytics (show locked cards for free users):
   - "Hour-by-Hour Heatmap" → lock icon + "Unlock with Premium"
   - "Focus Analytics" → lock
   - "Subject Health Report" → lock
   - "Predictions" → lock
   - Tap locked card → show Premium upgrade modal

8. Data fetching:
   - Use Supabase queries with aggregations
   - study_logs grouped by date, subject
   - focus_sessions aggregated
   - Cache results in Zustand store
```

---

## Prompt 7.2 — Premium Analytics Screens

```
Create premium-only analytics screens (check subscription before rendering):

1. FocusAnalyticsScreen:
   - Average session duration (trend line)
   - Focus score over time (line chart)
   - Best focus time of day (bar chart by hour)
   - Distraction analysis: average pauses per session
   - Deep work ratio: uninterrupted time vs total time

2. SubjectHealthScreen:
   For each subject, calculate and display:
   - Time invested (hours)
   - Syllabus completion (%)
   - Average quality rating
   - Revision frequency (how often revised)
   - Overall health grade: A/B/C/D/F
   - Show as report cards in a grid
   - Color-coded: A=green, B=blue, C=yellow, D=orange, F=red
   - Recommendation text: "Physics needs 3 more hours this week"
   - Warning: "Chemistry hasn't been studied in 5 days!"

3. PredictionsScreen:
   - "At your current pace..."
   - Syllabus completion prediction date (calculate from progress rate)
   - Required daily hours to finish before exam
   - Risk meter: Low / Medium / High
   - Visual: progress trajectory line vs ideal trajectory
   - If behind: "You need to increase daily study by 1.5 hours"
   - If ahead: "Great pace! You'll finish 10 days early"

4. ExportReportScreen:
   - Generate weekly/monthly PDF report
   - Include: study time chart, subject breakdown, streaks, recommendations
   - "Email Report" to self or parents
   - "Share as Image" for social media
   - Free users: "Upgrade to export reports"

5. Gate all these screens:
   - Check subscriptionStore.isPremium
   - If false: show blurred preview + overlay with upgrade button
```

---

<a name="phase-8"></a>
# ═══════════════════════════════════════════════
# PHASE 8 — PROFILE & SETTINGS
# ═══════════════════════════════════════════════

## Prompt 8.1 — Profile Screen

```
Create ProfileScreen as the main profile hub:

1. Profile Header:
   - Avatar (circular, 80px) with edit icon overlay
   - Name (bold, 20px)
   - Education level + City
   - Plan badge: "FREE" (grey) or "PREMIUM ⭐" (gold) or "PRO 💎" (purple)
   - "Edit Profile" button

2. Stats Row (3 items):
   - Total Study Hours | Current Streak | Exams Tracking

3. Menu Items (list with icons, arrows, grouped in sections):

   Section: "Study"
   - 📚 My Exams (badge: count)
   - 📋 Syllabus Tracker
   - 🔄 Revision Schedule (Premium badge)
   - 📝 PYQ Papers

   Section: "Social"
   - 🏆 Achievements & Badges
   - 📊 Leaderboard
   - 👨‍🏫 Mentors

   Section: "App"
   - ⚙️ Settings
   - 💎 Upgrade to Premium (highlighted, gradient background)
   - 📤 Share App
   - ⭐ Rate Us
   - 💬 Help & Feedback
   - 📄 Privacy Policy
   - 📄 Terms of Service

   Section: "Account"
   - 🚪 Logout (red text)
   - 🗑️ Delete Account (red text, with multiple confirmations)

4. Each menu item: icon + label + right arrow (or badge/lock icon)
5. Premium items show 🔒 for free users with subtle gold highlight
```

---

## Prompt 8.2 — Settings Screen

```
Create SettingsScreen with all app settings:

1. Section: "General"
   - Language: toggle between English / हिंदी
     On change: update i18n locale + save to profile
   - Theme: Light / Dark / System
     Dark mode: Premium only (show lock + upgrade for free)
     On change: update ThemeProvider

2. Section: "Notifications"
   - Master toggle: Enable/Disable all notifications
   - Study Reminders: toggle + time picker (default 8:00 AM)
   - Exam Reminders: toggle (30d, 15d, 7d, 3d, 1d before)
   - Streak Reminders: toggle ("Your streak is at risk!")
   - Motivational Quotes: toggle (daily at 6 AM)
   - New Features: toggle

3. Section: "Study Preferences"
   - Daily Goal: slider (1-12 hours)
   - Preferred Study Time: morning/afternoon/evening/night
   - Default Focus Duration: 15/25/50 minutes
   - Default Break Duration: 3/5/10 minutes

4. Section: "Data & Backup"
   - Backup to Cloud: button → initiate Supabase sync
   - Restore Data: button → pull from Supabase
   - Export My Data: button → generate JSON/CSV download
   - Clear Local Cache: button with confirmation

5. Section: "Subscription"
   - Current Plan: Free / Premium / Pro
   - Expiry Date (if premium)
   - "Manage Subscription" → navigate to SubscriptionScreen

6. Section: "About"
   - App Version
   - Open Source Licenses
   - Contact Us (email link)

7. All toggles save immediately to Supabase + local store
```

---

<a name="phase-9"></a>
# ═══════════════════════════════════════════════
# PHASE 9 — MOTIVATIONAL FEATURES
# ═══════════════════════════════════════════════

## Prompt 9.1 — Daily Quotes & Topper Stories

```
Create motivational features:

1. DailyQuoteCard component (used on Home screen):
   - Styled card with subtle background pattern
   - Quote text in large, elegant font (italic)
   - "— Author Name" below
   - Bottom row: ❤️ Save button (toggles) + 📤 Share button
   - Fetch: random quote from quotes table where category matches user's mood/time
   - Change quote daily (store last_quote_date in AsyncStorage)
   - Hindi/English based on user's language preference

2. QuoteDetailModal:
   - Full-screen modal with the quote
   - Large text, centered
   - Background: beautiful gradient or pattern
   - Share options row: WhatsApp, Instagram, Telegram, Copy Text
   - Share generates text: ""{quote}" — {author} | via ExamReady app"
   - "Next Quote" button to get another random quote

3. SavedQuotesScreen:
   - List of user's saved quotes (from user_saved_quotes table)
   - Each quote in a card format
   - Swipe to unsave
   - Tap to open QuoteDetailModal

4. TopperStoriesScreen:
   - List of mentor content where type = 'strategy' or 'story'
   - Card format: mentor photo + name + exam tag + title preview
   - Tap to open full article
   - Free users: 2 articles per week (count stored locally)
   - Premium: unlimited
   - Interstitial ad before article opens (free users)

5. Seed data: Create 50+ motivational quotes in both English and Hindi
   Insert into Supabase quotes table with categories: motivation, discipline, success, exam_specific
```

---

<a name="phase-10"></a>
# ═══════════════════════════════════════════════
# PHASE 10 — MENTOR SYSTEM
# ═══════════════════════════════════════════════

## Prompt 10.1 — Mentor List & Profile

```
Create the Mentor system:

1. MentorListScreen:
   - Title: "Learn from Toppers 👨‍🏫"
   - Filter tabs: All | By Exam | By Subject
   - Search bar to find mentors by name/exam
   - List of mentor cards:
     - Mentor photo (circular, 50px)
     - Name + verified badge (✓ blue checkmark if verified)
     - "Cleared {exam} — Rank #{rank}"
     - Specialization tags (pills)
     - Rating: ⭐ 4.8 (120 ratings)
     - Followers count
     - "Follow" button (toggle)
   - Sorted by: rating, followers, or relevance

2. MentorDetailScreen:
   - Header: large photo + name + verified badge
   - Bio section
   - Stats row: Followers | Content | Rating
   - "Follow / Unfollow" button
   - Tabs: Tips | Strategies | Roadmaps | Q&A

   - Content list (from mentor_content table):
     - Card with title + preview + date + likes/saves
     - Tap to open full content
     - Like (❤️) and Save (🔖) buttons

3. Follow logic:
   - Insert/delete from mentor_followers table
   - Update mentor.followers_count
   - Free users: follow up to 2 mentors
   - Premium: follow up to 5 mentors

4. Content access:
   - Free: read 2 articles per week
   - Premium: unlimited access

5. Mentor content detail view:
   - Full article with formatted text
   - Author info at top
   - Like + Save + Share buttons at bottom
```

---

<a name="phase-11"></a>
# ═══════════════════════════════════════════════
# PHASE 11 — REVISION SCHEDULER
# ═══════════════════════════════════════════════

## Prompt 11.1 — Spaced Repetition Revision System

```
Create RevisionScheduleScreen (Premium feature):

1. Gate check: if not premium, show locked screen with upgrade CTA

2. Title: "Smart Revision Schedule 🔄"
3. Subtitle: "Based on the Ebbinghaus Forgetting Curve"

4. Today's Revisions section:
   - List of chapters due for revision today
   - Each item:
     - Chapter name + subject (color dot)
     - Revision number: "Revision 2 of 5"
     - Revision type label:
       Rev 1 (Day 1): "Quick Review"
       Rev 2 (Day 3): "Key Concepts"
       Rev 3 (Day 7): "Problem Solving"
       Rev 4 (Day 15): "Full Revision"
       Rev 5 (Day 30): "Final Review"
     - Checkbox to mark done
     - "Postpone" button (reschedules to tomorrow)
   - Overdue revisions highlighted in red with "OVERDUE" badge
   - Completed revisions show green checkmark

5. Calendar View:
   - Monthly calendar showing revision dots on dates
   - Different colors for different subjects
   - Tap date to see that day's revisions

6. Upcoming Revisions:
   - Next 7 days list grouped by date
   - Show chapter count per day

7. Revision generation logic:
   When a chapter is marked "Completed" in syllabus tracker:
   - Create 5 revision_schedule entries:
     - Day 1 (tomorrow): revision_number = 1
     - Day 3: revision_number = 2
     - Day 7: revision_number = 3
     - Day 15: revision_number = 4
     - Day 30: revision_number = 5
   - Schedule local notifications for each revision date
   - Auto-insert into Supabase revision_schedule table

8. Stats:
   - Total revisions completed
   - Revision streak (consecutive days with all revisions done)
   - Overdue count (highlighted)
```

---

<a name="phase-12"></a>
# ═══════════════════════════════════════════════
# PHASE 12 — LEADERBOARD & GAMIFICATION
# ═══════════════════════════════════════════════

## Prompt 12.1 — Leaderboard & Achievements

```
Create LeaderboardScreen:

1. Time period tabs: This Week | This Month | All Time

2. Leaderboard list:
   - Top 3 shown with special styling (gold/silver/bronze crowns)
   - Current user's rank highlighted (even if scrolled far)
   - Each entry:
     - Rank number
     - Avatar + name
     - Score (calculated: study_minutes * 1 + tasks_completed * 10 + streak_days * 5 + focus_sessions * 15)
     - Study hours badge
   - Pull from leaderboard_entries table, ordered by score DESC

3. Exam filter:
   - "All Exams" or filter by specific exam
   - Shows leaderboard only for users tracking that exam

4. User's stats card (sticky at top or bottom):
   - "Your Rank: #47"
   - Your score breakdown

5. Weekly update:
   - Leaderboard resets weekly (Monday 00:00)
   - Supabase function to calculate weekly scores every Sunday

---

Create AchievementsScreen:

1. Title: "Your Achievements 🏅"

2. Achievement categories:
   - Study Streaks: 7-day, 30-day, 100-day, 365-day
   - Focus Master: 10 sessions, 50 sessions, 100 sessions
   - Task Champion: 50 tasks, 200 tasks, 1000 tasks
   - Syllabus Hero: 25% complete, 50%, 75%, 100%
   - Early Bird: study before 7 AM (10 times)
   - Night Owl: study after 10 PM (10 times)
   - Social Star: share 10 times
   - Consistent: study every day for a month

3. Each achievement badge:
   - Icon (emoji or custom SVG)
   - Title + description
   - Progress bar if not yet earned: "23/50 tasks"
   - Earned date if completed
   - Unearned badges: greyed out with lock

4. Check achievement eligibility:
   - On study_log insert, task completion, focus session end
   - Compare with achievements table requirements
   - Insert into user_achievements if earned
   - Show celebration modal on new achievement
```

---

<a name="phase-13"></a>
# ═══════════════════════════════════════════════
# PHASE 13 — PREMIUM & SUBSCRIPTION
# ═══════════════════════════════════════════════

## Prompt 13.1 — Premium Upgrade Screen

```
Create PremiumUpgradeScreen:

1. Hero section:
   - "Unlock Your Full Potential 💎"
   - Animated gradient background

2. Feature comparison (Free vs Premium vs Pro):
   Create a comparison list:
   | Feature | Free | Premium | Pro |
   | Exams tracked | 3 | Unlimited | Unlimited |
   | Daily tasks | 7 | Unlimited | Unlimited |
   | AI Planner | ❌ | ✅ | ✅ |
   | Ads | Yes | No | No |
   | Dark Mode | ❌ | ✅ | ✅ |
   | Focus Sounds | 2 | All | All |
   | Syllabus Tracker | 1 exam | All | All |
   | Revision Scheduler | ❌ | ✅ | ✅ |
   | Analytics | Basic | Advanced | Advanced |
   | Export Reports | ❌ | ✅ | ✅ |
   | Mentor Access | 2 | 5 | Unlimited |
   | Topper Stories | 2/week | Unlimited | Unlimited |
   | AI features | ❌ | ❌ | ✅ |

3. Plan Selection Cards:
   Premium plans:
   - Monthly: ₹79/month
   - Quarterly: ₹199 (₹66/mo) — "Save 16%"
   - Yearly: ₹499 (₹42/mo) — "Save 47% — Best Value" (highlighted/recommended badge)
   - Lifetime: ₹999 — "One-time payment"

   Pro plans (separate tab):
   - Monthly: ₹149/month
   - Yearly: ₹999 (₹83/mo) — "Save 44%"

4. Selected plan highlighted with border + checkmark
5. "Subscribe Now" button (full width, gradient)
6. Secure payment badges below
7. "Restore Purchase" link
8. Terms: "Cancel anytime. Recurring billing."

9. Payment flow:
   - For now, create a mock payment flow
   - On "Subscribe": 
     - Create subscription record in Supabase
     - Update profile.plan and profile.plan_expiry
     - Refresh subscriptionStore
     - Show success screen with confetti
     - Navigate to Home

10. Later integration notes (as code comments):
    - Android: Google Play Billing Library via react-native-iap
    - iOS: StoreKit via react-native-iap
    - India: Razorpay SDK as alternative
```

---

<a name="phase-14"></a>
# ═══════════════════════════════════════════════
# PHASE 14 — AI TIMETABLE GENERATOR
# ═══════════════════════════════════════════════

## Prompt 14.1 — AI Study Plan Generator

```
Create AIPlannerScreen (Premium feature):

1. Gate: check premium status, show upgrade if free

2. Title: "AI Study Planner 🤖"
3. Subtitle: "Let AI create a personalized study plan for you"

4. Input Form (Step 1):
   a) Select Exam (from user's exams)
   b) Available hours per day:
      - Weekday slider: 2-12 hours
      - Weekend slider: 2-14 hours
   c) Strong Subjects (multi-select from exam's subjects):
      "These need less time"
   d) Weak Subjects (multi-select):
      "These need more focus"
   e) Preferred study slots:
      - Morning / Afternoon / Evening / Night (multi-select)
   f) Break preferences:
      - Short breaks: 5/10/15 minutes
      - Long break after: 2/3/4 sessions
   g) Days until exam (auto-calculated)
   h) Include revision days: Yes/No
   i) Exam date (auto-filled)

5. "Generate My Plan ✨" button (with loading animation)

6. AI Plan Generation (Step 2):
   - Call a Supabase Edge Function that:
     - Takes user preferences as input
     - Uses Claude API (or any LLM) to generate a week-by-week study plan
     - Returns structured JSON with daily tasks
   - OR use local algorithm:
     - Distribute subjects based on weightage + weakness
     - Heavier subjects (weak + high weightage) get more hours
     - Rotate subjects for variety (no same subject 2 days in a row)
     - Add revision slots every 5-7 days
     - Progressive intensity (lighter early, heavier near exam)
     - Include buffer days for unexpected breaks

7. Plan Preview (Step 3):
   - Show generated plan as a weekly calendar
   - Each day shows: subject blocks with times + duration
   - Color-coded by subject
   - User can:
     - Tap any slot to edit (change subject/time/duration)
     - Drag to rearrange
     - Delete slots
     - Regenerate with different settings

8. "Apply This Plan" button:
   - Creates tasks in Supabase tasks table for the entire plan
   - Shows success: "Your study plan is ready! Check your Planner tab."
   - Navigate to PlannerScreen

9. "Regenerate" button to get a different plan
```

---

<a name="phase-15"></a>
# ═══════════════════════════════════════════════
# PHASE 15 — NOTIFICATIONS & REMINDERS
# ═══════════════════════════════════════════════

## Prompt 15.1 — Push Notifications System

```
Set up the complete notification system:

1. expo-notifications setup:
   - Request permissions on first launch (with context: "We'll remind you to study daily")
   - Register for push notifications
   - Save FCM/Expo push token to profiles.fcm_token in Supabase
   - Handle notification received (foreground + background)
   - Handle notification tap (deep link to relevant screen)

2. Local Notifications (scheduled on device):

   a) Daily Study Reminder:
      - Scheduled at user's preferred reminder_time
      - Messages rotate daily:
        "Time to study! Your exam is X days away 📖"
        "Your streak is at 15 days! Keep going 🔥"
        "Physics is waiting for you! Open your planner 📚"
      - Deep links to Planner tab

   b) Exam Countdown Alerts:
      - 30 days before: "1 month left for {exam}! Are you on track?"
      - 15 days before: "Only 15 days to go! Focus mode ON 💪"
      - 7 days before: "1 week left! Revision time 📝"
      - 3 days before: "3 days to {exam}! You've got this 🌟"
      - 1 day before: "Tomorrow is the day! Rest well tonight 😴"

   c) Streak Risk:
      - If user hasn't studied today by 8 PM:
        "Your {X}-day streak is at risk! Log some study time 🔥"

   d) Revision Reminders:
      - When revision is due: "Time to revise {chapter}! Quick review today 🔄"

   e) Task Reminders:
      - 15 minutes before scheduled task:
        "Starting {subject} in 15 minutes!"

3. Notification categories (for grouping):
   - study_reminder, exam_countdown, streak_warning, revision, task, motivation

4. Notification scheduling service:
   - scheduleExamReminders(exam): schedule all countdown notifications
   - scheduleDailyReminder(time): schedule recurring daily
   - scheduleRevisionReminder(revision): one-time for specific revision
   - cancelAllReminders(): clear all scheduled
   - rescheduleAll(): recalculate and reschedule everything

5. Notification handler:
   - Parse notification data to determine target screen
   - Navigate to appropriate screen on tap
   - Update badge count
```

---

<a name="phase-16"></a>
# ═══════════════════════════════════════════════
# PHASE 16 — ADMIN PANEL
# ═══════════════════════════════════════════════

## Prompt 16.1 — Admin Dashboard (In-App)

```
Create an Admin section accessible only to admin/super_admin roles:

1. Access: In ProfileScreen menu, show "Admin Panel" only if user.role is admin or super_admin

2. AdminDashboardScreen:
   - Quick Stats Cards:
     - Total Users (count from profiles)
     - Active Today (DAU)
     - Premium Users (count where plan != 'free')
     - Total Revenue (sum from subscriptions)

3. AdminExamManagement:
   - List all exams with search + filter
   - Add new exam form:
     - Name (English + Hindi)
     - Category dropdown
     - Conducting body
     - Exam date + date status
     - Mode, marks, duration, negative marking
     - Official website URL
     - Important dates (registration, admit card, result)
   - Edit existing exam (tap to edit)
   - Delete exam (with confirmation)
   - Mark date as Confirmed/Tentative/Postponed

4. AdminSyllabusManagement:
   - Select exam → manage subjects
   - Add/edit/delete subjects
   - For each subject: add/edit/delete chapters
   - For each chapter: set weightage, difficulty, recommended hours, topics

5. AdminQuoteManagement:
   - List all quotes with search
   - Add new quote (English + Hindi + author + category)
   - Edit/delete quotes
   - Toggle active/inactive

6. AdminUserList:
   - Searchable list of all users
   - Show: name, email, plan, last active, total study hours
   - Actions: view details, upgrade/downgrade plan, ban user

7. AdminNotifications:
   - Send push notification to all users or specific segments
   - Title + body + target audience dropdown
   - Schedule for later (date/time picker)
   - History of sent notifications

8. All admin operations use Supabase with admin RLS policies
9. Admin screens should be simple and functional (no fancy design needed)
```

---

<a name="phase-17"></a>
# ═══════════════════════════════════════════════
# PHASE 17 — ADS INTEGRATION
# ═══════════════════════════════════════════════

## Prompt 17.1 — AdMob Integration

```
Set up advertisement system for free users:

1. Install: expo-ads-admob or react-native-google-mobile-ads

2. Create an AdManager utility:
   - shouldShowAd(): returns false if user is premium
   - getAdUnitId(type): returns appropriate ad unit ID for platform (iOS/Android)
   - Use test ad unit IDs during development

3. Ad Components:

   a) BannerAd component:
      - Used on: Home screen bottom, Syllabus tracker
      - Size: BANNER (320x50)
      - Wrap in a container that hides when premium
      - Handle ad load errors gracefully (show nothing)

   b) NativeAdCard component:
      - Styled to match app's card design
      - Used between home screen widgets (every 3rd scroll position)

   c) InterstitialAd utility:
      - Preload interstitial on app start
      - Show after every 5th task completion
      - Show before opening Topper Stories articles
      - Show after focus session (before summary)
      - Track show count, don't show more than 3 per hour

   d) RewardedAd utility:
      - Show for:
        - "Watch ad to see focus analytics" (after session)
        - "Watch ad to unlock dark theme for 24 hours"
        - "Watch ad to unlock sharing quotes"
      - On reward: grant the temporary perk
      - Store reward expiry in AsyncStorage

4. Ad frequency capping:
   - Max 1 interstitial per 3 minutes
   - Max 5 interstitials per session
   - Banner refreshes every 30 seconds
   - Rewarded: unlimited (user-initiated)

5. Premium users: zero ads everywhere
   - Check subscriptionStore.isPremium
   - Don't even load ad SDK if premium
```

---

<a name="phase-18"></a>
# ═══════════════════════════════════════════════
# PHASE 18 — CLOUD BACKUP & SYNC
# ═══════════════════════════════════════════════

## Prompt 18.1 — Data Sync System

```
Create backup and sync functionality:

1. Since we're using Supabase, data is already cloud-synced.
   Focus on offline-first capability:

2. Offline Support:
   - Use Zustand persist middleware with MMKV storage
   - Queue offline mutations (task creates, study logs, status changes)
   - On reconnect: sync queued mutations to Supabase
   - Conflict resolution: server wins (last write wins)

3. BackupScreen:
   - "Last synced: 2 minutes ago" display
   - "Sync Now" button (manual sync trigger)
   - Sync status indicator (syncing/synced/error)
   - Auto-sync every 5 minutes when online

4. Data Export:
   - "Export My Data" button
   - Generate JSON file with all user data:
     - Profile, exams, tasks, study logs, focus sessions, syllabus progress
   - Share via React Native Share API (save to files, email, etc.)

5. Multi-device sync (Premium):
   - Supabase real-time subscriptions for live sync
   - Subscribe to changes in tasks, study_logs tables
   - Update local store when remote changes detected

6. Account Transfer:
   - "Login on new device" → all data auto-available (it's in Supabase)
   - Show loading screen: "Syncing your data..." on first load after login

7. Network status monitoring:
   - Use @react-native-community/netinfo
   - Show offline banner at top when no internet
   - Queue all writes for later sync
```

---

<a name="phase-19"></a>
# ═══════════════════════════════════════════════
# PHASE 19 — PYQ (PREVIOUS YEAR QUESTIONS)
# ═══════════════════════════════════════════════

## Prompt 19.1 — PYQ Papers Screen

```
Create PYQScreen for Previous Year Question papers:

1. Title: "Previous Year Papers 📄"

2. Exam selector (if multiple exams):
   - Horizontal tabs with user's exams

3. Filter row:
   - Year dropdown: 2025, 2024, 2023, etc.
   - Subject filter: All, Physics, Chemistry, etc.
   - Shift filter (if applicable): Shift 1, Shift 2, etc.

4. Papers list:
   - Card for each paper:
     - "{Exam Name} {Year}" title
     - Shift info (if applicable)
     - Subject (if subject-specific)
     - File size
     - "View PDF" button → open in-app PDF viewer
     - "Download" button → save to device
   - Fetch from pyq_papers table filtered by exam_id

5. In-app PDF viewer:
   - Use react-native-pdf or expo-file-system + WebView
   - Pinch to zoom
   - Page navigation
   - Share button

6. Access control:
   - Free users: view 2 papers per exam (limited access)
   - Premium: full access to all papers
   - Show "Unlock all papers with Premium" for locked papers

7. Admin: papers uploaded via admin panel with PDF stored in Supabase Storage
```

---

<a name="phase-20"></a>
# ═══════════════════════════════════════════════
# PHASE 20 — POLISH, TESTING & DEPLOYMENT
# ═══════════════════════════════════════════════

## Prompt 20.1 — Error Handling & Loading States

```
Add comprehensive error handling and loading states across the app:

1. Global Error Boundary:
   - Create ErrorBoundary component wrapping the app
   - Show friendly error screen: illustration + "Something went wrong" + "Try Again" button
   - Log errors to console (later: Sentry/Crashlytics)

2. Loading States:
   - Create skeleton components for:
     - ExamCountdownCardSkeleton (pulsing placeholder)
     - TaskCardSkeleton
     - QuoteCardSkeleton
     - StatCardSkeleton
     - ListItemSkeleton
   - Show skeletons while data loads (not spinners)
   - Use react-native-reanimated for smooth pulse animation

3. Empty States:
   For each list/screen, create empty state:
   - No exams: illustration + "Add your first exam" + button
   - No tasks: "Plan your day" + add task button
   - No study logs: "Start studying to see your progress"
   - No focus sessions: "Ready for your first focus session?"
   - No achievements: "Start studying to earn badges!"

4. Toast Notifications:
   - Use react-native-toast-message
   - Success: green (task completed, data saved)
   - Error: red (network error, validation failed)
   - Info: blue (tips, suggestions)
   - Warning: yellow (streak at risk, premium required)

5. Network Error Handling:
   - Show retry button on network failures
   - Queue offline actions
   - "No internet connection" banner

6. Haptic Feedback:
   - Task completion: medium impact
   - Button press: light impact
   - Error: notification type
   - Achievement: success pattern
```

---

## Prompt 20.2 — Animations & Micro-Interactions

```
Add delightful animations throughout the app using react-native-reanimated:

1. Screen Transitions:
   - Shared element transitions for exam cards → detail screen
   - Slide-up for modals
   - Fade + scale for overlays

2. Component Animations:
   - Task checkbox: scale bounce + color fill + strikethrough slide
   - Countdown number: flip animation on number change
   - Streak fire: subtle flame flicker animation
   - Progress bars: smooth fill animation on value change
   - Cards: fade-in with slight translateY on mount
   - Pull-to-refresh: custom animation (spinning book?)

3. Celebration Animations:
   - Task completed: small confetti burst from checkbox
   - Achievement earned: full-screen confetti + modal slide-up
   - Focus session complete: stars flying + score reveal
   - Streak milestone: special fire animation + badge popup

4. Gesture Animations:
   - Swipe to complete task: green reveal with checkmark
   - Swipe to delete: red reveal with trash icon
   - Pull-down to refresh: custom header animation
   - Long press to drag: card lifts up (shadow + scale)

5. Tab Bar:
   - Active tab icon: subtle bounce animation
   - Focus tab: gentle pulse glow on the elevated button
```

---

## Prompt 20.3 — i18n (Hindi/English) Setup

```
Set up internationalization for Hindi + English:

1. Install: i18next, react-i18next, expo-localization

2. Create translation files:
   src/i18n/en.json — English translations
   src/i18n/hi.json — Hindi translations

3. Key translations to include:
   - All screen titles
   - All button labels
   - All placeholder texts
   - Error messages
   - Toast messages
   - Notification messages
   - Tab labels
   - Settings labels
   - Achievement names and descriptions
   - Empty state messages

4. Example keys:
   {
     "home": {
       "greeting_morning": "Good Morning",
       "greeting_afternoon": "Good Afternoon",
       "today_plan": "Today's Plan",
       "see_all": "See All",
       "add_task": "Add Task",
       "days_left": "days left",
       "start_studying": "Start Studying"
     },
     "planner": {
       "daily": "Daily",
       "weekly": "Weekly",
       "monthly": "Monthly",
       "add_task": "Add Task",
       "no_tasks": "No tasks planned. Start planning!",
       "tasks_completed": "{{count}} tasks done"
     },
     "focus": {
       "ready": "Ready to Focus?",
       "start": "Start Focus Session",
       "pause": "Pause",
       "resume": "Resume",
       "end": "End Session",
       "great_session": "Great Focus Session!",
       "focus_score": "Focus Score"
     }
   }

5. Hindi version:
   {
     "home": {
       "greeting_morning": "सुप्रभात",
       "greeting_afternoon": "नमस्ते",
       "today_plan": "आज की योजना",
       "see_all": "सभी देखें",
       "add_task": "टास्क जोड़ें",
       "days_left": "दिन बाकी",
       "start_studying": "पढ़ाई शुरू करें"
     }
   }

6. Language switcher:
   - In Settings: toggle between English / हिंदी
   - Save preference in profile.language + AsyncStorage
   - App re-renders with new language immediately
   - Default: detect device locale, fallback to English
```

---

## Prompt 20.4 — App Store Deployment

```
Prepare ExamReady for app store deployment:

1. App Configuration (app.json / app.config.js):
   - name: "ExamReady"
   - slug: "examready"
   - version: "1.0.0"
   - orientation: "portrait"
   - icon: "./assets/icon.png" (1024x1024)
   - splash: configure splash screen
   - ios.bundleIdentifier: "com.examready.app"
   - android.package: "com.examready.app"
   - android.versionCode: 1
   - android.permissions: [NOTIFICATIONS, INTERNET, VIBRATE]
   - plugins: configure all expo plugins

2. Generate app icons and splash screen:
   - Use expo's built-in icon generation
   - Create adaptive icon for Android
   - Splash screen matching app theme

3. Environment variables:
   - SUPABASE_URL
   - SUPABASE_ANON_KEY
   - ADMOB_APP_ID_ANDROID
   - ADMOB_APP_ID_IOS
   - Use expo-constants for runtime access

4. Build commands:
   - Development: npx expo start
   - Preview: eas build --profile preview --platform all
   - Production: eas build --profile production --platform all

5. EAS configuration (eas.json):
   - development, preview, production profiles
   - Auto-submit to stores

6. Testing checklist:
   - All screens render correctly
   - Auth flow works end-to-end
   - Tasks CRUD works
   - Focus timer works in background
   - Notifications schedule correctly
   - Offline mode works
   - Premium gating works
   - Ads show for free users
   - Dark mode works (premium)
   - Hindi language works
   - Deep links work

7. Play Store listing:
   - Title: "ExamReady — Exam Countdown & Study Planner"
   - Short description: "Track exams, plan studies, build streaks!"
   - Category: Education
   - Generate screenshots for each major screen
```

---

# 📌 BUILD ORDER RECOMMENDATION

Follow this exact order for the most efficient development:

```
Week 1-2:  Phase 0 (Setup) → Phase 1 (Auth & Onboarding)
Week 3:    Phase 2 (Home & Countdown)
Week 4:    Phase 3 (Planner)
Week 5:    Phase 4 (Focus Mode)
Week 6:    Phase 5 (Study Tracker) → Phase 6 (Syllabus)
Week 7:    Phase 7 (Analytics)
Week 8:    Phase 8 (Profile & Settings)
Week 9:    Phase 9 (Motivation) → Phase 12 (Leaderboard)
Week 10:   Phase 13 (Premium) → Phase 17 (Ads)
Week 11:   Phase 15 (Notifications) → Phase 18 (Sync)
Week 12:   Phase 10 (Mentors) → Phase 11 (Revision)
Week 13:   Phase 14 (AI Planner) → Phase 19 (PYQ)
Week 14:   Phase 16 (Admin) → Phase 20 (Polish & Deploy)
```

---

# 💡 CURSOR TIPS

1. **Use "@" to reference files** — When giving these prompts, reference existing files with `@filename` so Cursor has context.

2. **One prompt at a time** — Don't paste the entire document. Give one prompt, review the output, then move to the next.

3. **Iterate** — After each prompt generates code, test it, fix bugs, then move forward.

4. **Reference previous work** — Start prompts with "Using the existing Supabase setup in @src/lib/supabase.ts and the types in @src/types/database.types.ts..."

5. **Ask for fixes** — If something doesn't work, paste the error and say "Fix this error in @filename"

6. **Composer mode** — Use Cursor's Composer (Cmd+I) for multi-file changes. Use regular chat (Cmd+L) for single file edits.

7. **Use .cursorrules** — Create a `.cursorrules` file in your project root with project-specific instructions like:
   ```
   This is a React Native Expo project using TypeScript and Supabase.
   Use functional components with hooks.
   Use Zustand for state management.
   Use react-native-reanimated for animations.
   Follow the existing folder structure in src/.
   Always check premium status before showing premium features.
   Use the i18n system for all user-facing text.
   ```

---

*Document created for ExamReady — Exam Countdown & Study Planner*
*Tech Stack: React Native (Expo) + Supabase + TypeScript*
*Total Prompts: 30+ step-by-step prompts covering all features*
