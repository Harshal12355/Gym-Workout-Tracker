import { shortDate } from "../../domain/trends";

const width = 320;
const height = 170;
const plot = { left: 44, right: 312, top: 16, bottom: 138 };

function niceMax(value: number): number {
  return Math.max(500, Math.ceil((value * 1.1) / 500) * 500);
}

/** Daily calories as bars with the target as a dashed line. Days without a log have no bar. */
export function CalorieChart({
  days,
  target,
}: {
  days: { date: string; kcal: number | null }[];
  target: number | null;
}) {
  const top = niceMax(
    Math.max(target ?? 0, ...days.map((day) => day.kcal ?? 0)),
  );
  const y = (kcal: number) =>
    plot.bottom - (kcal / top) * (plot.bottom - plot.top);
  const slot = (plot.right - plot.left) / days.length;
  const barWidth = Math.max(3, slot * 0.68);
  const logged = days.filter((day) => day.kcal !== null).length;
  const summary = `Calories a day, ${shortDate(days[0].date)} to ${shortDate(days[days.length - 1].date)}: ${logged} of ${days.length} days logged${target ? `, target ${Math.round(target)} kcal` : ""}`;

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
        {days.map((day, index) =>
          day.kcal === null ? null : (
            <rect
              key={day.date}
              className="trendBar"
              x={plot.left + index * slot + (slot - barWidth) / 2}
              y={y(day.kcal)}
              width={barWidth}
              height={plot.bottom - y(day.kcal)}
              rx={2}
            />
          ),
        )}
        {target ? (
          <>
            <line
              className="trendTarget"
              x1={plot.left}
              x2={plot.right}
              y1={y(target)}
              y2={y(target)}
            />
            <text
              className="progressLabel trendTargetLabel"
              x={plot.right}
              y={y(target) - 5}
              textAnchor="end"
            >
              Target {Math.round(target)}
            </text>
          </>
        ) : null}
        <text
          className="progressLabel"
          x={plot.left - 6}
          y={plot.top + 4}
          textAnchor="end"
        >
          {top}
        </text>
        <text
          className="progressLabel"
          x={plot.left - 6}
          y={plot.bottom}
          textAnchor="end"
        >
          0
        </text>
        <text
          className="progressLabel"
          x={plot.left}
          y={height - 6}
          textAnchor="start"
        >
          {shortDate(days[0].date)}
        </text>
        <text
          className="progressLabel"
          x={plot.right}
          y={height - 6}
          textAnchor="end"
        >
          {shortDate(days[days.length - 1].date)}
        </text>
      </svg>
      <table className="srOnly">
        <caption>{summary}</caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Calories</th>
          </tr>
        </thead>
        <tbody>
          {days.map((day) => (
            <tr key={day.date}>
              <td>{day.date}</td>
              <td>
                {day.kcal === null
                  ? "Nothing logged"
                  : `${Math.round(day.kcal)} kcal`}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
