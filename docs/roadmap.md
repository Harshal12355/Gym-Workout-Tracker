# Investigation and build roadmap

## Status

M0 tooling and M2 local workout flow are implemented. M1 has explicit contracts and expanded static evidence, and previous-set values are now built; device-only questions remain open in research/core-contracts.md. M3 has started: the plate calculator and Epley 1RM estimator are built from the static pass in research/m3-calculators.md. No production Firebase resources or deployment were created. See docs/validation.md for executed checks.

## M0: complete locally — establish the destination environment

- Confirm the APK checksum and catalog ID uniqueness.
- Load the requested skills from the pinned sources.
- Prepare REA, verify the live MCP tool schemas, and restore saved evidence.
- Choose an initial repository baseline for diff reviews.
- Scaffold one React/TypeScript/Vite app with strict checking, formatting, and test scripts.
- Configure Firebase Auth/Firestore emulators and local demo configuration.

Exit: local app and emulators run; the REA connection works; input hashes match.

## M1: contracts specified; runtime gaps open — trace routine and session behavior

Trace routine creation, duplication, exercise ordering, set targets, rest settings, and saving. Inspect session start, previous-set values, completion, pause/resume, finish/discard, history persistence, and routine snapshots. Inspect relevant assets and configuration alongside code. Link method and caller evidence to every implementation decision.

Exit: routine/session field contracts, user flows, and recovery cases are specified. Unknowns are explicit; selected runtime observations are requested only when necessary.

## M2: implemented locally — build a complete workout loop

Build Google-login integration, the catalog, an editable routine, a real session logger, the timer, session recovery, and history. Use Firestore UID-scoped paths and owner rules from the beginning. Build usable mobile inputs, not a dashboard full of placeholder totals.

Exit: a user can authenticate in the local test environment, create a routine, log sets, refresh/resume, finish, and reopen the saved history. Another user cannot access those records. Real Google OAuth remains a separate connected-project check.

## M3: in progress — complete reference-app coverage

Continue the feature ledger across supersets, custom exercises, plate calculations, estimated 1RM, records, progression, muscle-frequency views, workout generation/regeneration, equipment settings, units, voice/timer options, backup/export, localization, and account/data actions. Record ad/billing dependencies without rebuilding gates that the personal app does not need.

Use code/resource evidence for rules and representative device observations for UI, timings, downloaded content, and premium-only behavior. The APK does not contain the original server implementation. Existing premium access can supply device observations; it does not provide server source or media reuse rights.

Exit: every relevant user-facing feature is specified, implemented, deliberately deferred with a reason, or blocked by a named missing observation. A manifest activity count is not a screen-completeness metric.

## M4: offline use, sync, backup, and correctness

Test:

1. Reload immediately after logging a set; it survives once.
2. Continue a cached session offline; reconnect and confirm its writes.
3. Reject access between two different UIDs.
4. Resume timer state after backgrounding and reload.
5. Preserve old sessions when a routine or exercise is edited.
6. Switch displayed units without repeated rounding drift.
7. Handle simultaneous tabs/devices with an explicit active-session policy.
8. Export and restore a versioned backup into a clean account/database.
9. Handle rejected cloud writes and interrupted completion without silent loss.
10. Clear or isolate the intended private cache during account switching.

Exit: defined calculation examples and recovery tests pass. Any unavailable browser/native feature is documented with a working fallback.

## M5: cleanup and deployment

- Run type checking, lint, format checking, meaningful unit tests, emulator rules tests, and browser end-to-end tests.
- Review each final diff with Ponytail and code Deslop criteria; preserve legitimate validation and error handling.
- Check UI accessibility and complete a Pixel walkthrough.
- Connect the selected Firebase project, confirm its region/configuration/quotas, deploy rules and the hosting build, then verify real Google sign-in and data isolation.
- Record the deployed URL and exact remaining limits only after deployment succeeds.

Exit: a real hosted app supports the complete workout loop on the Pixel, with confirmed Google login and verified Firestore access control. No claim of full parity is made while required feature questions remain open.

## Quality review for every completed change

Check behavior, types, authorization, failure/recovery paths, naming, dependency need, and the final diff. Keep documentation consistent with the implementation. Prefer one owner for a piece of state or logic, and fix its cause when a bug affects several callers. Avoid writing elaborate frameworks for future possibilities.
