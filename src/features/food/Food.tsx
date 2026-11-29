import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { addDays, dayLabel, remainingText } from "../../domain/foodLog";
import {
  dateKey,
  isDateKey,
  meals,
  nutrientInfo,
  sumNutrients,
  type FoodEntry,
  type NutrientKey,
  type Nutrients,
} from "../../domain/nutrition";
import type { NutrientTarget } from "../../domain/nutritionTargets";
import { SyncStatus } from "../../components/SyncStatus";
import { LogWeight } from "../weight/LogWeight";
import { useFoodEntries } from "./api";
import { EntryDialog } from "./EntryDialog";
import { mealNames } from "./mealNames";
import { useNutrition } from "./useNutrition";
import "./food.css";

const ringRadius = 54;
const ringLength = 2 * Math.PI * ringRadius;

function CalorieRing({ eaten, target }: { eaten: number; target: number }) {
  const share = target > 0 ? Math.min(eaten / target, 1) : 0;
  const over = target > 0 && eaten > target;
  return (
    <div className="foodRing">
      <svg viewBox="0 0 140 140" aria-hidden="true">
        <circle className="ringTrack" cx="70" cy="70" r={ringRadius} />
        <circle
          className={over ? "ringFill over" : "ringFill"}
          cx="70"
          cy="70"
          r={ringRadius}
          strokeDasharray={`${share * ringLength} ${ringLength}`}
          transform="rotate(-90 70 70)"
        />
      </svg>
      <div className="ringText">
        <strong>{Math.round(eaten)}</strong>
        <span>{target > 0 ? `of ${Math.round(target)} kcal` : "kcal"}</span>
        {target > 0 && (
          <span className={over ? "over" : undefined}>
            {remainingText(eaten, target)}
          </span>
        )}
      </div>
    </div>
  );
}

function Bar({
  label,
  value,
  target,
  unit,
}: {
  label: string;
  value: number | null | undefined;
  target?: number;
  unit: string;
}) {
  const known = typeof value === "number";
  const share = known && target ? Math.min(value / target, 1) * 100 : 0;
  return (
    <div className="foodBar">
      <span>{label}</span>
      <div className="barTrack" aria-hidden="true">
        <div className="barFill" style={{ width: `${share}%` }} />
      </div>
      <span className="barValue">
        {known
          ? `${Math.round(value)}${target ? ` / ${Math.round(target)}` : ""} ${unit}`
          : "no data"}
      </span>
    </div>
  );
}

function formatAmount(value: number): string {
  if (value >= 100) return String(Math.round(value));
  return String(Math.round(value * 10) / 10);
}

function amountText(entry: FoodEntry): string {
  if (entry.source === "quick") return "Quick add";
  if (entry.servings !== undefined)
    return `${formatAmount(entry.servings)} ${entry.servings === 1 ? "serving" : "servings"}`;
  return `${Math.round(entry.grams)} g`;
}

function MicroRow({
  name,
  unit,
  value,
  partial,
  target,
}: {
  name: string;
  unit: string;
  value: number | null | undefined;
  partial: boolean;
  target?: NutrientTarget;
}) {
  const unknown = typeof value !== "number";
  const percent = !unknown && target ? (value / target.amount) * 100 : null;
  const limit = target?.kind === "limit";
  return (
    <li className="foodMicro">
      <span>{name}</span>
      <div className="barTrack" aria-hidden="true">
        <div
          className={
            limit && percent !== null && percent > 100
              ? "barFill over"
              : "barFill"
          }
          style={{ width: `${Math.min(percent ?? 0, 100)}%` }}
        />
      </div>
      <span className="barValue">
        {unknown ? (
          "no data"
        ) : (
          <>
            {partial ? "at least " : ""}
            {formatAmount(value)} {unit}
            {percent !== null && ` · ${Math.round(percent)}%`}
          </>
        )}
      </span>
    </li>
  );
}

function Micronutrients({
  entries,
  totals,
  targets,
}: {
  entries: FoodEntry[];
  totals: Nutrients;
  targets: Partial<Record<NutrientKey, NutrientTarget>>;
}) {
  return (
    <details className="foodMicros">
      <summary>Micronutrients</summary>
      <ul>
        {nutrientInfo.slice(4).map((info) => {
          const partial = entries.some(
            (entry) => typeof entry.nutrients[info.key] !== "number",
          );
          return (
            <MicroRow
              key={info.key}
              name={info.name}
              unit={info.unit}
              value={totals[info.key]}
              partial={partial && typeof totals[info.key] === "number"}
              target={targets[info.key]}
            />
          );
        })}
      </ul>
      <p className="hint">
        Percent of a daily target (sodium and saturated fat are limits). Foods
        with no value for a nutrient add nothing to it.
      </p>
    </details>
  );
}

export function Food({ uid }: { uid: string }) {
  const [params, setParams] = useSearchParams();
  const today = dateKey(new Date());
  const requested = params.get("date");
  const date = isDateKey(requested) ? requested : today;
  const day = useFoodEntries(uid, date);
  const nutrition = useNutrition(uid);
  const [editing, setEditing] = useState<FoodEntry | null>(null);

  const totals = sumNutrients(day.rows);
  const eaten = totals.kcal ?? 0;
  const goal = nutrition.plan?.macros;
  const go = (offset: number) =>
    setParams({ date: addDays(date, offset) }, { replace: true });

  return (
    <>
      <h1 className="srOnly">Food</h1>
      <div className="foodDay">
        <button
          type="button"
          className="iconButton"
          aria-label="Previous day"
          onClick={() => go(-1)}
        >
          <ChevronLeft size={20} />
        </button>
        <strong>{dayLabel(date, today)}</strong>
        <button
          type="button"
          className="iconButton"
          aria-label="Next day"
          onClick={() => go(1)}
        >
          <ChevronRight size={20} />
        </button>
      </div>
      {!nutrition.loading && !nutrition.settings && (
        <section className="foodCard foodSetupPrompt">
          <h2>Set your daily targets</h2>
          <p>
            Add your height, weight and goal to see calories and macros left
            each day.
          </p>
          <Link className="button" to="/food/setup">
            Set up nutrition
          </Link>
        </section>
      )}
      {(day.error || nutrition.error) && (
        <p role="alert" className="error">
          Could not load your food log: {day.error || nutrition.error}
        </p>
      )}
      <section className="foodCard foodSummary" aria-label="Daily summary">
        <CalorieRing eaten={eaten} target={goal?.kcal ?? 0} />
        <div className="foodMacros">
          <Bar
            label="Protein"
            value={totals.protein_g}
            target={goal?.protein_g}
            unit="g"
          />
          <Bar
            label="Carbs"
            value={totals.carbs_g}
            target={goal?.carbs_g}
            unit="g"
          />
          <Bar label="Fat" value={totals.fat_g} target={goal?.fat_g} unit="g" />
          <Bar
            label="Fiber"
            value={totals.fiber_g}
            target={nutrition.targets.fiber_g?.amount}
            unit="g"
          />
          <Bar
            label="Sodium"
            value={totals.sodium_mg}
            target={nutrition.targets.sodium_mg?.amount}
            unit="mg"
          />
        </div>
      </section>
      <SyncStatus states={[day]} loadingText="Loading food log…" />
      {meals.map((meal) => {
        const rows = day.rows.filter((entry) => entry.meal === meal);
        const kcal = sumNutrients(rows).kcal ?? 0;
        return (
          <section key={meal} className="foodCard" aria-label={mealNames[meal]}>
            <div className="foodMealHead">
              <h2>{mealNames[meal]}</h2>
              <span>{Math.round(kcal)} kcal</span>
            </div>
            {rows.length > 0 && (
              <ul className="foodEntries">
                {rows.map((entry) => (
                  <li key={entry.id}>
                    <button
                      type="button"
                      className="foodEntry"
                      aria-label={`Edit ${entry.name}`}
                      onClick={() => setEditing(entry)}
                    >
                      <span className="entryName">
                        {entry.name}
                        <small>{amountText(entry)}</small>
                      </span>
                      <span className="entryKcal">
                        {Math.round(entry.nutrients.kcal ?? 0)} kcal
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <Link
              className="button secondary"
              to={`/food/log?meal=${meal}&date=${date}`}
              aria-label={`Add food to ${mealNames[meal]}`}
            >
              <Plus size={18} />
              Add food
            </Link>
          </section>
        );
      })}
      <LogWeight
        key={date}
        uid={uid}
        date={date}
        nutrition={nutrition.settings}
      />
      <Micronutrients
        entries={day.rows}
        totals={totals}
        targets={nutrition.targets}
      />
      <p className="hint">
        <Link to="/food/setup">Change targets</Link> · Estimates, not medical
        advice.
      </p>
      {editing && (
        <EntryDialog
          uid={uid}
          entry={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
