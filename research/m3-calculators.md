# Plate calculator and 1RM estimates

Static REA pass on 2026-11-28 against the recorded APK hash. Request files are `requests/m3-*.json`; returned evidence IDs are listed in `evidence/M3_Calculators_Index.json`, and the accumulated checkpoint is `evidence/M3_Calculators_Evidence.json`. The APK was not run.

## Static observations

- Classes found by search: `feature.logger.plate.GymPlateCalculatorActivity`, `PlateCalculatorViewModel`, `PlateAdapter`; `me.OneRmModifyActivity`; `guide.vm.OneRmSettingVM`; `feature.logger.reuslt.PersonalRecordInfo` (sic).
- Default plates, `cl2.A(boolean)` (`ev_12c35773…`): kg 0.5, 1, 1.5, 2, 2.5, 5, 10, 15, 20, 25; lb 2.5, 5, 10, 25, 35, 45.
- Enabled plates, `GymPlateCalculatorActivity.L` (`ev_1bb503a2…`): read from the `available_plates_kg` / `available_plates_lb` preference; every plate is enabled when the stored list is empty.
- Loading, `GymPlateCalculatorActivity.O` (`ev_eac9a1c3…`): inputs are bar weight and target weight. If either is not positive, the target is below the bar, or no plate is enabled, nothing is loaded. Otherwise the enabled plates are sorted (comparator `zc4`, direction not inspected) and, for each starting plate, plates are added in pairs greedily until the remainder is smaller than the next pair, with at most 7 plates per side. When the remainder is not zero, the screen shows the closest loaded weight with the unit.
- 1RM estimate, `eh5.d(int, Number)` (`ev_2502ec00…`): one repetition returns the weight; otherwise `weight × (1 + reps / 30)` (Epley). `eh5.b` (`ev_1bfcc4fa…`) passes `weight + leftWeight` and the set's real reps.
- Max-1RM record, `t01.a0` (`ev_1f745dc0…`): per exercise, the maximum estimate over all non-warm-up rounds; warm-up rounds count as 0. `PersonalRecordInfo` also carries max weight, volume, duration and value with deltas.
- `OneRmModifyActivity` is a settings screen that saves values and can open workout regeneration. It does not hold the estimate formula.

## Our design choices

- Estimated 1RM uses the same Epley formula, with 1 rep returning the weight. Reps are 1–1000 as already validated; estimates for more than 12 reps are shown but labelled less reliable (our choice; the reference shows no such label in the inspected code).
- The plate calculator loads pairs from heaviest to lightest, tries each starting plate the same way, and keeps the heaviest load not above the target, preferring fewer plates on ties. It keeps the 7-plates-per-side cap. Weights are compared in hundredths to avoid floating-point remainders.
- Plates and bar default per unit (bar 20 kg / 45 lb is our default; the reference bar default was not inspected). Plate availability is kept on the device for now; Firestore settings arrive with the M3 equipment/units work.

## Runtime gaps

Bar default, comparator direction, the exact message text, and how the reference picks between equal loads need a device observation. These do not block our implementation.
