import { describe, expect, it, vi } from "vitest";
import { chunk, needsReauth } from "../src/features/settings/accountErasure";

// accountErasure.ts imports the app's Firebase setup, which needs a browser; only chunk is tested here.
vi.mock("../src/lib/firebase", () => ({}));

describe("chunk", () => {
  it("splits into groups of at most the size, keeping order", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
  it("returns no groups for an empty list", () => {
    expect(chunk([], 400)).toEqual([]);
  });
});

describe("needsReauth", () => {
  const now = Date.parse("2026-01-01T12:00:00Z");
  it("is false for a sign-in within 5 minutes", () => {
    expect(needsReauth("Thu, 01 Jan 2026 11:56:00 GMT", now)).toBe(false);
  });
  it("is true after 5 minutes", () => {
    expect(needsReauth("Thu, 01 Jan 2026 11:54:00 GMT", now)).toBe(true);
  });
  it("is true when the time is missing or unreadable", () => {
    expect(needsReauth(undefined, now)).toBe(true);
    expect(needsReauth("nope", now)).toBe(true);
  });
});
