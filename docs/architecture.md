# Firebase architecture

## Product target

An installable mobile web app for logging workouts, with Google sign-in and data available across devices. It should preserve the reference app's useful workflows while offering the desired feature set in our own implementation. Start with the workout loop, then complete the advanced features in the coverage ledger.

## Stack decisions

| Concern | Choice | Reason |
|---|---|---|
| UI | React, strict TypeScript, Vite | A client application with typed state and a static production build |
| Navigation | React Router | Named routes for routines, sessions, history, progress, and settings |
| Styling | CSS Modules and shared CSS variables | Readable component styles and a small visual system |
| Login | Firebase Authentication, Google provider | Managed identity tied to a stable Firebase UID |
| Database and sync | Cloud Firestore modular SDK | User data and its online/offline synchronization |
| Offline app shell | Service worker/PWA tooling | Cache the application and static catalog; Firestore handles workout data |
| Hosting | Firebase Hosting | Serve the Vite build with HTTPS and SPA route rewrites |
| Local validation | Firebase Auth/Firestore emulators | Repeatable data and ownership-rule checks |
| Tests | Vitest, React Testing Library, Playwright | Calculation/state tests, UI behavior, and complete user flows |
| Quality | TypeScript strict, ESLint, Prettier, diff review | Checks plus a human-readable review standard |
| Privileged jobs | Cloud Functions only when needed | Add for concrete server-only work, such as secure account cleanup |

Start without Redux, a separate REST server, SSR, or a second local synchronization database. Reconsider a choice only when a demonstrated requirement warrants it. These are implementation decisions, not recovered facts about the APK.

## Data ownership

Bundle the 510-entry factual catalog as a versioned static asset. This avoids fetching every catalog row from Firestore whenever the user opens the library. User-created exercises belong to their account.

Proposed Firestore paths:

- `users/{uid}`: profile and preferences.
- `users/{uid}/routines/{routineId}`: routine metadata and ordered exercise targets.
- `users/{uid}/sessions/{sessionId}`: session state, timestamps, routine/exercise snapshots, notes.
- `users/{uid}/sessions/{sessionId}/sets/{setId}`: individual logged sets with stable IDs.
- `users/{uid}/bodyWeights/{entryId}`: weight entries and observation dates.
- `users/{uid}/customExercises/{exerciseId}`: personal exercise definitions.

Keep the initial model explicit. Define required fields, measurement units, allowed status transitions, and write permissions before building UI forms. Snapshot routines when starting a session so later edits do not rewrite history. Use stable IDs when retrying writes.

Store individual sets separately to reduce document-level collisions. A stable ID makes a repeated write to that set addressable; it does not solve concurrent edits to the same set. Start with one device owning an active workout. If another device opens it, show a deliberate takeover/read-only choice. Model and test interrupted takeovers rather than assuming offline updates acquire a lock.

## Offline behavior

Firestore's web persistence must be configured explicitly. Ask whether the device is trusted before retaining private data. A previously authenticated user should be able to continue a cached workout offline. First Google sign-in still needs a connection.

Use SDK metadata to display pending writes and cache-derived reads. A successful UI update is not proof that the cloud acknowledged it. Avoid waiting for cloud acknowledgment before allowing another set offline. Keep queued writes visible and handle rejection when connectivity returns.

Firestore uses last-write-wins for multiple updates to the same document. Batched writes can be queued offline; transactions need a network connection. Keep active-workout flows compatible with those constraints. Test retries, reconnects, account switching, and the configured cache mode on the actual Pixel.

Trusted-device submission receipts in tab session storage retain intended values only to expose rejected or replaced queued writes after reload. They never replay writes, merge state, or synchronize devices; Firestore still owns the queue. Receipts are verified against server documents before sign-out and can be downloaded for manual recovery. They are ephemeral and do not replace backups.

Persistent cache and the PWA shell cache are different. Verify both. A new browser cannot use data it never downloaded. Maintain versioned JSON export/restore so cloud synchronization is not the only recovery path.

## Timer behavior

Store start, pause, resume, and deadline timestamps. Render the timer from timestamps instead of counting interval callbacks. Recalculate on foregrounding and reload. Update the cloud for meaningful state changes, not each timer tick. Precise screen-off alarms need a separate platform feasibility test.

## Rules and deployment

Firestore rules must enforce owner-only private access and validate document fields. Authentication alone is insufficient. Test denied cross-user reads, writes, collection queries, malformed records, and unauthenticated operations. Avoid broad recursive writes that skip schema checks. Use the emulator's real rules engine before production.

Google login needs the real provider and authorized-domain configuration. Emulator identity tests do not establish real OAuth behavior. Test production-like login separately once a Firebase project is connected.

Firebase Hosting is the initial target for the static build. Firebase App Hosting is not needed for this architecture. Cloud Storage and Functions are optional later dependencies; verify their current billing requirements before enabling them. Use bundled/static content initially, with provenance recorded for every shipped media asset. Do not promise zero cost; check project quotas and usage at deployment.

## Code layout

Create folders when their implementations exist:

- `src/features/auth`, `catalog`, `routines`, `session`, `history`, `progress`, and `settings`.
- `src/lib/firebase.ts` for SDK initialization and emulator selection.
- `src/domain` for shared units, calculations, and session transitions that warrant independent tests.
- `src/components` for components actually shared between screens.

Use direct SDK calls in small feature-owned data modules. Avoid adding an abstract repository/service stack before a concrete requirement appears. Keep user-facing screens free of decompiler/provider details.

## Sources

- https://firebase.google.com/docs/auth/web/google-signin
- https://firebase.google.com/docs/firestore/manage-data/enable-offline
- https://firebase.google.com/docs/firestore/manage-data/transactions
- https://firebase.google.com/docs/rules/basics
- https://firebase.google.com/docs/emulator-suite
- https://firebase.google.com/docs/hosting
- https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024
