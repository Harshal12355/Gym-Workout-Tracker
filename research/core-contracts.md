# Routine and workout contracts

## Evidence boundary

The supplied APK hash and all 510 unique catalog IDs were verified locally. REA 6.10.1, revision `21cfc809bc9465b4c39d0f14874bdbbd58159f44`, runs with its matched JADX 0.8.0 engine. Discovery advertises 274 tools. Eight saved evidence records were imported before further inspection. `evidence/Core_Workout_Evidence.json` contains the accumulated checkpoint; `evidence/Core_Workout_Index.json` maps each new request to its returned evidence ID. No Android runtime was connected.

## Static observations

- Routine persistence: `jw2.a` serializes ordered exercises (`actionId`, unit, index, superset flags) and rounds (reps, original/current/left weight, log-set type). `jw2.h` reconstructs those rows and uses defaults for absent optional fields. This supports ordered targets; it does not prove every editor default.
- Routine gate: `jw2.f(workout, boolean)` checks existing count `>= 4` only when the boolean is true and `m83.e()` is false. Six static incoming using nodes were found. `ju2.invokeSuspend` case 2 clones a history workout, assigns a fresh template ID/title, and calls `f(..., true)`. `b01.invokeSuspend` includes a corresponding history-detail flow. `jj.a` calls `f(..., false)` on a separate save path. This establishes caller-dependent gating, not universal runtime entitlement.
- Cloning: `GymWorkout.cloneObj()` allocates a new exercise list with cloned exercises and retains the draft/history flags. `GymExerciseRound.cloneObj` copies round data. Historical previous-round data has a separate `historyRound` field; its getter alone does not establish which history wins or how defaults propagate.
- Session model: `GymWorkout` inventories include start/original-start/away/duration timestamps, exercise/round positions, draft/history flags and manual-time flags. `GymExerciseRound` inventories include reps, weight, completion/timing/focus state, and prior-round fields.
- Session interaction: `GymExerciseActivity.onBackPressed` has explicit paths to pause and exit activities and checks whether rounds have finished. `N()` distinguishes a logged workout from a quit/discard path. `onSaveInstanceState` does not itself serialize the workout; `onPause` schedules other work, so Android bundle methods alone do not establish durable recovery.
- Timer calculation: `GymExerciseVm.x(boolean)` derives displayed seconds from a current/paused time minus workout start time and an accumulated offset, divided by 1000. `u(pi9)` includes start-time changes and set/round focus branches. These are static observations; screen-off alarm behavior remains unknown.
- History: `HistoryDetailActivity.D()` includes links back to the logger and editing/renaming paths. The app's history is not assumed immutable merely because the screen exists. Our own session snapshots are immutable by design.

Some large synthetic caller methods fell back to smali; their representation and truncation status remain in the evidence. No decompiled body is shipped as application code.

## Our M2 data contract

All private paths begin `users/{uid}`. Required fields and bounds are enforced in `firestore.rules`; client types and validation live in `src/domain/workout.ts`.

| Document | Contract |
| --- | --- |
| `routines/{id}` | ID, name (1–160 characters), kg/lb, creation/update epoch milliseconds |
| `routines/{id}/exercises/{id}` | Catalog ID, factual name, order (0–49), 1–20 sets, 1–1000 target reps, 0–3600 rest seconds |
| `sessions/{id}` | Routine ID/name/unit snapshot, active/completed/discarded status, start/end/pause/accumulated-pause/rest-deadline timestamps, writer ID and monotonically increasing takeover version |
| `sessions/{id}/exercises/{id}` | Frozen exercise targets created atomically with the session; later routine edits cannot change them |
| `sessions/{id}/sets/{exerciseId}_{index}` | Stable address, canonical kg (0–2000), 1–1000 whole reps, completion, writer ID/version |

Exercise subcollections refine the proposed embedded-target layout so rules can validate every exercise without unrolled array checks. Routine count is unrestricted; per-document/target bounds protect storage and usable form limits.

## Flow and recovery choices

Choose trusted-device persistence before login. Create a named routine, select/filter/reorder exercises, set targets, save, then start. Logging a set writes its stable record and the rest deadline in a batch. The edit icon indicates the SDK has reflected that local set; cloud confirmation is separate. Pausing freezes workout elapsed time; rest uses a wall-clock deadline and continues while paused. Finish requires at least one logged set in the UI; partial routines can be finished. Discard marks history explicitly. Terminal sessions and their sets are sealed by rules.

Routine saving waits for acknowledgment and says so; an already cached workout can log, pause, finish, reload, and reconnect offline. A previously unseen routine/session cannot be fetched offline. Transient unsaved form text is not a logged set.

One device writes a session. Another device is read-only until an online transaction increments its writer version. Old versions are rejected, including controls that become no-ops. This is a conflict boundary, not an authenticated per-device identity or a distributed offline lock. Simultaneous independent starts still need M4 arbitration.

Firestore owns all synchronization. Small submission receipts on trusted devices retain intended values in tab session storage solely for rejection recovery after reload; they never replay writes. On reconnect, receipts are checked against server documents. Rejected/replaced values remain downloadable and block sign-out until reviewed. Sign-out freezes new writes, drains admitted writes, verifies receipts, terminates Firestore and clears its cache before switching identity. Browser storage clearing or tab closure can remove those receipts; versioned backups remain M4 work.

## Unresolved reference behavior

Device observations are still needed for exact routine/editor defaults, previous-set precedence, finish/edit/discard presentation, pause versus rest behavior, Android process death, background alarms, live premium offerings, and server-generated routines. Our contracts are independently chosen where those observations are absent. M1 specifies the implementable local flow; it does not close those runtime gaps or establish full reference parity.
