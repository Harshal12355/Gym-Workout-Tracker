import type { BodyMapRegionId } from "../../domain/bodyMap";

// Front and back figure outlines and muscle regions, shared by the body map and the training cards.
export interface Region {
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

export const base = [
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
export const front: Region[] = [
  { id: "chest", label: "Chest", paths: [box(35, 35, 30, 24, 6)] },
  { id: "abs", label: "Abs", paths: [box(38, 61, 24, 32, 6)] },
  { id: "biceps", label: "Biceps", paths: pair(16, 49, 15, 28, 6) },
  { id: "quads", label: "Quads", paths: pair(32, 98, 17, 54, 7) },
  ...shared,
];
export const back: Region[] = [
  { id: "upperBack", label: "Upper back", paths: [box(35, 35, 30, 22, 6)] },
  { id: "lats", label: "Lats", paths: pair(33, 58, 8, 22, 4) },
  { id: "lowerBack", label: "Lower back", paths: [box(42, 58, 16, 26, 5)] },
  { id: "triceps", label: "Triceps", paths: pair(16, 49, 15, 28, 6) },
  { id: "glutes", label: "Glutes", paths: pair(32, 86, 17, 20, 8) },
  { id: "hamstrings", label: "Hamstrings", paths: pair(32, 108, 17, 44, 7) },
  ...shared,
];
