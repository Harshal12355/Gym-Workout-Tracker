import { useState } from "react";
import { dateKey } from "../../domain/nutrition";
import { dateRange, nutritionTrend } from "../../domain/trends";
import { SyncStatus } from "../../components/SyncStatus";
import { useNutrition } from "../food/useNutrition";
import { CalorieChart } from "./CalorieChart";
import { useFoodRange } from "./useFoodRange";
import "../food/food.css";
import "./trends.css";

const periods = [7, 28] as const;
type Period = (typeof periods)[number];

const grams = (value: number | null) =>
  value === null ? "—" : `${Math.round(value)} g`;

export function NutritionTrends({ uid }: { uid: string }) {
  const [period, setPeriod] = useState<Period>(7);
  const today = dateKey(new Date());
  const dates = dateRange(today, period);
  const range = useFoodRange(uid, dates[0], today);
  const { plan, error } = useNutrition(uid);
  const trend = nutritionTrend(range.rows, dates);
  const goal = plan?.macros;
  const { split } = trend;

  return (
    <>
      <h1 className="srOnly">Nutrition trends</h1>
      <div className="segmented period" role="group" aria-label="Period">
        {periods.map((days) => (
          <button
            key={days}
            type="button"
            aria-pressed={period === days}
            onClick={() => setPeriod(days)}
          >
            {days} days
          </button>
        ))}
      </div>
      {(range.error || error) && (
        <p role="alert" className="error">
          Could not load your food log: {range.error || error}
        </p>
      )}
      <SyncStatus states={[range]} loadingText="Loading food log…" />
      <section className="foodCard" aria-label="Calories a day">
        <h2>Calories a day</h2>
        <CalorieChart days={trend.days} target={goal?.kcal ?? null} />
        {!goal && (
          <p className="hint">
            Set up nutrition to see your daily target here.
          </p>
        )}
      </section>
      <section className="foodCard" aria-label="Averages">
        <h2>Averages</h2>
        <dl className="trendStats">
          <div>
            <dt>Days logged</dt>
            <dd>
              {trend.loggedDays} of {period}
            </dd>
          </div>
          <div>
            <dt>Calories</dt>
            <dd>
              {trend.avgKcal === null
                ? "—"
                : `${Math.round(trend.avgKcal)} kcal`}
              {goal && <small>target {Math.round(goal.kcal)}</small>}
            </dd>
          </div>
          <div>
            <dt>Protein</dt>
            <dd>
              {grams(trend.avgProtein)}
              {goal && <small>target {Math.round(goal.protein_g)} g</small>}
            </dd>
          </div>
        </dl>
        <p className="hint">
          Averages count only days with food logged. Foods with no protein value
          add nothing to protein.
        </p>
      </section>
      <section className="foodCard" aria-label="Macro split">
        <h2>Macro split</h2>
        {split ? (
          <>
            <div className="splitBar" aria-hidden="true">
              <span
                className="splitProtein"
                style={{ flexGrow: split.protein }}
              />
              <span className="splitCarbs" style={{ flexGrow: split.carbs }} />
              <span className="splitFat" style={{ flexGrow: split.fat }} />
            </div>
            <ul className="splitLegend">
              <li>
                <span className="splitProtein swatch" aria-hidden="true" />
                Protein {Math.round(split.protein)}% · {grams(trend.avgProtein)}
              </li>
              <li>
                <span className="splitCarbs swatch" aria-hidden="true" />
                Carbs {Math.round(split.carbs)}% · {grams(trend.avgCarbs)}
              </li>
              <li>
                <span className="splitFat swatch" aria-hidden="true" />
                Fat {Math.round(split.fat)}% · {grams(trend.avgFat)}
              </li>
            </ul>
            <p className="hint">
              Share of calories from protein, carbs and fat, as a daily average.
            </p>
          </>
        ) : (
          <p>No macros logged in this period.</p>
        )}
      </section>
    </>
  );
}
