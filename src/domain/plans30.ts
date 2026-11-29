import data from "../../catalog/plans30.json";
import { findProgram, type Program, type ProgramDay } from "./programs";

export type PlanDay =
  | { day: number; rest: true }
  | { day: number; programId: string; dayId: string };

export interface Plan30 {
  id: string;
  name: string;
  summary: string;
  cover: string;
  days: PlanDay[];
}

export type DayStatus = "done" | "next" | "locked" | "rest";

export const plans30: Plan30[] = data.plans as Plan30[];

export function plan30RoutineId(plan: Plan30, day: number): string {
  return `plan30:${plan.id}:${day}`;
}

/** The program and program day behind a workout day, or undefined for a rest day. */
export function dayWorkout(
  day: PlanDay,
): { program: Program; programDay: ProgramDay } | undefined {
  if ("rest" in day) return undefined;
  const program = findProgram(day.programId);
  const programDay = program?.days.find((item) => item.id === day.dayId);
  return program && programDay ? { program, programDay } : undefined;
}

/**
 * Index into `plan.days` of the next day to do, or `plan.days.length` when the plan is finished.
 * The most recently finished workout day sets the position, so finishing Day 1 again after the
 * last day starts a new run without erasing history. Rest days after it are skipped.
 */
export function planProgress(
  plan: Plan30,
  completed: { routineId: string; endedAt?: number | null }[],
): number {
  const dayIndex = new Map<string, number>();
  plan.days.forEach((day, index) => {
    if (!("rest" in day)) dayIndex.set(plan30RoutineId(plan, day.day), index);
  });
  // Array.sort is stable, so sessions without a time keep their given order.
  const ordered = [...completed].sort(
    (a, b) => (a.endedAt ?? 0) - (b.endedAt ?? 0),
  );
  let last = -1;
  for (const session of ordered) last = dayIndex.get(session.routineId) ?? last;
  let next = last + 1;
  while (next < plan.days.length && "rest" in plan.days[next]) next += 1;
  return next;
}

export function dayStatus(
  plan: Plan30,
  index: number,
  progress: number,
): DayStatus {
  if ("rest" in plan.days[index]) return "rest";
  if (index < progress) return "done";
  return index === progress ? "next" : "locked";
}
