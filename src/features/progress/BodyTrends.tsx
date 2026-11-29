import { useState } from "react";
import { Link } from "react-router-dom";
import { addDays, dayLabel } from "../../domain/foodLog";
import { dateKey } from "../../domain/nutrition";
import {
  changeText,
  goalRate,
  movingAverage,
  periodChange,
  weeklyRate,
  weightText,
} from "../../domain/trends";
import { displayWeight } from "../../domain/workout";
import { SyncStatus } from "../../components/SyncStatus";
import { useNutrition } from "../food/useNutrition";
import { readDefaultUnit } from "../settings/preferences";
import { useWeights } from "../weight/api";
import { WeightList } from "../weight/WeightList";
import { WeightChart } from "./WeightChart";
import "../food/food.css";
import "./trends.css";

const periods = [30, 90] as const;
type Period = (typeof periods)[number];

export function BodyTrends({ uid }: { uid: string }) {
  const [period, setPeriod] = useState<Period>(30);
  const [unit] = useState(readDefaultUnit);
  const weights = useWeights(uid);
  const { settings, error } = useNutrition(uid);
  const today = dateKey(new Date());
  const from = addDays(today, -(period - 1));

  const averages = movingAverage(weights.rows);
  const inPeriod = weights.rows.flatMap((row, index) =>
    row.date >= from && row.date <= today
      ? [{ ...row, average: averages[index] }]
      : [],
  );
  const latest = weights.rows[weights.rows.length - 1];
  const change = periodChange(inPeriod);
  const rate = weeklyRate(weights.rows);
  const target = settings ? goalRate(settings.goal, settings.rate) : null;

  return (
    <>
      <h1 className="srOnly">Body weight</h1>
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
      {(weights.error || error) && (
        <p role="alert" className="error">
          Could not load your weights: {weights.error || error}
        </p>
      )}
      <SyncStatus states={[weights]} loadingText="Loading weights…" />
      {!weights.loading && !latest ? (
        <section className="foodCard">
          <h2>No weights yet</h2>
          <p>Log your weight on the Food screen to see your trend here.</p>
          <Link className="button" to="/food">
            Log weight
          </Link>
        </section>
      ) : (
        latest && (
          <>
            <section className="foodCard" aria-label="Weight trend">
              <h2>Weight</h2>
              {inPeriod.length > 0 ? (
                <WeightChart
                  unit={unit}
                  from={from}
                  to={today}
                  points={inPeriod.map((row) => ({
                    date: row.date,
                    value: displayWeight(row.kg, unit),
                    average: displayWeight(row.average, unit),
                  }))}
                />
              ) : (
                <p>No weights in the last {period} days.</p>
              )}
            </section>
            <section className="foodCard" aria-label="Summary">
              <h2>Summary</h2>
              <dl className="trendStats">
                <div>
                  <dt>Latest</dt>
                  <dd>
                    {weightText(latest.kg, unit)}
                    <small>{dayLabel(latest.date, today)}</small>
                  </dd>
                </div>
                <div>
                  <dt>Change in {period} days</dt>
                  <dd>
                    {change === null ? "—" : changeText(change, unit)}
                    {change === null && <small>needs 2 weights</small>}
                  </dd>
                </div>
                <div>
                  <dt>Weekly rate</dt>
                  <dd>
                    {rate === null ? "—" : `${changeText(rate, unit)} a week`}
                    <small>
                      {rate === null
                        ? "needs 3 weights over 14 days"
                        : "last 28 days"}
                    </small>
                  </dd>
                </div>
                {settings && (
                  <div>
                    <dt>Goal rate</dt>
                    <dd>
                      {target === null
                        ? "—"
                        : target === 0
                          ? "Hold weight"
                          : `${changeText(target, unit)} a week`}
                      {target === null && (
                        <small>no rate in your targets</small>
                      )}
                    </dd>
                  </div>
                )}
              </dl>
              <p className="hint">
                The rate is a straight line through your recent weights, so one
                heavy or light day moves it little.
              </p>
            </section>
            <WeightList
              uid={uid}
              weights={weights.rows}
              unit={unit}
              nutrition={settings}
            />
          </>
        )
      )}
    </>
  );
}
