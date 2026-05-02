# ExamReady Release-Day Runbook

Use this document on release day in sequence.  
Companion checklist: `GO_LIVE_CHECKLIST.md`

---

## 0) Preconditions (Must Be True)

- All `blocker` items in `GO_LIVE_CHECKLIST.md` are cleared.
- Main branch is stable and reviewed.
- Release owner + rollback owner are assigned.
- Supabase project, EAS project, and store accounts are accessible.

If any precondition fails, stop release.

---

## 1) Freeze & Branch Hygiene

1. Create release branch from latest main:
   - `git checkout main`
   - `git pull`
   - `git checkout -b release/v1.0.0`
2. Freeze feature merges until release cut is complete.
3. Confirm no local secrets are tracked (`.env` must not be committed).

Go/No-Go:
- Go if branch is clean and reproducible.
- No-Go if unknown pending changes exist.

---

## 2) Environment & Config Verification

1. Verify required env vars are present in build environment:
   - `EXPO_PUBLIC_SUPABASE_URL`
   - `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or anon fallback if intentionally used)
   - Production AdMob IDs
2. Verify Supabase Auth redirect URLs:
   - `examready://auth/callback`
   - `examready://auth/reset-password`
3. Validate Expo public config:
   - `npx expo config --type public`

Go/No-Go:
- Go if URLs/IDs match production values.
- No-Go if any test ID or missing redirect remains.

---

## 3) Static Validation

Run:
- `npm install`
- `npx tsc --noEmit`

Optional (recommended):
- `npm run start` (quick sanity boot locally)

Go/No-Go:
- Go only on clean type-check and no critical startup errors.

---

## 4) Build Candidate Artifacts

Run preview build:
- `npx eas build --profile preview --platform all`

Install on real devices and run smoke checks:
- Auth: email signup/signin, Google signin, forgot/reset password deep link.
- Core: tasks CRUD, focus flow, analytics overview.
- Premium/ads: free vs premium behavior.
- Notifications: schedule + tap routing.

Go/No-Go:
- Go if all smoke checks pass.
- No-Go if auth, crash, sync, or monetization regressions appear.

---

## 5) Production Build

Run:
- `npx eas build --profile production --platform all`

Record build IDs/URLs in release notes.

Go/No-Go:
- Go if build succeeds for both Android/iOS targets required for this release.
- No-Go if build mismatch or signing issues occur.

---

## 6) Store Submission

1. Upload artifacts (or use EAS submit flow if configured).
2. Update store listing metadata:
   - Title/short description/category
   - Screenshots
   - Privacy policy URL
3. Confirm content declarations/compliance forms.

Go/No-Go:
- Go if submission passes store validation checks.
- No-Go if policy/compliance items are incomplete.

---

## 7) Post-Submit Monitoring Window

First 24-48h:
- Monitor auth success/failure rates.
- Monitor crashes/error logs.
- Monitor notification open behavior.
- Monitor subscription/ad behavior anomalies.

If severe issue:
- Pause rollout (if staged rollout enabled) or prepare hotfix release branch.

---

## 8) Rollback Plan (Minimal)

If blocker bug is discovered after rollout:
1. Create hotfix branch from current production tag.
2. Apply minimal patch.
3. Re-run Sections 3-5 quickly.
4. Submit hotfix build.
5. Communicate known issue + fix ETA.

---

## 9) Release Sign-Off Template

Fill this at release cut:

- Version: `v1.0.0`
- Release owner:
- QA owner:
- Build IDs (Android/iOS):
- Submission timestamps:
- Known limitations:
- Go/No-Go decision:
- Sign-off:

