import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  cmToFeetInches,
  feetInchesToCm,
  kgToLb,
  lbToKg,
} from "../../domain/foodLog";
import {
  activityMultipliers,
  computePlan,
  validateNutritionSettings,
  type Activity,
  type MacroTargets,
  type NutritionGoal,
  type NutritionSettings,
  type Sex,
} from "../../domain/nutritionTargets";
import { readDefaultUnit } from "../settings/preferences";
import { useProfile } from "../settings/profile";
import { reportFailure, saveNutritionSettings } from "./api";
import { useNutrition } from "./useNutrition";

const activityText: Record<Activity, [string, string]> = {
  sedentary: ["Sedentary", "Desk job, little exercise."],
  light: ["Light", "Exercise 1–3 days a week."],
  moderate: ["Moderate", "Exercise 3–5 days a week."],
  active: ["Active", "Hard exercise 6–7 days a week."],
  very_active: ["Very active", "Hard daily exercise plus a physical job."],
};
const goalText: Record<NutritionGoal, string> = {
  lose: "Lose weight",
  maintain: "Maintain weight",
  gain: "Gain weight",
};
const paceOptions = [0.25, 0.5, 0.75, 1];
const thisYear = new Date().getFullYear();

interface Form {
  sex: Sex;
  birthYear: string;
  cm: string;
  feet: string;
  inches: string;
  weight: string;
  activity: Activity;
  goal: NutritionGoal;
  rate: string;
  manual: boolean;
  kcal: string;
  protein: string;
  carbs: string;
  fat: string;
}

function initialForm(
  settings: NutritionSettings | null,
  pounds: boolean,
): Form {
  const base: Form = {
    sex: "female",
    birthYear: "",
    cm: "",
    feet: "",
    inches: "",
    weight: "",
    activity: "moderate",
    goal: "maintain",
    rate: "",
    manual: false,
    kcal: "",
    protein: "",
    carbs: "",
    fat: "",
  };
  if (!settings) return base;
  const { feet, inches } = cmToFeetInches(settings.heightCm);
  const targets = settings.targets;
  return {
    ...base,
    sex: settings.sex,
    birthYear: String(settings.birthYear),
    cm: String(settings.heightCm),
    feet: String(feet),
    inches: String(inches),
    weight: String(pounds ? kgToLb(settings.weightKg) : settings.weightKg),
    activity: settings.activity,
    goal: settings.goal,
    rate: settings.rate == null ? "" : String(settings.rate),
    manual: Boolean(targets),
    kcal: targets ? String(targets.kcal) : "",
    protein: targets ? String(targets.protein_g) : "",
    carbs: targets ? String(targets.carbs_g) : "",
    fat: targets ? String(targets.fat_g) : "",
  };
}

/** `saved` is the stored profile with the form it produced: an untouched field keeps its stored value instead of a unit round trip. */
function toSettings(
  form: Form,
  pounds: boolean,
  saved?: { settings: NutritionSettings; form: Form } | null,
): NutritionSettings {
  const weight = Number(form.weight);
  const sameHeight =
    saved &&
    (pounds
      ? form.feet === saved.form.feet && form.inches === saved.form.inches
      : form.cm === saved.form.cm);
  const sameWeight = saved && form.weight === saved.form.weight;
  const settings: NutritionSettings = {
    sex: form.sex,
    birthYear: Number(form.birthYear),
    heightCm: sameHeight
      ? saved.settings.heightCm
      : pounds
        ? feetInchesToCm(Number(form.feet), Number(form.inches || 0))
        : Number(form.cm),
    weightKg: sameWeight
      ? saved.settings.weightKg
      : pounds
        ? lbToKg(weight)
        : weight,
    activity: form.activity,
    goal: form.goal,
    rate: form.goal !== "maintain" && form.rate ? Number(form.rate) : null,
    targets: null,
  };
  if (form.manual)
    settings.targets = {
      kcal: Number(form.kcal),
      protein_g: Number(form.protein),
      carbs_g: Number(form.carbs),
      fat_g: Number(form.fat),
    };
  return settings;
}

function SetupForm({
  uid,
  existing,
}: {
  uid: string;
  existing: NutritionSettings | null;
}) {
  const navigate = useNavigate();
  const pounds = readDefaultUnit() === "lb";
  const { profile } = useProfile(uid);
  const [form, setForm] = useState(() => initialForm(existing, pounds));
  const [saved] = useState(() =>
    existing
      ? { settings: existing, form: initialForm(existing, pounds) }
      : null,
  );
  const [error, setError] = useState("");
  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((previous) => ({ ...previous, [key]: value }));

  // Preview from the equations alone, so the manual boxes can start from the calculated numbers.
  let calculated: MacroTargets | null = null;
  let maintenance = 0;
  const draft = toSettings({ ...form, manual: false }, pounds, saved);
  try {
    validateNutritionSettings(draft, new Date());
    const plan = computePlan(draft, profile?.goal, new Date());
    calculated = plan.macros;
    maintenance = Math.round(plan.tdee);
  } catch {
    // Incomplete form: no preview yet.
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const settings = toSettings(form, pounds, saved);
    try {
      validateNutritionSettings(settings, new Date());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Check your details.");
      return;
    }
    reportFailure(saveNutritionSettings(uid, settings));
    navigate("/food");
  }

  function startManual(checked: boolean) {
    setForm((previous) => ({
      ...previous,
      manual: checked,
      ...(checked && calculated && !previous.kcal
        ? {
            kcal: String(calculated.kcal),
            protein: String(calculated.protein_g),
            carbs: String(calculated.carbs_g),
            fat: String(calculated.fat_g),
          }
        : {}),
    }));
  }

  const shown = form.manual
    ? toSettings(form, pounds, saved).targets
    : calculated;

  return (
    <form className="foodForm" onSubmit={submit}>
      <label>
        Sex (used in the calorie equation)
        <select
          value={form.sex}
          onChange={(event) => set("sex", event.target.value as Sex)}
        >
          <option value="female">Female</option>
          <option value="male">Male</option>
        </select>
      </label>
      <label>
        Birth year
        <input
          type="number"
          inputMode="numeric"
          min={1900}
          max={thisYear - 18}
          value={form.birthYear}
          onChange={(event) => set("birthYear", event.target.value)}
        />
      </label>
      {pounds ? (
        <div className="foodPair">
          <label>
            Height (ft)
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={8}
              value={form.feet}
              onChange={(event) => set("feet", event.target.value)}
            />
          </label>
          <label>
            Height (in)
            <input
              type="number"
              inputMode="decimal"
              min={0}
              max={11.9}
              value={form.inches}
              onChange={(event) => set("inches", event.target.value)}
            />
          </label>
        </div>
      ) : (
        <label>
          Height (cm)
          <input
            type="number"
            inputMode="decimal"
            min={50}
            max={260}
            value={form.cm}
            onChange={(event) => set("cm", event.target.value)}
          />
        </label>
      )}
      <label>
        Weight ({pounds ? "lb" : "kg"})
        <input
          type="number"
          inputMode="decimal"
          min={1}
          value={form.weight}
          onChange={(event) => set("weight", event.target.value)}
        />
      </label>
      <p className="hint">Units follow your default weight unit in Settings.</p>
      <fieldset className="foodChoices">
        <legend>Activity</legend>
        {(Object.keys(activityMultipliers) as Activity[]).map((level) => (
          <label key={level} className="foodChoice">
            <input
              type="radio"
              name="activity"
              checked={form.activity === level}
              onChange={() => set("activity", level)}
            />
            <span>
              <strong>{activityText[level][0]}</strong>
              <small>{activityText[level][1]}</small>
            </span>
          </label>
        ))}
      </fieldset>
      <label>
        Goal
        <select
          value={form.goal}
          onChange={(event) => set("goal", event.target.value as NutritionGoal)}
        >
          {(Object.keys(goalText) as NutritionGoal[]).map((goal) => (
            <option key={goal} value={goal}>
              {goalText[goal]}
            </option>
          ))}
        </select>
      </label>
      {form.goal !== "maintain" && (
        <label>
          Pace (optional)
          <select
            value={form.rate}
            onChange={(event) => set("rate", event.target.value)}
          >
            <option value="">Standard</option>
            {paceOptions.map((rate) => (
              <option key={rate} value={rate}>
                {rate} kg ({kgToLb(rate)} lb) a week
              </option>
            ))}
          </select>
        </label>
      )}
      <section className="foodTargetCard" aria-label="Your daily targets">
        <h2>Your daily targets</h2>
        {shown ? (
          <>
            <p className="foodBigNumber">
              {Math.round(shown.kcal)} <small>kcal a day</small>
            </p>
            <p>
              Protein {Math.round(shown.protein_g)} g · Carbs{" "}
              {Math.round(shown.carbs_g)} g · Fat {Math.round(shown.fat_g)} g
            </p>
            {!form.manual && (
              <p className="hint">
                About {maintenance} kcal keeps your weight steady.
              </p>
            )}
          </>
        ) : (
          <p>Fill in the details above to see your targets.</p>
        )}
      </section>
      <label className="checkRow">
        <input
          type="checkbox"
          checked={form.manual}
          onChange={(event) => startManual(event.target.checked)}
        />
        Set my own targets
      </label>
      {form.manual && (
        <div className="foodPair">
          <label>
            Calories (kcal)
            <input
              type="number"
              inputMode="numeric"
              value={form.kcal}
              onChange={(event) => set("kcal", event.target.value)}
            />
          </label>
          <label>
            Protein (g)
            <input
              type="number"
              inputMode="numeric"
              value={form.protein}
              onChange={(event) => set("protein", event.target.value)}
            />
          </label>
          <label>
            Carbs (g)
            <input
              type="number"
              inputMode="numeric"
              value={form.carbs}
              onChange={(event) => set("carbs", event.target.value)}
            />
          </label>
          <label>
            Fat (g)
            <input
              type="number"
              inputMode="numeric"
              value={form.fat}
              onChange={(event) => set("fat", event.target.value)}
            />
          </label>
        </div>
      )}
      <p className="hint">
        Estimates, not medical advice. Based on the Mifflin–St Jeor equation and
        US Dietary Reference Intakes.
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <button type="submit">Save targets</button>
    </form>
  );
}

export function FoodSetup({ uid }: { uid: string }) {
  const { loading, error, settings } = useNutrition(uid);
  return (
    <>
      <Link className="back" to="/food">
        ← Food
      </Link>
      <h1>Nutrition setup</h1>
      <p>Tell us a little about you to set daily calorie and macro targets.</p>
      {error && (
        <p role="alert" className="error">
          Could not load your settings: {error}
        </p>
      )}
      {loading ? (
        <p role="status">Loading…</p>
      ) : (
        <SetupForm uid={uid} existing={settings} />
      )}
    </>
  );
}
