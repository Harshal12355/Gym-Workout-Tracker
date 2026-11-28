import { toUnit, type Unit } from "../../domain/workout";

const storageKey = "gym.defaultUnit";

export function readDefaultUnit(): Unit {
  try {
    return toUnit(localStorage.getItem(storageKey) ?? "");
  } catch {
    // Blocked storage falls back to kg, the unit new routines start with.
    return "kg";
  }
}

export function saveDefaultUnit(unit: Unit): void {
  try {
    localStorage.setItem(storageKey, unit);
  } catch {
    // Blocked storage keeps the choice for this page only.
  }
}
