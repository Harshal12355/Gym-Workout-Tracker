# Local validation — 2026-11-28

Environment: macOS arm64, project-local Node 24.22.1 and full JDK 21. REA source and engine hashes match research/state.md. No Firebase production project was selected or deployed.

## Results

| Command/check | Observed result |
| --- | --- |
| APK SHA-256 / catalog IDs | Recorded APK hash matches; 510 records, 510 unique IDs |
| REA setup check / live discovery | Source pin and Android engine hash verified; REA 6.10.1 advertises 274 tools |
| Generated MCP environment smoke | Android class inspection succeeds using configured Node/JAVA_HOME; desktop host loading is not claimed |
| `npm run typecheck` | Exit 0 |
| `npm run lint` | Exit 0 |
| `npm run format:check` | All matched files use Prettier code style |
| `npm test` | 1 file, 4 tests passed |
| `npm run test:rules` | 1 file, 7 tests passed against real Firestore emulator |
| `npm run test:e2e` | 9 tests passed (15.8s) |
| `npm run build` | Production build and PWA generation succeed; 8 precache entries |
| `git diff --check` | No whitespace errors |
| `npm audit --omit=dev` | 0 vulnerabilities; pinned compatible gRPC override removes the reported production advisory |
| `npm audit` | 16 moderate development-tool advisories; 0 high/critical |

Browser coverage includes local auth, Google emulator popup, catalog search/targets/reordering, set logging, pause/resume after reload, routine/history snapshot isolation, cached offline reload/reconnect, queued finish, offline sign-out protection, cross-account visibility, two-device rejection recovery, and write freeze during sign-out. Chromium runs at Pixel 7 dimensions; the editor also runs at desktop width with a horizontal-overflow assertion. Saved mobile history and desktop editor renders were visually inspected. The interface detector returned no findings.

The clean-start `verify:emulators` invocation ran the rules suite successfully and exposed a provider-popup test race. The emulator presents its account list before the provider handshake is ready; waiting for its Google provider heading fixes the test. The final all-browser rerun passed all 9 tests in 15.8 seconds and is the authoritative browser result. Earlier failures and fixes are documented in review.md; tests were not silently skipped.

## Review and limits

A fresh-context correctness/security review found three important issues, all addressed with regression coverage. Details are in [review.md](review.md). The author also reviewed the final source for unnecessary wrappers, casts, comments and duplicate state. No PR was opened, and no AI approval substitutes for human review.

The Firestore rules are a prototype: owner-only paths, strict field/range validators, sealed history, and writer-version fencing are emulator-tested. Production OAuth, deployed rules/hosting, physical Pixel behavior, screen-off alarms, full simultaneous-start arbitration and versioned backups remain open. The build reports one JavaScript chunk above 500 kB; route splitting is a later performance improvement. Development-tool advisories are retained in the lockfile pending compatible upstream updates; no automatic major-version downgrades were applied.

## Continuation run — 2026-11-28 (branch `claude/m1-m3-continuation`)

Emulators and `vite preview` were already running, so `verify:emulators` could not bind its ports; the same suites ran against the live emulators instead.

| Command/check | Observed result |
| --- | --- |
| `claude mcp get rea` | Local-scope server, status Connected |
| `npm run typecheck`, `npm run lint`, `npm run format:check` | Exit 0 |
| `npm test` | 2 files, 27 tests passed |
| `npm run test:rules` | 7 tests passed against the Firestore emulator |
| `npx playwright test --trace off` | 11 passed (Pixel 7 profile) |
| `npm run build` | No chunk-size warning; largest chunk is Firestore at 570 kB (171 kB gzip), allowed by a documented 600 kB limit |
| `git diff --check` | No whitespace errors |
| Layout at 360 and 412 px | Workout set rows with a previous value of 102.5 × 10: no clipping or horizontal overflow |

Each change was reviewed in a fresh context by a separate reviewer. Fixed findings: ambiguous accessible names on the previous-value button, serial history reads, a target rounded up past the requested weight, an unbounded 1RM input, and a tie-break test that did not exercise the tie-break. Route-level lazy loading was dropped after the offline-start browser test showed a first-visit offline navigation could not fetch the route chunk. Left as known limits: previous values load once per workout and show nothing when history is not cached; result messages on the Tools page are inserted rather than updated in an existing live region.

Records follow-up: `npm test` 3 files / 36 tests, `npm run test:rules` 7 tests, `npx playwright test` 12 passed, build without a size warning. Known limit: the Records page reads the exercises and sets of every completed session on each visit (about 20 documents per session). That is fine for a personal history of a few hundred workouts; storing per-exercise totals when a workout finishes is the fix if it grows.

Muscle frequency and rest alerts: `npm test` 46 tests, `npm run test:rules` 7 tests, `npx playwright test` 14 passed. The rest-alert browser test stubs `navigator.vibrate` and checks one alert at the end of a 2-second rest and none after Skip rest. Sound cannot be verified headlessly, and alerts only fire while the workout screen is visible.

Supersets: `npm test` 49 tests, `npm run test:rules` 8 tests (adds `supersetWithNext` validation), `npx playwright test` 15 passed, no overflow at 360px. Review fixes: rest now starts after the final set of a longer exercise in an uneven group; moving or removing an exercise unlinks the pairs it touched; the toggle's visible text stays inside its accessible name.

Settings, backup export and next-weight hints: `npm test` 62 tests, `npm run test:rules` 8 tests, `npx playwright test` 16 passed. Review fixes: backups read from the server only, so an offline export fails instead of silently missing data; the object URL is revoked after a delay; suggestions ignore lighter warm-up sets and repeat the weight when fewer working sets than the target were logged. Note: the long-running Firestore emulator kept stale rules after `firestore.rules` changed; running `npm run test:rules` reloads them.

