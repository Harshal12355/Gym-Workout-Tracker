import { regionBodyPart } from "../../domain/bodyMap";
import { back, base, front } from "../frequency/bodyFigure";

const upperOnly = ["legs", "glutes"];

/** A round body icon with the trained areas lit. Shows the back for back and glute work. */
export function MiniBody({ focus }: { focus: string[] }) {
  const showBack =
    focus.some((area) => area === "back" || area === "glutes") &&
    !focus.includes("chest");
  const lowerOnly = focus.every((area) => upperOnly.includes(area));
  return (
    <svg
      className="miniBody"
      viewBox={`4 ${lowerOnly ? 96 : 2} 92 92`}
      role="img"
      aria-label={`Trains ${focus.join(", ")}`}
    >
      {base.map((d) => (
        <path key={d} d={d} className="miniBase" />
      ))}
      {(showBack ? back : front).map((region) =>
        region.paths.map((d) => (
          <path
            key={`${region.id}${d}`}
            d={d}
            className={
              focus.includes(regionBodyPart[region.id]) ? "miniOn" : "miniOff"
            }
          />
        )),
      )}
    </svg>
  );
}
