import type { BodyPartLoad } from "../../domain/frequency";
import {
  bodyMapSummary,
  bodyPartLevels,
  regionBodyPart,
  setsInBodyPart,
  unmappedBodyParts,
  type BodyMapRegionId,
} from "../../domain/bodyMap";

interface Region {
  id: BodyMapRegionId;
  label: string;
  paths: string[];
}

function box(x: number, y: number, w: number, h: number, r: number): string {
  return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 -${r} ${r}h-${w - 2 * r}a${r} ${r} 0 0 1 -${r} -${r}v-${h - 2 * r}a${r} ${r} 0 0 1 ${r} -${r}z`;
}

// A pair of boxes mirrored around the figure's centre line (x = 50).
function pair(x: number, y: number, w: number, h: number, r: number): string[] {
  return [box(x, y, w, h, r), box(100 - x - w, y, w, h, r)];
}

const base = [
  "M41 12a9 11 0 1 0 18 0a9 11 0 1 0 -18 0z",
  box(44, 22, 12, 12, 3),
  box(31, 32, 38, 68, 8),
  ...pair(12, 106, 12, 10, 5),
  ...pair(30, 204, 20, 8, 4),
];
const shared: Region[] = [
  { id: "shoulders", label: "Shoulders", paths: pair(17, 32, 17, 17, 8) },
  { id: "forearms", label: "Forearms", paths: pair(13, 77, 14, 28, 6) },
  { id: "calves", label: "Calves", paths: pair(33, 153, 15, 50, 6) },
];
const front: Region[] = [
  { id: "chest", label: "Chest", paths: [box(35, 35, 30, 24, 6)] },
  { id: "abs", label: "Abs", paths: [box(38, 61, 24, 32, 6)] },
  { id: "biceps", label: "Biceps", paths: pair(16, 49, 15, 28, 6) },
  { id: "quads", label: "Quads", paths: pair(32, 98, 17, 54, 7) },
  ...shared,
];
const back: Region[] = [
  { id: "upperBack", label: "Upper back", paths: [box(35, 35, 30, 22, 6)] },
  { id: "lats", label: "Lats", paths: pair(33, 58, 8, 22, 4) },
  { id: "lowerBack", label: "Lower back", paths: [box(42, 58, 16, 26, 5)] },
  { id: "triceps", label: "Triceps", paths: pair(16, 49, 15, 28, 6) },
  { id: "glutes", label: "Glutes", paths: pair(32, 86, 17, 20, 8) },
  { id: "hamstrings", label: "Hamstrings", paths: pair(32, 108, 17, 44, 7) },
  ...shared,
];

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
