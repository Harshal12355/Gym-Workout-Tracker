# Supersets, muscle frequency and rest alerts

Static REA pass on 2026-11-28. Requests: `requests/m3-sprint2-*.json`, `requests/m3-superset-bodies.json`. Evidence IDs: `evidence/M3_Sprint2_Index.json`; checkpoint: `evidence/M3_Sprint2_Evidence.json`. The APK was not run.

## Static observations

- Supersets: `GymExercise` has `supersetPk`, `originSupersetPk`, `inSuperset` and `supersetHead`. `GymAddOrCreateSupersetActivity` builds a selection list; `SupersetViewModel.h` toggles exercise keys in and out of the selection. Choosing an exercise that `zq2.f` marks as non-free opens the `superset_create` purchase flow instead of selecting it.
- Muscle frequency: only `model.MuscleInfo` (id, name, name key) and the guide's `FrequencyItemView` / `WorkoutFrequencyItemSelectView` were found by name; `MuscleInfo`'s constructor has one static caller, `ad4.b`. The counting rule behind the reference map was not traced.
- Rest alerts: class-name searches for sound, vibration, countdown and rest returned no app classes (names are obfuscated). Alert behaviour is unknown statically.
- Backup/export: no class names matched. Not traced.

## Our design choices

- Supersets group consecutive routine exercises with a shared group ID. The rest timer starts after a set of the group's last exercise. No exercise is gated.
- Muscle frequency counts completed sets per catalog body part over 7 and 30 days, from the bundled factual catalog.
- Rest alerts vibrate and/or beep when the countdown reaches zero while the workout screen is visible. Background alerts with the screen off are not attempted in the web app.

## Runtime gaps

The reference superset rest rule and logging order, the muscle map's counting window, and its alert sounds need device observation.

## Muscle tags (2026-11-29)

`assets/workout/muscle.json` lists 16 muscles (ids 1–16), loaded by `ad4.b` (`ev_c9ea288c…`). The per-exercise tag ids recorded in `exercise_inventory.csv` run 1–29 and do not line up with that list (for example Diamond Push-up carries 13 and 20, and 13 is "lower back"), so they belong to a different, unpublished tag set. We do not guess their names: muscles shown in the app come from Free Exercise DB for mapped exercises and fall back to our existing body parts otherwise.
