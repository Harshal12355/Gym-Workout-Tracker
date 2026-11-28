import type { ProgressPoint } from "../../domain/records";
import { displayWeight, type Unit } from "../../domain/workout";

const width = 320;
const height = 150;
const plot = { left: 52, right: 308, top: 14, bottom: 124 };

export function ProgressChart({
  points,
  unit,
  name,
}: {
  points: ProgressPoint[];
  unit: Unit;
  name: string;
}) {
  const values = points.map((point) =>
    displayWeight(point.bestOneRepMaxKg, unit),
  );
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (points.length < 2 || max === 0) return null;
  // Equal spacing per workout: sessions are irregular in time, so the x axis is the workout index.
  const coordinates = values.map((value, index) => ({
    x: plot.left + (index * (plot.right - plot.left)) / (values.length - 1),
    y: scaleY(value, min, max),
  }));
  const first = values[0];
  const last = values[values.length - 1];
  const spansYears =
    new Date(points[0].startedAt).getFullYear() !==
    new Date(points[points.length - 1].startedAt).getFullYear();
  const summary = `Estimated 1RM for ${name} over ${points.length} workouts: from ${formatWeight(first, unit)} to ${formatWeight(last, unit)}`;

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
        <polyline
          className="progressLine"
          points={coordinates.map(({ x, y }) => `${x},${y}`).join(" ")}
        />
        {coordinates.map(({ x, y }, index) => (
          <circle key={index} className="progressPoint" cx={x} cy={y} r={3.5} />
        ))}
        <text
          className="progressLabel"
          x={plot.left - 6}
          y={plot.top + 4}
          textAnchor="end"
        >
          {formatWeight(max, unit)}
        </text>
        <text
          className="progressLabel"
          x={plot.left - 6}
          y={plot.bottom}
          textAnchor="end"
        >
          {formatWeight(min, unit)}
        </text>
        <text
          className="progressLabel"
          x={plot.left}
          y={height - 4}
          textAnchor="start"
        >
          {formatDate(points[0].startedAt, spansYears)}
        </text>
        <text
          className="progressLabel"
          x={plot.right}
          y={height - 4}
          textAnchor="end"
        >
          {formatDate(points[points.length - 1].startedAt, spansYears)}
        </text>
      </svg>
      <table className="srOnly">
        <caption>{summary}</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Estimated 1RM</th>
          </tr>
        </thead>
        <tbody>
          {points.map((point, index) => (
            <tr key={index}>
              <td>{formatDate(point.startedAt, true)}</td>
              <td>{formatWeight(values[index], unit)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function scaleY(value: number, min: number, max: number): number {
  if (max === min) return (plot.top + plot.bottom) / 2;
  return plot.bottom - ((value - min) / (max - min)) * (plot.bottom - plot.top);
}

function formatWeight(value: number, unit: Unit): string {
  return `${Math.round(value * 10) / 10} ${unit}`;
}

function formatDate(startedAt: number, withYear: boolean): string {
  return new Date(startedAt).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(withYear ? { year: "numeric" } : {}),
  });
}
