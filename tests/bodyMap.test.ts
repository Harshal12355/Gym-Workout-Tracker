import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  bodyMapSummary,
  bodyPartLevels,
  shadeLevel,
} from "../src/domain/bodyMap";
import { BodyMap } from "../src/features/frequency/BodyMap";
import type { BodyPartLoad } from "../src/domain/frequency";

function load(bodyPart: string, setsLast7Days: number): BodyPartLoad {
  return {
    bodyPart,
    setsLast7Days,
    setsLast30Days: setsLast7Days,
    lastTrainedAt: null,
  };
}

describe("body map", () => {
  it("shades nothing when there are no sets", () => {
    expect(shadeLevel(0, 0)).toBe(0);
    expect([...bodyPartLevels([]).values()].every((level) => level === 0)).toBe(
      true,
    );
  });

  it("uses thirds of the user's maximum", () => {
    expect([0, 1, 3, 4, 6, 7, 9].map((sets) => shadeLevel(sets, 9))).toEqual([
      0, 1, 1, 2, 2, 3, 3,
    ]);
  });

  it("ignores full body and olympic sets when finding the maximum", () => {
    const levels = bodyPartLevels([
      load("full body", 50),
      load("olympic", 50),
      load("chest", 2),
      load("legs", 6),
    ]);
    expect(levels.get("legs")).toBe(3);
    expect(levels.get("chest")).toBe(1);
    expect(levels.has("full body")).toBe(false);
  });

  it("summarises the most and least trained parts", () => {
    const summary = bodyMapSummary([load("legs", 4), load("chest", 1)]);
    expect(summary).toContain("Most trained: legs (4 sets)");
    expect(summary).toContain(
      "Least trained: shoulders, arms, back, core, glutes (0 sets)",
    );
  });

  it("reports an empty week and ties", () => {
    expect(bodyMapSummary([])).toBe("Body map: no sets in the last 7 days.");
    const tie = bodyMapSummary(
      ["chest", "shoulders", "arms", "back", "core", "glutes", "legs"].map(
        (part) => load(part, 2),
      ),
    );
    expect(tie).toContain("Equal across: chest, shoulders");
    expect(tie).toContain("(2 sets each)");
  });

  it("lists full body sets as not shaded", () => {
    const html = (loads: BodyPartLoad[], selected: string | null = null) =>
      renderToStaticMarkup(
        createElement(BodyMap, { loads, selected, onSelect: () => undefined }),
      );
    expect(html([load("full body", 3), load("legs", 1)])).toContain(
      "Not shaded: full body (3 sets).",
    );
    expect(html([load("legs", 1)])).not.toContain("Not shaded");
    expect(html([load("legs", 1)], "legs")).toContain("Legs: 1 set this week");
  });
});
