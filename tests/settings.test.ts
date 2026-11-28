import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { backupFileName } from "../src/features/settings/backup";
import {
  readDefaultUnit,
  saveDefaultUnit,
} from "../src/features/settings/preferences";

// backup.ts imports the app's Firebase setup, which needs a browser; only the pure helper is tested here.
vi.mock("../src/lib/firebase", () => ({ getDatabase: vi.fn() }));

const store = new Map<string, string>();

beforeEach(() => {
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  store.clear();
});

describe("backup file name", () => {
  it("uses the local calendar date with zero padding", () => {
    expect(backupFileName(new Date(2026, 0, 5, 9))).toBe(
      "gym-backup-2026-01-05.json",
    );
  });

  it("does not shift late-evening times to the next day", () => {
    expect(backupFileName(new Date(2026, 10, 28, 23, 59))).toBe(
      "gym-backup-2026-11-28.json",
    );
  });
});

describe("default weight unit", () => {
  it("defaults to kg when nothing is stored", () => {
    expect(readDefaultUnit()).toBe("kg");
  });

  it("reads back the saved unit", () => {
    saveDefaultUnit("lb");
    expect(readDefaultUnit()).toBe("lb");
  });

  it("falls back to kg for an invalid stored value", () => {
    store.set("gym.defaultUnit", "stone");
    expect(readDefaultUnit()).toBe("kg");
  });

  it("falls back to kg when storage is blocked", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    expect(readDefaultUnit()).toBe("kg");
    expect(() => saveDefaultUnit("lb")).not.toThrow();
  });
});
