# Investigation state

## Selected artifact

- File: `reference/Gym_Workout-1.6.5.apk`.
- Package: `gymworkout.gym.gymlog.gymtrainer`.
- Version: 1.6.5, code 64.
- SHA-256: `be7b675576faedbc73bb042ad9dbecf57eaffcd6bae56072ac563a736f314204`.

## Existing work

Direct APK analysis decoded 510 matching English text/attribute records, 16 language catalogs, and 47 equipment entries. `catalog/exercises.json` contains factual names/equipment/body parts. The original text instructions, videos, illustrations, and decompiled code are not included in the product catalog.

Previous static code analysis indicated a four-custom-routine creation cap and a bundled access rule classifying 195 exercises as free and 315 as premium. These are reference-app baseline findings. They are not our app's feature gates and have not been checked against a live premium/free account. The existing workbook distinguishes evidence levels and device-testing status.

REA MCP successfully inspected the package, listed class members, recovered the `GymExercise.isFree` method body, searched for a class, saved an evidence bundle, and imported it into another session. The getter appears in decompiled Java as `getIsFree`; selectors must come from raw REA member inventories. The getter itself does not establish the full entitlement rule.

## REA pins

- Repository: https://github.com/morluto/rea
- Revision: `21cfc809bc9465b4c39d0f14874bdbbd58159f44`.
- Source-built version: 6.10.1.
- Android engine: jadx-headless-mcp 0.8.0.
- Engine SHA-256: `4b9a01c23845c123c217840182d2b5f2c26a7ca20dec3d08810b310fc80a2372`.
- Verified live catalog: 274 advertised tools; individual operations can require additional providers.

The earlier published-package test had an engine version mismatch. The pinned source build resolved it. Retain the pin and hash checks; do not patch out identity validation.

## Continuing with MCP

Read the live tool schemas. Import `research/evidence/REA_MCP_Evidence.json` through `import_evidence_bundle` to restore saved records. Original machine paths in imported observations remain historical provenance; select the current absolute APK path for new analysis. The bytes and hash should match.

The local MCP client reads a JSON array of requests, saves individual results, checkpoints state, and closes its connection. Inputs use absolute artifact paths. Build request files for the current environment instead of copying the old workspace paths from verification reports.

Initial trace seeds: routine-save logic near the class found by searching for `jw2`; `GymExercise`, `GymExerciseRound`, `GymExerciseActivity`, `GymTemplateEditActivity`, `RegenerateActivity`, `HistoryActivity`, and `HistoryDetailActivity`. Inspect classes/members before selecting raw methods and overloads.

Maintain `research/features.csv` with evidence, search scope, inference, runtime gaps, implementation status, and acceptance criteria. Use REA evidence IDs only for real returned records.

## Runtime gaps

The APK has not been launched in this environment. No Pixel or Android emulator is connected. Current subscription prices, premium screens, background behavior, media downloads, and server-driven recommendations remain unverified. Request a short representative walkthrough or an authorized device connection when it resolves a concrete question. No plan requires hundreds of exercise screenshots.

## Routine/session pass started in this folder

A new REA pass listed the routine-save method selector and all 121 reported method entries for `GymExerciseRound`. It then inspected `defpackage.jw2.f(GymWorkout, boolean)` and its incoming references. The routine-save body contains a conditional count `>= 4` gate, followed by mapping and persistence of a user workout. Caller semantics and downstream persistence still need tracing before this is a complete contract.

The new observations are saved in `research/evidence/Routine_Session_Inventory.json` and `research/evidence/Routine_Save_Trace.json`. The method-body summary has evidence ID `ev_7b30c34a8829325b43f711db92e0025706df411b09c7236e2ae75bdb489b6ac3`; its incoming-reference view has ID `ev_da59e4c332d9530579c33c1faa199552b532577572a29189b32d0a35304f3d33`. Parent records are in the checkpoint.

Portable request files can use paths relative to this project; the local client resolves the `path` argument before calling REA. Other path fields should be supplied as absolute paths.


## Destination M0–M2 pass (2026-11-28)

The Mac destination verified the APK checksum and 510 unique catalog IDs, restored the pinned REA build using Node 24.22.1 and JDK 21, discovered 274 live tools, imported eight original records, and expanded routine/caller/lifecycle/session-VM evidence. All returned IDs and accumulated evidence are preserved in `evidence/Core_Workout_Index.json` and `evidence/Core_Workout_Evidence.json`.

`core-contracts.md` separates static findings, implementation choices and runtime gaps. The React app now implements the M2 loop against Auth/Firestore emulators, including cached offline recovery, frozen history and rejected-write receipts. Validation results are in `../docs/validation.md`. Device behavior and real Google OAuth remain unverified.
