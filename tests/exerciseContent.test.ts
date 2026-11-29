import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import contentMap from "../catalog/exercise-content-map.json";
import content from "../catalog/exercise-content.json";
import {
  exerciseContent,
  findCatalogExercise,
} from "../src/domain/exerciseContent";

interface SourceEntry {
  id: string;
  instructions: string[];
  images: string[];
}

const source: SourceEntry[] = JSON.parse(
  readFileSync("catalog/free-exercise-db.json", "utf8"),
);
const sourceById = new Map(source.map((entry) => [entry.id, entry]));

describe("exerciseContent", () => {
  it("returns steps and photos for a mapped exercise", () => {
    const detail = exerciseContent("10079");
    expect(detail?.instructions.length).toBeGreaterThanOrEqual(3);
    expect(detail?.images).toHaveLength(2);
    for (const image of detail?.images ?? [])
      expect(existsSync(`public${image}`)).toBe(true);
  });

  it("has every photo of every mapped exercise on disk", () => {
    const missing = Object.keys(contentMap).flatMap((ourId) =>
      (exerciseContent(ourId)?.images ?? []).filter(
        (image) => !existsSync(`public${image}`),
      ),
    );
    expect(missing).toEqual([]);
  });

  it("returns undefined for an unmapped or unknown exercise", () => {
    expect(exerciseContent("10080")).toBeUndefined();
    expect(exerciseContent("constructor")).toBeUndefined();
  });

  it("finds catalog exercises by id", () => {
    expect(findCatalogExercise("10079")?.name).toBe("Bench Press · Barbell");
    expect(findCatalogExercise("99999")).toBeUndefined();
  });

  it("ships exactly the mapped exercises, copied from the pinned source", () => {
    expect(Object.keys(content).sort()).toEqual(Object.keys(contentMap).sort());
    for (const [ourId, detail] of Object.entries(content)) {
      const fedbId = contentMap[ourId as keyof typeof contentMap].fedbId;
      const entry = sourceById.get(fedbId);
      expect(detail.instructions, ourId).toEqual(entry?.instructions);
      expect(detail.images, ourId).toEqual(
        entry?.images.map((image) => `/exercise-images/${image}`),
      );
    }
  });
});
