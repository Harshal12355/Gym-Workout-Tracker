import { beforeEach, describe, expect, it, vi } from "vitest";

const generateContent = vi.fn();
const firebase = vi.hoisted(() => ({ emulatorMode: true }));

vi.mock("firebase/ai", () => ({
  getAI: vi.fn(() => ({})),
  getGenerativeModel: vi.fn(() => ({ generateContent })),
  GoogleAIBackend: class {},
  Schema: new Proxy({}, { get: () => (options: object) => ({ ...options }) }),
}));
vi.mock("../src/lib/firebase", () => ({
  app: {},
  get emulatorMode() {
    return firebase.emulatorMode;
  },
}));

import {
  aiErrorMessage,
  createRateLimiter,
  isAiParseAvailable,
  parseMealWithAi,
  readAiItems,
} from "../src/features/food/aiParse";

const good = {
  name: "cooked jasmine rice",
  grams: 150,
  amount: null,
  unit: null,
  usdaQuery: "Rice, white, long-grain, cooked",
};

describe("readAiItems", () => {
  it("keeps a valid item", () => {
    expect(readAiItems(JSON.stringify({ items: [good] }))).toEqual([good]);
  });
  it("drops items missing a name or query", () => {
    const items = [good, { ...good, name: " " }, { grams: 5 }, "x", null];
    expect(readAiItems(JSON.stringify({ items }))).toHaveLength(1);
  });
  it("clamps grams to 0-5000 and nulls non-numbers", () => {
    const items = [
      { ...good, grams: -20 },
      { ...good, grams: 90000 },
      { ...good, grams: "12" },
    ];
    expect(
      readAiItems(JSON.stringify({ items })).map((item) => item.grams),
    ).toEqual([0, 5000, null]);
  });
  it("caps the list at 40 items", () => {
    const items = Array.from({ length: 60 }, () => good);
    expect(readAiItems(JSON.stringify({ items }))).toHaveLength(40);
  });
  it("throws on non-JSON or the wrong shape", () => {
    expect(() => readAiItems("not json")).toThrow(/unreadable/);
    expect(() => readAiItems('{"items":"x"}')).toThrow(/unreadable/);
    expect(() => readAiItems("null")).toThrow(/unreadable/);
  });
});

describe("createRateLimiter", () => {
  it("allows the limit per window, then frees slots", () => {
    const take = createRateLimiter(2, 1000);
    expect([take(0), take(1), take(2)]).toEqual([true, true, false]);
    expect(take(1001)).toBe(true);
  });
});

describe("aiErrorMessage", () => {
  it.each([
    ["PERMISSION_DENIED: API not enabled", "isn't switched on"],
    ["got 429 Too Many Requests", "busy"],
    ["Failed to fetch", "offline"],
    ["boom", "failed"],
  ])("maps %s", (message, expected) => {
    expect(aiErrorMessage(new Error(message))).toContain(expected);
  });
});

describe("availability and calls", () => {
  beforeEach(() => {
    generateContent.mockReset();
    firebase.emulatorMode = true;
    vi.stubGlobal("navigator", { onLine: true });
  });
  it("is unavailable in emulator mode", async () => {
    expect(isAiParseAvailable()).toBe(false);
    await expect(parseMealWithAi("rice")).rejects.toThrow(/local parser/);
    expect(generateContent).not.toHaveBeenCalled();
  });
  it("rejects empty and oversized input", async () => {
    await expect(parseMealWithAi("  ")).rejects.toThrow(/Type what/);
    await expect(parseMealWithAi("x".repeat(1001))).rejects.toThrow(/1000/);
  });
  it("returns validated items when available", async () => {
    firebase.emulatorMode = false;
    generateContent.mockResolvedValue({
      response: { text: () => JSON.stringify({ items: [good] }) },
    });
    expect(isAiParseAvailable()).toBe(true);
    await expect(parseMealWithAi("150g rice")).resolves.toEqual([good]);
  });
  it("maps service errors to plain messages", async () => {
    firebase.emulatorMode = false;
    generateContent.mockRejectedValue(new Error("PERMISSION_DENIED"));
    await expect(parseMealWithAi("rice")).rejects.toThrow(/switched on/);
  });
});
