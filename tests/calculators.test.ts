import { describe, expect, it } from "vitest";
import {
  defaultPlates,
  estimateOneRepMax,
  loadBar,
} from "../src/domain/calculators";

describe("estimateOneRepMax", () => {
  it("uses Epley for more than one repetition", () => {
    expect(estimateOneRepMax(100, 5)).toBeCloseTo(116.6667, 3);
  });

  it("returns the lifted weight for one repetition", () => {
    expect(estimateOneRepMax(80, 1)).toBe(80);
  });

  it("accepts bodyweight sets", () => {
    expect(estimateOneRepMax(0, 10)).toBe(0);
  });

  it("rejects weights and repetitions outside the accepted range", () => {
    for (const [weight, reps] of [
      [-1, 5],
      [Number.NaN, 5],
      [Number.POSITIVE_INFINITY, 5],
      [2000.01, 5],
      [100, 0],
      [100, 1.5],
      [100, 1001],
    ] as const)
      expect(() => estimateOneRepMax(weight, reps)).toThrow(
        "Enter a weight from 0–2000 and 1–1000 whole repetitions.",
      );
  });
});

describe("loadBar", () => {
  it("loads the heaviest plates that reach an exact target", () => {
    expect(loadBar(20, 100, defaultPlates.kg)).toEqual({
      perSide: [
        { plate: 25, count: 1 },
        { plate: 15, count: 1 },
      ],
      loaded: 100,
      exact: true,
    });
  });

  it("loads two 45 lb plates per side", () => {
    expect(loadBar(45, 225, defaultPlates.lb)).toEqual({
      perSide: [{ plate: 45, count: 2 }],
      loaded: 225,
      exact: true,
    });
  });

  it("reports the closest load without going over", () => {
    const result = loadBar(20, 101.3, defaultPlates.kg);
    expect(result.loaded).toBe(101);
    expect(result.exact).toBe(false);
  });

  it("loads nothing when the target equals the bar", () => {
    expect(loadBar(20, 20, defaultPlates.kg)).toEqual({
      perSide: [],
      loaded: 20,
      exact: true,
    });
  });

  it("prefers a lighter starting plate when it loads exactly", () => {
    expect(loadBar(20, 80, [25, 15])).toEqual({
      perSide: [{ plate: 15, count: 2 }],
      loaded: 80,
      exact: true,
    });
  });

  it("stops at seven plates per side", () => {
    expect(loadBar(20, 2000, [1])).toEqual({
      perSide: [{ plate: 1, count: 7 }],
      loaded: 34,
      exact: false,
    });
  });

  it("prefers fewer plates when two loads are equal", () => {
    expect(loadBar(20, 36, [5, 4, 1])).toEqual({
      perSide: [{ plate: 4, count: 2 }],
      loaded: 36,
      exact: true,
    });
  });

  it("ignores duplicate and unsorted plates", () => {
    expect(loadBar(20, 100, [15, 25, 15, 25])).toEqual(
      loadBar(20, 100, [25, 15]),
    );
  });

  it("loads nothing without plates", () => {
    expect(loadBar(20, 30, [])).toEqual({
      perSide: [],
      loaded: 20,
      exact: false,
    });
  });

  it("never loads above an unrounded target", () => {
    expect(loadBar(20, 101.999, [1])).toMatchObject({
      loaded: 34,
      exact: false,
    });
    expect(loadBar(20, 21.999, [1, 0.5])).toMatchObject({
      loaded: 21,
      exact: false,
    });
  });

  it("matches decimal plates without floating-point remainders", () => {
    expect(loadBar(20, 22.5, [1.25])).toEqual({
      perSide: [{ plate: 1.25, count: 1 }],
      loaded: 22.5,
      exact: true,
    });
  });

  it("rejects invalid bar and target values", () => {
    const message =
      "Enter a bar weight above 0 and a target at least as heavy as the bar.";
    expect(() => loadBar(0, 100, defaultPlates.kg)).toThrow(message);
    expect(() => loadBar(100, 50, defaultPlates.kg)).toThrow(message);
    expect(() => loadBar(20, 2001, defaultPlates.kg)).toThrow(message);
    expect(() => loadBar(20, Number.NaN, defaultPlates.kg)).toThrow(message);
  });

  it("rejects plates that are not positive weights", () => {
    expect(() => loadBar(20, 100, [0])).toThrow(
      "Plates must be positive weights.",
    );
    expect(() => loadBar(20, 100, [Number.NaN])).toThrow(
      "Plates must be positive weights.",
    );
  });
});