## Firebase project and sign-in methods — 2026-11-28

Project `gym-workout-tracker-hts` with Firestore `(default)` in `us-east4`; the web config is in `.env.firebase` and `npm run build:firebase` targets it. The Firebase plugin's security-rules auditor scored `firestore.rules` 4/5 with no critical or major findings, and `firebase_validate_security_rules` reported no errors. Open items from the audit: confirm in production that large routine saves and session starts stay within the 20 document-access calls per batch (repeated reads of one document are expected to be cached); bound timestamps against `request.time`; add App Check and a budget alert because email sign-up is open. Rules tests now cover history deletion, sealed sets, takeover fields, writer-version fencing and 50-exercise batches (18 tests).

Email/password and phone sign-in: `npm test` 62, `npm run test:rules` 8, `npx playwright test` 19 passed against the emulators; login screen has no overflow at 360px. Accepted: `auth/email-already-in-use` on sign-up reveals that an email is registered (Firebase's behaviour; acceptable for a personal app). Not verifiable locally: real SMS, real reCAPTCHA, reset-email delivery and the providers' enablement in the real project.

First live deploy (commit 43f8e9f, deployed by the owner): the app loads at https://gym-workout-tracker-hts.web.app. Sign-in first failed with `CONFIGURATION_NOT_FOUND` until Firebase Authentication was started in the console. Google then failed with `redirect_uri_mismatch`, because `.env.firebase` sets the auth domain to the `web.app` host; the auto-created OAuth web client needs `https://gym-workout-tracker-hts.web.app` as a JavaScript origin and `https://gym-workout-tracker-hts.web.app/__/auth/handler` as a redirect URI.
The auth domain was then switched back to `gym-workout-tracker-hts.firebaseapp.com`, which the auto-created OAuth client already allows, because the `web.app` redirect kept failing. Sign-in uses a popup, which works across the two domains.

Google sign-in confirmed working by the owner in Chrome on 2026-11-28 after the auth-domain switch.
The owner confirmed the live app works on the Pixel and on the Mac (2026-11-28). A full scripted Pixel walkthrough (offline logging, install, background timer) is still to do.

## Backup restore and progress charts — 2026-11-28

Rules add a `restoring` session status: a session is created as `restoring` with its exercises in one batch, sets follow one batch per exercise (keeping each batch to two distinct document reads), then the status flips to `completed` or `discarded`. The Firebase rules auditor rated the change 4/5 with no critical or major findings; `firebase_validate_security_rules` reports no errors. Results: `npm test` 80, `npm run test:rules` 31, `npx playwright test` 20 passed. The restore browser test exports from one account, restores into another, checks History, then restores again and sees everything reported as already present. Review fixes: document ids are validated before use as path segments, every write has a 30-second timeout, files over 20 MB are refused. The review also found that backup export failed for any account with a workout (it built a collection reference from a document path); fixed, and the restore test now covers a session export. Not tested automatically: the timeout and resume-after-failure paths, and production's per-request document-access limit.

## Settings, account deletion, rest cues and App Check — 2026-11-29

Rules add an owner-only `users/{uid}/settings/profile` document (exact keys, equipment list of at most 60, goal enum) and owner deletes of sessions, session exercises and sets so account deletion can erase history; create and update guarantees are unchanged. The Firebase rules auditor rated it 8/10 and safe; `firebase_validate_security_rules` reports no errors. Account deletion re-authenticates Google users (or asks password and phone users to sign in again) before touching data, waits for pending writes, deletes everything from server reads in batches with timeouts, then deletes the Auth user. Known limits: deletion is not atomic (rerun to finish); a token already issued to another device stays valid for up to an hour; the emulator does not enforce recent-login, so that path is untested. App Check is wired but stays off until a reCAPTCHA Enterprise key is configured. Results: `npm test` 100, `npm run test:rules` 43, `npx playwright test` 21 passed. Deferred with reasons in `research/features.csv`: language selection, designed workout collection, bundled instructions.

## Workouts start screen, exercise content and body map — 2026-11-29

161 exercises carry public-domain photos and steps (Free Exercise DB, reviewer-accepted matches only); 14 original programs, with our own steps for 5 unmapped exercises after a coach-style review; Workouts is the start screen with plan pages (Start, Save as routine); navigation is Workouts · Exercises · Progress · Me (bottom bar on phones); the Muscles page has an original front/back body map. Results: `npm test` 141, `npm run test:rules` 43, `npx playwright test` 29. Browser tests were intermittently slow on this Mac under a load average around 7: Chromium launches and page work sometimes froze for about 40 seconds. The per-test timeout is 120 s, the expect timeout 10 s, and the routines-tab helper retries its click; across the last three full runs, two passed fully and one had a single timing failure in the rest-alert test, which passes alone.

## Food tracker, round 1 — 2026-11-29

7,793 USDA SR Legacy foods (public domain) are served as static data and cached on the device. Nutrition targets use Mifflin–St Jeor, standard activity multipliers and US DRI tables for adults 19+. Meals can be typed as weighed ingredients and confirmed against USDA matches; Gemini (Firebase AI Logic, `gemini-3.8-flash`) reads the text when available, with a 20-second timeout and the built-in parser as fallback. Rules add owner-only `settings/nutrition`, `foodEntries` and `recipes` (auditor 4/5, validator clean). Results: `npm test` 354, `npm run test:rules` 115 (one intermittent single-test failure seen once, passing on two reruns), `npx playwright test` 35. Live Gemini check from this Mac: the API is enabled, but Flash answered "high demand"/timed out and Flash-Lite returned "Firebase App Check token is invalid" — App Check setup is pending from the owner.
