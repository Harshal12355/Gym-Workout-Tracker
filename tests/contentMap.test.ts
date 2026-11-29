import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import catalog from "../catalog/exercises.json";
import contentMap from "../catalog/exercise-content-map.json";

const fedb: { id: string; images: string[]; instructions: string[] }[] =
  JSON.parse(readFileSync("catalog/free-exercise-db.json", "utf8"));
const map: Record<string, { fedbId: string; method: string; note: string }> =
  contentMap;
const entries = Object.entries(map);

describe("exercise content map", () => {
  it("maps only exercises that exist in our catalog", () => {
    const ids = new Set(catalog.exercises.map((exercise) => exercise.id));
    expect(entries.filter(([ourId]) => !ids.has(ourId))).toEqual([]);
  });

  it("points only at Free Exercise DB entries that exist", () => {
    const ids = new Set(fedb.map((entry) => entry.id));
    expect(entries.filter(([, entry]) => !ids.has(entry.fedbId))).toEqual([]);
  });

  it("uses a known method and never maps one source entry twice", () => {
    expect(
      entries.filter(
        ([, entry]) => entry.method !== "exact" && entry.method !== "proposed",
      ),
    ).toEqual([]);
    const owners = new Map<string, string[]>();
    for (const [ourId, entry] of entries)
      owners.set(entry.fedbId, [...(owners.get(entry.fedbId) ?? []), ourId]);
    // A shared target is allowed only when the note explains it.
    const unexplained = [...owners].filter(
      ([, ourIds]) =>
        ourIds.length > 1 &&
        ourIds.some((id) => !map[id].note.toLowerCase().includes("shared")),
    );
    expect(unexplained).toEqual([]);
  });

  it("has every image of every mapped exercise on disk", () => {
    const images = new Map(fedb.map((entry) => [entry.id, entry.images]));
    const missing = entries
      .flatMap(([, entry]) =>
        (images.get(entry.fedbId) ?? []).map(
          (_, index) => `public/exercise-images/${entry.fedbId}/${index}.jpg`,
        ),
      )
      .filter((path) => !existsSync(path));
    expect(missing).toEqual([]);
  });

  it("only maps entries that have instructions", () => {
    const withText = new Set(
      fedb
        .filter((entry) => entry.instructions.length > 0)
        .map((entry) => entry.id),
    );
    expect(entries.filter(([, entry]) => !withText.has(entry.fedbId))).toEqual(
      [],
    );
  });

  it("only maps exercises the reviewer accepted", () => {
    const accepted = new Set(
      readFileSync("research/exercise-mapping-verdicts.csv", "utf8")
        .split("\n")
        .filter((line) => line.split(",")[1] === "ACCEPT")
        .map((line) => line.split(",")[0]),
    );
    expect(entries.filter(([ourId]) => !accepted.has(ourId))).toEqual([]);
  });
});
