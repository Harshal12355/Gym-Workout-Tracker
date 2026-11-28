# Core workout implementation plan

> Use executing-plans inline. User authorized M0–M2 and waived routine confirmations.

**Goal:** A real authenticated routine → workout → recovered session → history flow against Firebase emulators.

**Architecture:** React/TypeScript/Vite with direct modular Firebase calls. Private documents live under UID paths; routine exercise documents permit strict per-exercise rule validation. Sessions freeze routine targets; stable set documents permit offline retry. Firestore alone owns persisted workout state.

**Tech stack:** React, TypeScript strict, CSS Modules, Firebase, Vitest, Playwright.

**Spec:** docs/architecture.md and docs/roadmap.md (M0–M2).

## Global constraints

Preserve evidence hashes and pins. No production resources or deployment. No copied APK code/media/prose. Persistent cache is opt-in. Real OAuth remains unverified without a connected project.

## Review focus

Offline completion before set acknowledgments; editing a routine after session start; rejected queued writes; duplicate submission; sign-out with pending writes and cross-account cache isolation.

### Task 1: Environment and behavior contracts

- [ ] Verify catalog uniqueness and APK hash; restore pinned REA with its engine; discover schemas, import evidence, inspect routine/session/history method inventories and bodies.
- [ ] Record precise static facts, evidence IDs, runtime gaps and independent design decisions in research/core-contracts.md.
- [ ] Configure strict build, checks, emulator commands, and test runners.

### Task 2: Domain and ownership

Files: src/domain/workout.ts, tests/workout.test.ts, firestore.rules, tests/rules.test.ts.
Interfaces: RoutineExercise targets; Session snapshots and timing; LoggedSet canonical kilograms; UID-scoped validated records.

- [ ] Write domain tests for snapshots, bounds, canonical units and paused/rest timer recovery; run RED; implement; run GREEN.
- [ ] Write emulator tests for owner CRUD, denied cross-user/anonymous operations, schema corruption and terminal session states; run RED against deny-all; implement rules; run GREEN.

### Task 3: Working mobile flow

Files: src/lib/firebase.ts; feature-owned API/UI modules; src/App.tsx; CSS Modules; tests/workout.spec.ts.
Interfaces: routine/session APIs use domain types and Firestore listeners including metadata. All asynchronous write failures remain visible.

- [ ] Write Playwright tests for authentication, catalog/routine creation/editing, stable set logging, refresh/resume, pause/rest timing, finish/history and snapshot isolation.
- [ ] Run RED then implement route-based screens, auth, trusted-device selection, direct Firestore persistence and honest sync states. Run GREEN.
- [ ] Test offline reload/reconnect, empty and invalid inputs, and account switching; fix failures.

### Task 4: Verification and review

- [ ] Run typecheck, lint, format check, unit tests, real emulator rules tests, Playwright, production build and mobile/desktop visual inspection.
- [ ] Fresh-context correctness/security review; fix findings and rerun affected checks.
- [ ] Update feature ledger, roadmap, setup instructions and exact limits. Preserve evidence and review output.
