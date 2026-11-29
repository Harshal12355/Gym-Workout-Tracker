import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  dayStatus,
  dayWorkout,
  plan30RoutineId,
  plans30,
  planProgress,
  type Plan30,
} from "../src/domain/plans30";

const plan = plans30.find((item) => item.id === "build-muscle") as Plan30;
const finished = (...days: number[]) =>
  days.map((day) => ({ routineId: plan30RoutineId(plan, day) }));

describe("30-day plans", () => {
  it("has four plans with unique ids", () => {
    expect(plans30).toHaveLength(4);
    expect(new Set(plans30.map((item) => item.id)).size).toBe(4);
  });

  it.each(plans30)("$id has days 1-30 that all resolve", (item) => {
    expect(item.days.map((day) => day.day)).toEqual(
      Array.from({ length: 30 }, (_, index) => index + 1),
    );
    for (const day of item.days)
      if (!("rest" in day)) expect(dayWorkout(day)).toBeDefined();
  });

  // Rule: a plan never has two rest days in a row, and starts and ends on the schedule it declares.
  it.each(plans30)("$id never has two rest days in a row", (item) => {
    item.days.slice(1).forEach((day, index) => {
      expect("rest" in day && "rest" in item.days[index]).toBe(false);
    });
    expect("rest" in item.days[0]).toBe(false);
  });

  it.each(plans30)("$id cover exists under public/", (item) => {
    expect(existsSync(`public${item.cover}`)).toBe(true);
  });
});

describe("planProgress and dayStatus", () => {
  it("starts at day 1 with no history", () => {
    expect(planProgress(plan, [])).toBe(0);
    expect(dayStatus(plan, 0, 0)).toBe("next");
    expect(dayStatus(plan, 1, 0)).toBe("locked");
  });

  it("moves past a finished day", () => {
    const progress = planProgress(plan, finished(1));
    expect(progress).toBe(1);
    expect(dayStatus(plan, 0, progress)).toBe("done");
    expect(dayStatus(plan, 1, progress)).toBe("next");
  });

  it("skips rest days", () => {
    // Days 1-3 are workouts, day 4 is rest, day 5 is the next workout.
    const progress = planProgress(plan, finished(1, 2, 3));
    expect(progress).toBe(4);
    expect(dayStatus(plan, 3, progress)).toBe("rest");
    expect(dayStatus(plan, 4, progress)).toBe("next");
  });

  it("ignores sessions from other plans and other days' order", () => {
    expect(planProgress(plan, [{ routineId: "plan:chest:chest" }])).toBe(0);
    expect(planProgress(plan, [{ routineId: "plan30:other:1" }])).toBe(0);
    expect(planProgress(plan, finished(2))).toBe(2);
  });

  it("starts a new run when Day 1 is finished again after the last day", () => {
    const all = plan.days.flatMap((day) => (!("rest" in day) ? [day.day] : []));
    const rerun = [...finished(...all), ...finished(1)].map(
      (session, index) => ({ ...session, endedAt: index + 1 }),
    );
    expect(planProgress(plan, rerun)).toBe(1);
  });

  it("finishes after the last workout day", () => {
    const all = plan.days.flatMap((day) => (!("rest" in day) ? [day.day] : []));
    const progress = planProgress(plan, finished(...all));
    expect(progress).toBe(30);
    expect(
      plan.days.map((_, index) => dayStatus(plan, index, progress)),
    ).not.toContain("next");
  });
});
