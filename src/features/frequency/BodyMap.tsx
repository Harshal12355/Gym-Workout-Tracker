import type { BodyPartLoad } from "../../domain/frequency";
import {
  bodyMapSummary,
  bodyPartLevels,
  regionBodyPart,
  setsInBodyPart,
  unmappedBodyParts,
} from "../../domain/bodyMap";
import { back, base, front, type Region } from "./bodyFigure";

const legend = ["None", "Light", "Moderate", "Heavy"];

function setsText(sets: number): string {
  return `${sets} ${sets === 1 ? "set" : "sets"}`;
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function BodyMap({
  loads,
  selected,
  onSelect,
}: {
  loads: BodyPartLoad[];
  selected: string | null;
  onSelect: (bodyPart: string) => void;
}) {
  const levels = bodyPartLevels(loads);
  const unmapped = unmappedBodyParts
    .map((part) => [part, setsInBodyPart(loads, part)] as const)
    .filter(([, sets]) => sets > 0);

  function figure(regions: Region[], x: number, name: string) {
    return (
      <g transform={`translate(${x} 0)`}>
        {base.map((d) => (
          <path key={d} d={d} className="bodyBase" />
        ))}
        {regions.map((region) => {
          const bodyPart = regionBodyPart[region.id];
          const level = levels.get(bodyPart) ?? 0;
          return (
            <g
              key={region.id}
              className={`bodyRegion level${level}${selected === bodyPart ? " selected" : ""}`}
              onClick={() => onSelect(bodyPart)}
            >
              <title>
                {`${capitalise(bodyPart)}: ${setsText(setsInBodyPart(loads, bodyPart))} this week`}
              </title>
              {region.paths.map((d) => (
                <path key={d} d={d} />
              ))}
            </g>
          );
        })}
        <text x="50" y="226" textAnchor="middle" className="bodyLabel">
          {name}
        </text>
      </g>
    );
  }

  return (
    <section className="bodyMap">
      <svg
        viewBox="8 0 176 232"
        role="img"
        aria-label={bodyMapSummary(loads)}
        className="bodyMapSvg"
      >
        {figure(front, 0, "Front")}
        {figure(back, 92, "Back")}
      </svg>
      <p role="status" className="bodyReadout">
        {selected
          ? `${capitalise(selected)}: ${setsText(setsInBodyPart(loads, selected))} this week`
          : "Tap a body area or a row below"}
      </p>
      <ul className="bodyLegend" aria-label="Shading by sets this week">
        {legend.map((name, level) => (
          <li key={name}>
            <span className={`bodySwatch level${level}`} aria-hidden="true" />
            {name}
          </li>
        ))}
      </ul>
      {unmapped.length > 0 && (
        <p className="bodyNote">
          Not shaded:{" "}
          {unmapped
            .map(([part, sets]) => `${part} (${setsText(sets)})`)
            .join(", ")}
          .
        </p>
      )}
    </section>
  );
}
