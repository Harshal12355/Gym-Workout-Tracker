# Nutrition back-end review

Scope: firestore.rules and tests/rules.test.ts diff, src/domain/nutritionTargets.ts, nutrition.ts, foodParse.ts, src/features/food/api.ts and aiParse.ts, backup and erasure changes.

Checks run: `npm run typecheck` clean, `npm run lint` clean, 5 nutrition/food/AI test files 106/106 pass. The rules suite was not run (the emulator is up on :8080, but I was told not to start or stop servers and did not run it against the live one).

## 1. Firestore rules (score 4/5, no blocker)

- Access control: all three new paths use `owner(uid)`. There is no wildcard under `settings`, so `settings/{anything-else}` is denied by default. Cross-user and unauthenticated reads and writes are denied, and the tests cover it.
- Key injection: `hasOnly` plus `hasAll` on every document and on the nutrients and targets maps. `data.id == path id` is enforced. `createdAt` is immutable on update. Create and update share one validator, so there is no create-to-update bypass.
- `nut()` without `is number`: sound. For a string, bool, map, list or timestamp, `v == null` is false and `v >= 0` is an evaluation error. Every call site sits in an `&&` chain, so an error denies the write. The author's logic is correct. NaN fails `>= 0` and Infinity fails `<= max`. All 26 keys are covered (I counted them against the key list). The suite tests string and bool values only. Map-valued, list-valued, NaN and Infinity cases are untested (see item 2 below).
- Size bounds: name 160, ref 64, ingredients at most 40, nutrients limited to 26 keys with per-unit maxima. Ingredient elements are not validated by the rules (the client does that). A signed-in owner can store large ingredient maps up to the 1 MiB document limit. This only affects the owner's own storage, so it is low risk.
- `get()` budget: the new paths make no `get()` or `getAfter()` calls. The existing session and set rules are unchanged.
- No weakening of workout rules. The diff only adds rules and widens `settings` from one document to exactly two.
- Minor: the date regex accepts 2026-02-31 (the client rejects it). `ref` may be an empty string, which is intended for quick adds.

## 2. Target maths

- Mifflin–St Jeor: correct (10w + 6.25h − 5a + 5 for men, −161 for women).
- Activity multipliers 1.2, 1.375, 1.55, 1.725, 1.9: standard.
- Goal adjustments: rate × 7700 / 7 is correct. The deficit floor is 1200 for women and 1500 for men. Surplus is capped at 500.
  - Low: `Math.max(tdee - deficit, minKcal)` (nutritionTargets.ts:93) can raise a "lose" target above maintenance when TDEE is under the floor. Clamp to `Math.min(tdee, ...)`.
- Protein: 1.6, 1.8 or 2.0 g/kg, +0.2 for lifting, capped at 35% of kcal. Fat is the larger of 27% of kcal and 0.6 g/kg. Carbs are the remainder, floored at 0. Reasonable. If protein plus fat exceed kcal, the macros total more than kcal. Edge case only.
- Age 18 (`minAge` = 18, `ageBand`, nutritionTargets.ts:56 and :178): 18-year-olds get 19–30 values, but the 14–18 DRIs differ. The table below lists them. Either set `minAge` to 19 or add a 14–18 band.

### DRI table check

The ODS site returned HTTP 403 to automated fetches (nutrientrecommendations.aspx and the Vitamin D, Potassium and Magnesium fact sheets), and I did not try to get around that. The values were therefore checked against the NASEM DRI tables as I know them, not re-read live. Re-verify against these URLs by hand:

- https://ods.od.nih.gov/HealthInformation/nutrientrecommendations.aspx
- https://ods.od.nih.gov/factsheets/<Nutrient>-HealthProfessional/
- Potassium: NASEM 2019 sodium and potassium report. Sodium CDRR 2300 mg is from the same report.

Result for ages 19 and over, every row in the `dri` table plus sodium: **no wrong values found.**
Checked rows: fibre 25/25/21/21 (F) and 38/38/30/30 (M); potassium 2600 (F) and 3400 (M); calcium; iron 18/18/8/8 (F) and 8 (M); magnesium 310/320 (F) and 400/420 (M); phosphorus 700; zinc 8/11; A 700/900; C 75/90; D 15, 20 at 71+; E 15; K 90/120; thiamin 1.1/1.2; riboflavin 1.1/1.3; niacin 14/16; B6 1.3/1.3/1.5/1.5 (F) and 1.3/1.3/1.7/1.7 (M); folate 400; B12 2.4; sodium CDRR 2300.

| Nutrient | Code value at age 18 | Correct value (14–18 y) |
|---|---|---|
| Calcium | 1000 | 1300 |
| Iron | F 18, M 8 | F 15, M 11 |
| Magnesium | F 310, M 400 | F 360, M 410 |
| Phosphorus | 700 | 1250 |
| Zinc | F 8, M 11 | F 9, M 11 |
| Vitamin C | F 75, M 90 | F 65, M 75 |
| Vitamin K | F 90, M 120 | 75 for both |
| Thiamin | F 1.1, M 1.2 | F 1.0, M 1.2 |
| Riboflavin | F 1.1, M 1.3 | F 1.0, M 1.3 |
| B6 | 1.3 for both | F 1.2, M 1.3 |
| Potassium | F 2600, M 3400 | F 2300, M 3000 |
| Fibre | F 25, M 38 | F 26, M 38 |

## 3. API, backup, parsing, AI

- `api.ts` writes match the rules. `cleanNutrients` sorts keys, and the recovery receipt compares per top-level key with `JSON.stringify`. Top-level order does not matter, and nested maps (nutrients, targets, ingredient `fdcId, grams, name`) are written in alphabetical order, which matches how the server returns them. Optional `servings` and `cookedWeightG` are deleted when undefined. The client validators mirror the rules.
- Erasure: foodEntries, recipes and `settings/nutrition` are included. Batches of 400 are used, as before.
- Backup (backup.ts, restore.ts): nutrition is exported, but restore silently skips it. A restore on a fresh account loses all food data. The UI should say so, or restore should import it. It is a known TODO in the code.
- `aiParse.ts`:
  - Response validation is good. It uses JSON.parse in a try block, checks each item, caps the item count and grams, and drops bad rows.
  - App Check is not initialised: no break. The SDK only sets `getAppCheckToken` when `ai.appCheck` exists (@firebase/ai 3.1.0, index.esm.js:1344–1350). Requests go out without the header. If AI Logic enforcement is later turned on, they will be rejected and show "isn't switched on yet".
  - `AI_PARSE_MODEL = "gemini-3.8-flash"` (aiParse.ts:12) could not be verified here. Confirm the id on the Firebase AI Logic models page, because a wrong id fails at runtime with a message that looks like "isn't switched on".
- `foodParse.ts`: fractions, decimal commas and unit mapping look correct, and tests pass. A bare "2 eggs" puts the word in the food name, which is intended.

## Must-fix

1. aiParse.ts:12: verify the model id.
2. tests/rules.test.ts: add map-valued, list-valued, NaN and Infinity nutrient cases. They should deny, but nothing proves it.
3. nutritionTargets.ts:56 and :178: age 18 uses the wrong DRIs. Set `minAge` to 19 or add a 14–18 band.
4. Restore ignores nutrition data. Document it in the UI or implement the import.
5. Low: clamp the lose floor to at most TDEE (nutritionTargets.ts:93).
