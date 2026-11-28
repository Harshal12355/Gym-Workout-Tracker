import type { Unit } from "./workout";

export const defaultBar: Record<Unit, number> = { kg: 20, lb: 45 };
export const defaultPlates: Record<Unit, number[]> = {
  kg: [25, 20, 15, 10, 5, 2.5, 2, 1.5, 1, 0.5],
  lb: [45, 35, 25, 10, 5, 2.5],
};

export interface PlateCount {
  plate: number;
  count: number;
}
export interface BarLoad {
  perSide: PlateCount[];
  loaded: number;
  exact: boolean;
}

interface PlatePick {
  plateHundredths: number;
  count: number;
}

const toHundredths = (weight: number) => Math.round(weight * 100);

export function estimateOneRepMax(weight: number, reps: number): number {
  if (
    !Number.isFinite(weight) ||
    weight < 0 ||
    weight > 2000 ||
    !Number.isInteger(reps) ||
    reps < 1 ||
    reps > 1000
  )
    throw new Error("Enter a weight from 0–2000 and 1–1000 whole repetitions.");
  return reps === 1 ? weight : weight * (1 + reps / 30);
}

// Weights are integer hundredths so that remainders never carry float error.
export function loadBar(
  bar: number,
  target: number,
  plates: number[],
  maxPerSide = 7,
): BarLoad {
  if (
    !Number.isFinite(bar) ||
    !Number.isFinite(target) ||
    toHundredths(bar) <= 0 ||
    target < bar ||
    target > 2000
  )
    throw new Error(
      "Enter a bar weight above 0 and a target at least as heavy as the bar.",
    );
  if (
    plates.some((plate) => !Number.isFinite(plate) || toHundredths(plate) <= 0)
  )
    throw new Error("Plates must be positive weights.");

  const barHundredths = toHundredths(bar);
  // Round the target down so a load is never above what was asked for.
  const targetHundredths = Math.floor(target * 100);
  const platesHundredths = [...new Set(plates.map(toHundredths))].sort(
    (a, b) => b - a,
  );

  let best: PlatePick[] = [];
  let bestLoaded = barHundredths;
  let bestCount = 0;
  for (let start = 0; start < platesHundredths.length; start++) {
    const picks = pickPlates(
      platesHundredths.slice(start),
      targetHundredths - barHundredths,
      maxPerSide,
    );
    const loaded = barHundredths + 2 * sumLoad(picks);
    const count = picks.reduce((total, pick) => total + pick.count, 0);
    if (loaded > bestLoaded || (loaded === bestLoaded && count < bestCount)) {
      best = picks;
      bestLoaded = loaded;
      bestCount = count;
    }
  }

  return {
    perSide: best.map(({ plateHundredths, count }) => ({
      plate: plateHundredths / 100,
      count,
    })),
    loaded: bestLoaded / 100,
    exact: bestLoaded === targetHundredths,
  };
}

function pickPlates(
  platesHundredths: number[],
  remainingHundredths: number,
  maxPerSide: number,
): PlatePick[] {
  let remaining = remainingHundredths;
  let perSide = 0;
  const picks: PlatePick[] = [];
  for (const plateHundredths of platesHundredths) {
    let count = 0;
    while (2 * plateHundredths <= remaining && perSide < maxPerSide) {
      remaining -= 2 * plateHundredths;
      count++;
      perSide++;
    }
    if (count) picks.push({ plateHundredths, count });
  }
  return picks;
}

function sumLoad(picks: PlatePick[]): number {
  return picks.reduce(
    (total, { plateHundredths, count }) => total + plateHundredths * count,
    0,
  );
}
