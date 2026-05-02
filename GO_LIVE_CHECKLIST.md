# ExamReady Go-Live Checklist

Status legend:
- `done` = implemented and validated in codebase
- `manual` = requires human/device/store verification
- `blocker` = must be resolved before production release

## 1) Build & App Config

- [x] `done` App identifiers configured (`app.json`: `slug`, `ios.bundleIdentifier`, `android.package`, version codes).
- [x] `done` `eas.json` has `development`, `preview`, `production` profiles.
- [x] `done` Build scripts available in `package.json` (`build:preview`, `build:production`).
- [ ] `manual` Run preview build (`eas build --profile preview --platform all`) and smoke test on real Android/iOS devices.
- [ ] `manual` Run production build (`eas build --profile production --platform all`) and verify install/open/auth.

## 2) Auth & Account

- [x] `done` Phone OTP flow removed.
- [x] `done` Email/password sign-up + sign-in is active.
- [x] `done` Google OAuth sign-in is active.
- [x] `done` Forgot-password (reset email trigger) implemented.
- [x] `done` Reset-password deep-link handling and password update screen implemented.
- [ ] `blocker` Add/verify Supabase auth redirect URLs for production, especially:
  - `examready://auth/callback`
  - `examready://auth/reset-password`
- [ ] `manual` Validate end-to-end auth on device:
  - email sign-up (with confirmation)
  - resend verification email
  - forgot password -> deep link -> update password
  - Google sign-in.

## 3) Core Product Flows

- [x] `done` Planner task CRUD and detail flow implemented.
- [x] `done` Focus session flow + summary session resolution fixes implemented.
- [x] `done` Analytics minute aggregation bug fix (no double counting).
- [x] `done` Premium gating integrated across analytics/profile/PYQ and related screens.
- [ ] `manual` Full scripted QA across onboarding -> auth -> profile setup -> exams -> planner -> focus -> analytics -> profile.

## 4) Notifications & Deep Links

- [x] `done` Notification bootstrap/listeners wired.
- [x] `done` Local scheduling/rescheduling flow implemented.
- [x] `done` Notification tap routing to app destinations implemented.
- [ ] `manual` Device QA for all categories: daily reminders, exam countdown, streak, revision, task reminder, motivation.
- [ ] `manual` Verify deep-link open behavior from killed/background app states.

## 5) Offline, Sync, Error Handling, UX Polish

- [x] `done` Offline banner + sync bootstrap + post-login sync gate present.
- [x] `done` Global error boundary implemented.
- [x] `done` Skeleton loading components integrated.
- [x] `done` Hindi/English i18n integrated; corrupted Hindi strings fixed.
- [ ] `manual` Stress test offline queue (airplane mode create/update/delete -> reconnect sync).

## 6) Monetization & Revenue

- [x] `done` Ad surfaces and premium locks are wired in app flows.
- [ ] `blocker` Replace test/empty AdMob IDs with production IDs in environment/config before store release.
- [ ] `manual` Validate ads only show for free users and do not appear for premium users.
- [ ] `manual` Validate restore-purchase and subscription status transitions on real billing environment.

## 7) Admin & Backend Safety

- [x] `done` Admin access guard is integrated on admin screens.
- [ ] `manual` Verify RLS behavior from non-admin and admin accounts in production data.
- [ ] `manual` Verify admin notification dispatch and leaderboard recompute functions in staging/preview first.

## 8) Store Submission Readiness

- [ ] `blocker` Generate and finalize Play Store / App Store listing assets (screenshots, descriptions, policy URLs).
- [ ] `blocker` Prepare signing credentials and app-store submission credentials.
- [ ] `manual` Final privacy policy + terms URLs must be publicly reachable and correct.
- [ ] `manual` Run final regression pass after release candidate build and freeze.

## Release Decision

- ✅ Release only when all `blocker` items are cleared and all `manual` checks pass.
