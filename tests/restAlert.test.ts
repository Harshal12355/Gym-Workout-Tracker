import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  readRestAlertSettings,
  saveRestAlertSettings,
} from "../src/features/session/restAlert";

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

describe("rest alert settings", () => {
  it("defaults to vibration on and sound and voice off", () => {
    expect(readRestAlertSettings()).toEqual({
      vibrate: true,
      sound: false,
      voice: false,
    });
  });

  it("reads back what was saved", () => {
    saveRestAlertSettings({ vibrate: false, sound: true, voice: true });
    expect(readRestAlertSettings()).toEqual({
      vibrate: false,
      sound: true,
      voice: true,
    });
  });

  it("loads settings saved before voice existed with voice off", () => {
    store.set("gym.restAlert", JSON.stringify({ vibrate: false, sound: true }));
    expect(readRestAlertSettings()).toEqual({
      vibrate: false,
      sound: true,
      voice: false,
    });
  });

  it("falls back to defaults for invalid JSON", () => {
    store.set("gym.restAlert", "{not json");
    expect(readRestAlertSettings()).toEqual({
      vibrate: true,
      sound: false,
      voice: false,
    });
  });

  it("falls back to defaults when a field is not a boolean", () => {
    store.set("gym.restAlert", JSON.stringify({ vibrate: "yes", sound: true }));
    expect(readRestAlertSettings()).toEqual({
      vibrate: true,
      sound: false,
      voice: false,
    });
  });

  it("falls back to defaults when voice is not a boolean", () => {
    store.set(
      "gym.restAlert",
      JSON.stringify({ vibrate: false, sound: true, voice: "on" }),
    );
    expect(readRestAlertSettings()).toEqual({
      vibrate: true,
      sound: false,
      voice: false,
    });
  });
});
