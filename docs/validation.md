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
