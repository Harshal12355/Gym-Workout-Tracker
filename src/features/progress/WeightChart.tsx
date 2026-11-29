import { dayNumber, shortDate } from "../../domain/trends";
import type { Unit } from "../../domain/workout";

const width = 320;
const height = 170;
const plot = { left: 44, right: 308, top: 16, bottom: 138 };

export interface ChartWeight {
  date: string;
  /** Weight in the display unit. */
  value: number;
  /** 7-day moving average in the display unit. */
  average: number;
}

const round = (value: number) => Math.round(value * 10) / 10;

/** Weights as dots and a thin line, with the 7-day average as the bold line. The x axis is the calendar. */
export function WeightChart({
  points,
  from,
  to,
  unit,
}: {
  points: ChartWeight[];
  from: string;
  to: string;
  unit: Unit;
}) {
  const everything = points.flatMap((point) => [point.value, point.average]);
  const low = Math.min(...everything) - 0.5;
  const high = Math.max(...everything) + 0.5;
  const span = Math.max(1, dayNumber(to) - dayNumber(from));
  const x = (date: string) =>
    plot.left +
    ((dayNumber(date) - dayNumber(from)) / span) * (plot.right - plot.left);
  const y = (value: number) =>
    plot.bottom - ((value - low) / (high - low)) * (plot.bottom - plot.top);
  const line = (pick: (point: ChartWeight) => number) =>
    points.map((point) => `${x(point.date)},${y(pick(point))}`).join(" ");
  const last = points[points.length - 1];
  const summary = `Weight from ${shortDate(from)} to ${shortDate(to)}: ${points.length} weigh-ins, latest ${round(last.value)} ${unit}, 7-day average ${round(last.average)} ${unit}`;

  return (
    <div className="progressChart">
      <svg aria-hidden="true" viewBox={`0 0 ${width} ${height}`} width="100%">
        <line
          className="progressBaseline"
          x1={plot.left}
          x2={plot.right}
          y1={plot.bottom}
          y2={plot.bottom}
        />
        {points.length > 1 && (
          <polyline
            className="trendRaw"
            points={line((point) => point.value)}
          />
        )}
        {points.map((point) => (
          <circle
            key={point.date}
            className="trendDot"
            cx={x(point.date)}
            cy={y(point.value)}
            r={2.5}
          />
        ))}
        {points.length > 1 && (
          <polyline
            className="progressLine"
            points={line((point) => point.average)}
          />
        )}
        <text
          className="progressLabel"
          x={plot.left - 6}
          y={plot.top + 4}
          textAnchor="end"
        >
          {round(high)}
        </text>
        <text
          className="progressLabel"
          x={plot.left - 6}
          y={plot.bottom}
          textAnchor="end"
        >
          {round(low)}
        </text>
        <text
          className="progressLabel"
          x={plot.left}
          y={height - 6}
          textAnchor="start"
        >
          {shortDate(from)}
        </text>
        <text
          className="progressLabel"
          x={plot.right}
          y={height - 6}
          textAnchor="end"
        >
          {shortDate(to)}
        </text>
      </svg>
      <p className="trendLegend">
        <span className="legendDots" aria-hidden="true" /> Weigh-in
        <span className="legendLine" aria-hidden="true" /> 7-day average
      </p>
      <table className="srOnly">
        <caption>{summary}</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Weight ({unit})</th>
            <th scope="col">7-day average ({unit})</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.date}>
              <td>{point.date}</td>
              <td>{round(point.value)}</td>
              <td>{round(point.average)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
