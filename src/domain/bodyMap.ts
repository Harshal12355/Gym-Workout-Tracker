import type { BodyPartLoad } from "./frequency";

export type ShadeLevel = 0 | 1 | 2 | 3;
export type BodyMapRegionId =
  | "chest"
  | "shoulders"
  | "biceps"
  | "triceps"
  | "forearms"
  | "upperBack"
  | "lats"
  | "lowerBack"
  | "abs"
  | "glutes"
  | "quads"
  | "hamstrings"
  | "calves";

// The catalog only knows coarse body parts, so every region of a part shares its count.
export const regionBodyPart: Record<BodyMapRegionId, string> = {
  chest: "chest",
  shoulders: "shoulders",
  biceps: "arms",
  triceps: "arms",
  forearms: "arms",
  upperBack: "back",
  lats: "back",
  lowerBack: "back",
  abs: "core",
  glutes: "glutes",
  quads: "legs",
  hamstrings: "legs",
  calves: "legs",
};

// "full body" and "olympic" have no region; the page lists them beside the map.
export const unmappedBodyParts = ["full body", "olympic"];

const mappedBodyParts = [...new Set(Object.values(regionBodyPart))];

export function setsInBodyPart(
  loads: BodyPartLoad[],
  bodyPart: string,
): number {
  return loads.find((load) => load.bodyPart === bodyPart)?.setsLast7Days ?? 0;
}

export function shadeLevel(sets: number, maxSets: number): ShadeLevel {
  if (sets <= 0 || maxSets <= 0) return 0;
  if (sets * 3 <= maxSets) return 1;
  if (sets * 3 <= maxSets * 2) return 2;
  return 3;
}

export function mappedMaxSets(loads: BodyPartLoad[]): number {
  return Math.max(
    0,
    ...mappedBodyParts.map((part) => setsInBodyPart(loads, part)),
  );
}

export function bodyPartLevels(loads: BodyPartLoad[]): Map<string, ShadeLevel> {
  const maxSets = mappedMaxSets(loads);
  return new Map(
    mappedBodyParts.map((part) => [
      part,
      shadeLevel(setsInBodyPart(loads, part), maxSets),
    ]),
  );
}

export function bodyMapSummary(loads: BodyPartLoad[]): string {
  const sets = mappedBodyParts.map(
    (part) => [part, setsInBodyPart(loads, part)] as const,
  );
  const most = mappedMaxSets(loads);
  if (most === 0) return "Body map: no sets in the last 7 days.";
  const least = Math.min(...sets.map(([, count]) => count));
  const named = (count: number) =>
    sets
      .filter(([, value]) => value === count)
      .map(([part]) => part)
      .join(", ");
  const countText = (count: number) =>
    `${count} ${count === 1 ? "set" : "sets"}`;
  if (most === least)
    return `Body map, last 7 days. Equal across: ${named(most)} (${countText(most)} each).`;
  return `Body map, last 7 days. Most trained: ${named(most)} (${countText(most)}). Least trained: ${named(least)} (${countText(least)}).`;
}
