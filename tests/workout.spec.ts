import { test, expect, type Page } from "@playwright/test";
import * as fs from "node:fs/promises";
import type { Backup } from "../src/features/settings/backup";
import { nutrientsFor, searchFoods, type FoodDb } from "../src/domain/foodDb";
import { computePlan } from "../src/domain/nutritionTargets";
// Signing in lands on Training; routines live under Custom in the bottom bar.
async function expectRoutinesHome(page: Page) {
  await expect(
    page.getByRole("link", { name: "TRAINING", exact: true }),
  ).toBeVisible();
  // Retry the tab click: on this Mac the browser occasionally freezes for ~40 s and drops a click.
  await expect(async () => {
    await page.getByRole("link", { name: "Custom", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Your routines" }),
    ).toBeVisible({ timeout: 2000 });
  }).toPass({ timeout: 60000 });
}
// The workout screen hides the bottom bar, so leave through its back link first.
async function openTab(
  page: Page,
  destination: "Training" | "Custom" | "Food" | "Exercises" | "Report" | "Me",
) {
  const tab = page.getByRole("link", { name: destination, exact: true });
  if (!(await tab.isVisible())) await page.locator("a.back").click();
  await tab.click();
}
async function openRoutines(page: Page) {
  await openTab(page, "Custom");
}
async function openProgress(
  page: Page,
  section: "History" | "Records" | "Muscles",
) {
  await openTab(page, "Report");
  await page.getByRole("link", { name: section, exact: true }).click();
}
async function openMe(page: Page, item: "Settings" | "Tools") {
  await openTab(page, "Me");
  await page.getByRole("link", { name: item, exact: true }).click();
}
// Sign out lives on the Me screen at phone width.
async function signOut(page: Page) {
  await openTab(page, "Me");
  await page.getByRole("button", { name: "Sign out" }).click();
}
async function login(page: Page, name: string) {
  await page.goto("/");
  await page.getByLabel("Keep workouts on this trusted device").check();
  await page.getByLabel("Local test name").fill(name);
  await page.getByRole("button", { name: "Enter local test account" }).click();
  await expectRoutinesHome(page);
}
async function createRoutine(page: Page, name: string) {
  await page.getByRole("link", { name: "Create routine" }).click();
  await page.getByLabel("Routine name").fill(name);
  await page.getByLabel("Search exercises").fill("Fire Hydrant");
  await page
    .getByRole("button", { name: "Add Fire Hydrant", exact: true })
    .click();
  await page.getByRole("button", { name: "Save routine", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your routines" }),
  ).toBeVisible();
}
test("create, log, reload, finish and review frozen history", async ({
  page,
}) => {
  await login(page, `workout-${Date.now()}`);
  await createRoutine(page, "Leg day");
  await page
    .getByRole("button", { name: "Start Leg day", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Leg day", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Weight for set 1").fill("20");
  await page.getByLabel("Reps for set 1").fill("12");
  await page.getByRole("button", { name: "Log set 1", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Edit set 1", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Cloud confirmed", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Edit set 1", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Pause workout" }).click();
  await expect(
    page.getByRole("button", { name: "Resume workout" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Resume workout" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Resume workout" }).click();
  await page.getByRole("button", { name: "Finish workout" }).click();
  await expect(
    page.getByRole("heading", { name: "Workout complete" }),
  ).toBeVisible();
  await expect(page.getByText("20 kg × 12 reps")).toBeVisible();
  await openRoutines(page);
  await page.getByRole("link", { name: "Edit Leg day", exact: true }).click();
  await page.getByLabel("Routine name").fill("Changed routine");
  await page.getByRole("button", { name: "Save routine", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your routines" }),
  ).toBeVisible();
  await openProgress(page, "History");
  await page.getByRole("link", { name: /Leg day/ }).click();
  await expect(
    page.getByRole("heading", { name: "Leg day", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("20 kg × 12 reps")).toBeVisible();
  await page.screenshot({
    path: "test-results/history-mobile.png",
    fullPage: true,
  });
});
test("cached workout accepts a set offline, recovers after reload and synchronizes once", async ({
  page,
  context,
}) => {
  await login(page, `offline-${Date.now()}`);
  await createRoutine(page, "Offline day");
  await page
    .getByRole("button", { name: "Start Offline day", exact: true })
    .click();
  await expect(
    page.getByText("Cloud confirmed", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Offline day", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Log set 1", exact: true }),
  ).toBeEnabled();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await expect(
    page.getByText("Cloud confirmed", { exact: true }),
  ).toBeVisible();
  await context.setOffline(true);
  await page.getByLabel("Weight for set 1").fill("15");
  await page.getByRole("button", { name: "Log set 1", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Edit set 1", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText("Queued on this device", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Edit set 1", exact: true }),
  ).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText("Cloud confirmed", { exact: true })).toBeVisible({
    timeout: 30000,
  });
  await page.getByRole("button", { name: "Finish workout" }).click();
  await expect(page.getByText("15 kg × 10 reps")).toHaveCount(1);
});
test("sign out hides private data and a second account starts empty", async ({
  page,
}) => {
  await login(page, `alice-${Date.now()}`);
  await createRoutine(page, "Private routine");
  await expect(
    page.getByText("Cloud confirmed", { exact: true }),
  ).toBeVisible();
  await signOut(page);
  await expect(
    page.getByRole("heading", { name: "Make every set count." }),
  ).toBeVisible();
  await page.getByLabel("Local test name").fill(`bob-${Date.now()}`);
  await page.getByRole("button", { name: "Enter local test account" }).click();
  await expectRoutinesHome(page);
  await expect(page.getByText("Private routine", { exact: true })).toHaveCount(
    0,
  );
});

test("offline finish retains the set and sign-out waits for connectivity", async ({
  page,
  context,
}) => {
  await login(page, `finish-${Date.now()}`);
  await createRoutine(page, "Queued finish");
  await page
    .getByRole("button", { name: "Start Queued finish", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Queued finish", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Log set 1", exact: true }),
  ).toBeEnabled();
  await expect(
    page.getByText("Cloud confirmed", { exact: true }),
  ).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.getByRole("button", { name: "Log set 1", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("Enter a weight");
  await page.getByLabel("Weight for set 1").fill("0");
  await page.getByRole("button", { name: "Log set 1", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Edit set 1", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Finish workout" }).click();
  await expect(
    page.getByRole("heading", { name: "Workout complete" }),
  ).toBeVisible();
  await expect(
    page.getByText("Queued on this device", { exact: true }),
  ).toBeVisible();
  await signOut(page);
  await expect(page.getByRole("alert")).toContainText(
    "Reconnect before signing out",
  );
  // Signing out went through History and Me, so go back to the finished workout.
  await page.goBack();
  await page.goBack();
  await page.reload();
  await expect(page.getByText("0 kg × 10 reps")).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText("Cloud confirmed", { exact: true })).toBeVisible({
    timeout: 30000,
  });
  await page.reload();
  await expect(page.getByText("0 kg × 10 reps")).toHaveCount(1);
});

test("desktop editor filters, reorders and validates targets without horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await login(page, `editor-${Date.now()}`);
  await page.getByRole("link", { name: "Create routine" }).click();
  await page.getByLabel("Routine name").fill("A".repeat(160));
  await page.getByLabel("Search exercises").fill("Fire Hydrant");
  await page
    .getByRole("button", { name: "Add Fire Hydrant", exact: true })
    .click();
  await page.getByLabel("Search exercises").fill("Glute Bridge Abduction");
  await page
    .getByRole("button", { name: "Add Glute Bridge Abduction", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Move Glute Bridge Abduction up" })
    .click();
  await page.getByLabel("Sets for Glute Bridge Abduction 1").fill("0");
  await page.getByRole("button", { name: "Save routine", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("1–20 sets");
  await page.getByLabel("Sets for Glute Bridge Abduction 1").fill("2");
  await expect(page.locator("body")).toHaveJSProperty("scrollWidth", 1440);
  await page.screenshot({
    path: "test-results/editor-desktop.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Save routine", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your routines" }),
  ).toBeVisible();
});

test("rejected offline changes remain recoverable after reload and block sign-out", async ({
  page,
  context,
}) => {
  await login(page, `reject-${Date.now()}`);
  await createRoutine(page, "Rejected set");
  await page
    .getByRole("button", { name: "Start Rejected set", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Rejected set", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Log set 1", exact: true }),
  ).toBeEnabled();
  await expect(
    page.getByText("Cloud confirmed", { exact: true }),
  ).toBeVisible();
  const storage = await context.storageState({ indexedDB: true });
  const secondContext = await context
    .browser()!
    .newContext({ storageState: storage });
  const second = await secondContext.newPage();
  try {
    await second.goto(page.url());
    await expect(
      second.getByRole("button", { name: "Continue on this device" }),
    ).toBeVisible();
    await context.setOffline(true);
    await page.getByLabel("Weight for set 1").fill("37");
    await page.getByRole("button", { name: "Log set 1", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Edit set 1", exact: true }),
    ).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole("button", { name: "Edit set 1", exact: true }),
    ).toBeVisible();
    await second
      .getByRole("button", { name: "Continue on this device" })
      .click();
    await expect(
      second.getByRole("button", { name: "Log set 1", exact: true }),
    ).toBeEnabled();
    await context.setOffline(false);
    await expect(
      page.getByRole("heading", { name: "Review unsaved changes" }),
    ).toBeVisible({ timeout: 30000 });
    await expect(page.getByTestId("recovery-values")).toContainText("37");
    await signOut(page);
    await expect(
      page.getByRole("heading", { name: "Review unsaved changes" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Download recovery data" }),
    ).toBeVisible();
  } finally {
    await secondContext.close();
  }
});

test("sign-out freezes new workout writes while waiting for acknowledgment", async ({
  page,
  context,
}) => {
  // The desktop sidebar keeps Sign out beside the workout; on a phone it lives on Me.
  await page.setViewportSize({ width: 1280, height: 900 });
  await login(page, `drain-${Date.now()}`);
  await createRoutine(page, "Drain session");
  await page
    .getByRole("button", { name: "Start Drain session", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Drain session", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Log set 1", exact: true }),
  ).toBeEnabled();
  await expect(
    page.getByText("Cloud confirmed", { exact: true }),
  ).toBeVisible();
  await context.route("http://127.0.0.1:8080/**", (route) => route.abort());
  await page.getByLabel("Weight for set 1").fill("22");
  await page.getByRole("button", { name: "Log set 1", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Edit set 1", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(
    page.getByRole("button", { name: "Log set 2", exact: true }),
  ).toBeDisabled();
  await context.unroute("http://127.0.0.1:8080/**");
});

test("Google button completes the emulator provider popup", async ({
  page,
}) => {
  const name = `google-${Date.now()}`;
  await login(page, name);
  await signOut(page);
  await expect(
    page.getByRole("heading", { name: "Make every set count." }),
  ).toBeVisible();
  const popupPromise = page.waitForEvent("popup");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  const popup = await popupPromise;
  await popup.getByText("Sign-in with Google.com", { exact: true }).waitFor();
  await popup.getByText(name, { exact: true }).click();
  await expectRoutinesHome(page);
});

test("offline start and set reconcile together without a false recovery conflict", async ({
  page,
  context,
}) => {
  await login(page, `offline-start-${Date.now()}`);
  await createRoutine(page, "Cached routine");
  await page
    .getByRole("link", { name: "Edit Cached routine", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Fire Hydrant", exact: true }),
  ).toBeVisible();
  await openRoutines(page);
  await expect(
    page.getByRole("button", { name: "Start Cached routine", exact: true }),
  ).toBeEnabled();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page
    .getByRole("button", { name: "Start Cached routine", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Cached routine", exact: true }),
  ).toBeVisible({ timeout: 30000 });
  await page.getByLabel("Weight for set 1").fill("12");
  await page.getByRole("button", { name: "Log set 1", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Edit set 1", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Edit set 1", exact: true }),
  ).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText("Cloud confirmed", { exact: true })).toBeVisible({
    timeout: 30000,
  });
  await signOut(page);
  await expect(
    page.getByRole("heading", { name: "Make every set count." }),
  ).toBeVisible();
});

test("previous set values from the last completed workout fill the inputs", async ({
  page,
}) => {
  await login(page, `previous-${Date.now()}`);
  await createRoutine(page, "Repeat day");
  await page
    .getByRole("button", { name: "Start Repeat day", exact: true })
    .click();
  await page.getByLabel("Weight for set 1").fill("20");
  await page.getByLabel("Reps for set 1").fill("12");
  await page.getByRole("button", { name: "Log set 1", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Edit set 1", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Finish workout" }).click();
  await expect(
    page.getByRole("heading", { name: "Workout complete" }),
  ).toBeVisible();
  await openRoutines(page);
  await page
    .getByRole("button", { name: "Start Repeat day", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Previous set 1: 20 × 12",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^Previous set 2/ }),
  ).toHaveCount(0);
  await page
    .getByRole("button", {
      name: "Previous set 1: 20 × 12",
      exact: true,
    })
    .click();
  await expect(page.getByLabel("Weight for set 1")).toHaveValue("20");
  await expect(page.getByLabel("Reps for set 1", { exact: true })).toHaveValue(
    "12",
  );
  await page.getByRole("button", { name: "Log set 1", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Edit set 1", exact: true }),
  ).toBeVisible();
});

test("tools page loads plates and estimates a one-rep max", async ({
  page,
}) => {
  await login(page, `tools-${Date.now()}`);
  await openMe(page, "Tools");
  await page.getByLabel("Target weight").fill("100");
  await expect(page.getByText("1 × 25 kg", { exact: true })).toBeVisible();
  await expect(page.getByText("1 × 15 kg", { exact: true })).toBeVisible();
  await expect(page.getByText("Loaded: 100 kg", { exact: true })).toBeVisible();
  await page.getByLabel("Target weight").fill("101.3");
  await expect(
    page.getByText("Closest without going over: 101 kg", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Lifted weight").fill("100");
  await page.getByLabel("Repetitions").fill("5");
  await expect(
    page.getByText("Estimated 1RM: 116.7 kg", { exact: true }),
  ).toBeVisible();
});

test("records page shows heaviest set, estimated one-rep max and session volume", async ({
  page,
}) => {
  await login(page, `records-${Date.now()}`);
  await createRoutine(page, "Record day");
  await page
    .getByRole("button", { name: "Start Record day", exact: true })
    .click();
  await page.getByLabel("Weight for set 1").fill("50");
  await page.getByLabel("Reps for set 1").fill("5");
  await page.getByRole("button", { name: "Log set 1", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Edit set 1", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Weight for set 2").fill("60");
  await page.getByLabel("Reps for set 2").fill("3");
  await page.getByRole("button", { name: "Log set 2", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Edit set 2", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Finish workout" }).click();
  await expect(
    page.getByRole("heading", { name: "Workout complete" }),
  ).toBeVisible();
  await openProgress(page, "Records");
  await expect(
    page.getByRole("heading", { name: "Fire Hydrant", exact: true }),
  ).toBeVisible();
  const record = page.getByRole("article");
  const stat = (label: string) =>
    record
      .locator("div", { has: page.getByText(label, { exact: true }) })
      .locator("dd");
  await expect(stat("Heaviest set")).toHaveText("60 kg");
  await expect(stat("Best estimated 1RM")).toHaveText("66 kg");
  await expect(stat("Best session volume")).toHaveText("430 kg");
});

test("muscle frequency counts completed sets for each body part of the exercise", async ({
  page,
}) => {
  await login(page, `frequency-${Date.now()}`);
  await createRoutine(page, "Glute day");
  await page
    .getByRole("button", { name: "Start Glute day", exact: true })
    .click();
  for (const set of [1, 2]) {
    await page.getByLabel(`Weight for set ${set}`).fill("0");
    await page.getByLabel(`Reps for set ${set}`).fill("10");
    await page
      .getByRole("button", { name: `Log set ${set}`, exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: `Edit set ${set}`, exact: true }),
    ).toBeVisible();
  }
  await page.getByRole("button", { name: "Finish workout" }).click();
  await expect(
    page.getByRole("heading", { name: "Workout complete" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 360, height: 800 });
  await openProgress(page, "Muscles");
  await expect(
    page.getByRole("heading", { name: "Muscle frequency", exact: true }),
  ).toBeVisible();
  const bodyMap = page.getByRole("img", { name: /^Body map, last 7 days/ });
  await expect(bodyMap).toBeVisible();
  await expect(bodyMap).toHaveAttribute(
    "aria-label",
    /Most trained: glutes, legs \(2 sets\)/,
  );
  for (const bodyPart of ["Glutes", "Legs"]) {
    await expect(
      bodyMap
        .locator("title", { hasText: `${bodyPart}: 2 sets this week` })
        .first(),
    ).toBeAttached();
  }
  await expect(
    bodyMap.locator("title", { hasText: "Chest: 0 sets this week" }).first(),
  ).toBeAttached();
  const legsButton = page.getByRole("button", { name: "legs", exact: true });
  await expect(legsButton).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("status").last()).toHaveText(
    "Tap a body area or a row below",
  );
  // Click a shape, not the group centre, which falls in the gap between the legs.
  await bodyMap
    .locator("g.bodyRegion", { hasText: "Legs:" })
    .first()
    .locator("path")
    .first()
    .click();
  await expect(legsButton).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("status").last()).toHaveText(
    "Legs: 2 sets this week",
  );
  await legsButton.click();
  await expect(legsButton).toHaveAttribute("aria-pressed", "false");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
  for (const bodyPart of ["glutes", "legs"]) {
    await expect(
      page
        .getByRole("row", { name: new RegExp(`^${bodyPart}\\b`) })
        .getByRole("cell")
        .first(),
    ).toHaveText("2");
  }
});

test("rest end vibrates once and skipping rest stays silent", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const calls: unknown[] = [];
    Object.defineProperty(window, "vibrations", { value: calls });
    Object.defineProperty(navigator, "vibrate", {
      value: (pattern: unknown) => calls.push(pattern) > 0,
    });
  });
  await login(page, `rest-alert-${Date.now()}`);
  await page.getByRole("link", { name: "Create routine" }).click();
  await page.getByLabel("Routine name").fill("Short rest");
  await page.getByLabel("Search exercises").fill("Fire Hydrant");
  await page
    .getByRole("button", { name: "Add Fire Hydrant", exact: true })
    .click();
  await page.getByLabel("Rest seconds for Fire Hydrant 1").fill("2");
  await page.getByRole("button", { name: "Save routine", exact: true }).click();
  await page
    .getByRole("button", { name: "Start Short rest", exact: true })
    .click();
  const vibrations = () =>
    page.evaluate(
      () => (window as unknown as { vibrations: unknown[] }).vibrations.length,
    );
  await page.getByLabel("Weight for set 1").fill("10");
  await page.getByRole("button", { name: "Log set 1", exact: true }).click();
  await expect(page.getByText("Ready when you are")).toBeVisible({
    timeout: 10000,
  });
  await expect.poll(vibrations).toBe(1);
  await page.getByLabel("Weight for set 2").fill("10");
  await page.getByRole("button", { name: "Log set 2", exact: true }).click();
  await page.getByRole("button", { name: "Skip rest" }).click();
  await page.waitForTimeout(2500);
  expect(await vibrations()).toBe(1);
});
test("superset skips rest after the first exercise and groups the history view", async ({
  page,
}) => {
  await login(page, `superset-${Date.now()}`);
  await page.getByRole("link", { name: "Create routine" }).click();
  await page.getByLabel("Routine name").fill("Paired day");
  for (const name of ["Fire Hydrant", "Glute Bridge Abduction"]) {
    await page.getByLabel("Search exercises").fill(name);
    await page
      .getByRole("button", { name: `Add ${name}`, exact: true })
      .click();
  }
  const link = page.getByRole("button", {
    name: "Superset Fire Hydrant with Glute Bridge Abduction",
  });
  await expect(link).toHaveAttribute("aria-pressed", "false");
  await link.click();
  await expect(link).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Save routine", exact: true }).click();
  await page
    .getByRole("button", { name: "Start Paired day", exact: true })
    .click();
  const group = page.getByRole("region", {
    name: "Superset: Fire Hydrant, Glute Bridge Abduction",
  });
  await expect(group).toBeVisible();
  await expect(
    group.getByText("No rest — next: Glute Bridge Abduction"),
  ).toBeVisible();
  const [first, second] = [
    group.locator("section.sessionExercise").nth(0),
    group.locator("section.sessionExercise").nth(1),
  ];
  await first.getByLabel("Weight for set 1").fill("10");
  await first.getByRole("button", { name: "Log set 1", exact: true }).click();
  await expect(
    first.getByRole("button", { name: "Edit set 1", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Ready when you are")).toBeVisible();
  await second.getByLabel("Weight for set 1").fill("10");
  await second.getByRole("button", { name: "Log set 1", exact: true }).click();
  await expect(page.getByText("Rest between sets")).toBeVisible();
  await page.getByRole("button", { name: "Finish workout" }).click();
  await expect(
    page.getByRole("heading", { name: "Workout complete" }),
  ).toBeVisible();
  await expect(group).toBeVisible();
  await expect(group.getByText("10 kg × 10 reps")).toHaveCount(2);
});

test("settings sets the default unit and downloads a backup", async ({
  page,
}) => {
  await login(page, `settings-${Date.now()}`);
  await openMe(page, "Settings");
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await page.getByLabel("Default unit for new routines").selectOption("lb");
  await openRoutines(page);
  await page.getByRole("link", { name: "Create routine" }).click();
  await page.getByLabel("Routine name").fill("Pound day");
  await expect(page.getByLabel("Weight unit")).toHaveValue("lb");
  await page.getByLabel("Search exercises").fill("Fire Hydrant");
  await page
    .getByRole("button", { name: "Add Fire Hydrant", exact: true })
    .click();
  await page.getByRole("button", { name: "Save routine", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your routines" }),
  ).toBeVisible();
  await openMe(page, "Settings");
  const downloaded = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download backup", exact: true })
    .click();
  const download = await downloaded;
  expect(download.suggestedFilename()).toMatch(
    /^gym-backup-\d{4}-\d{2}-\d{2}\.json$/,
  );
  const backup: Backup = JSON.parse(
    await fs.readFile(await download.path(), "utf8"),
  );
  expect(backup.app).toBe("gym-workout-tracker");
  expect(backup.version).toBe(1);
  expect(backup.routines).toHaveLength(1);
  expect(backup.routines[0].routine.name).toBe("Pound day");
  expect(backup.routines[0].routine.unit).toBe("lb");
});

async function openSignInMethod(page: Page, summary: "Email" | "Phone") {
  await page.getByLabel("Keep workouts on this trusted device").check();
  await page.locator("summary", { hasText: summary }).click();
}

test("email account can be created, signed out and signed back in", async ({
  page,
}) => {
  const email = `mail-${crypto.randomUUID().slice(0, 8)}@example.test`;
  const password = "correct-horse-1";
  await page.goto("/");
  await openSignInMethod(page, "Email");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert")).toContainText("at least 8 characters");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expectRoutinesHome(page);
  await signOut(page);
  await expect(
    page.getByRole("heading", { name: "Make every set count." }),
  ).toBeVisible();
  await openSignInMethod(page, "Email");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("wrong-password-1");
  await page.getByRole("button", { name: "Sign in with email" }).click();
  await expect(page.getByRole("alert")).toHaveText(
    "Email or password is incorrect.",
  );
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in with email" }).click();
  await expectRoutinesHome(page);
  await signOut(page);
  await expect(
    page.getByRole("heading", { name: "Make every set count." }),
  ).toBeVisible();
});

test("password reset for an unknown email stays neutral", async ({ page }) => {
  const email = `nobody-${crypto.randomUUID().slice(0, 8)}@example.test`;
  await page.goto("/");
  await openSignInMethod(page, "Email");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByRole("button", { name: "Forgot password?" }).click();
  await expect(page.getByRole("status")).toHaveText(
    `If an account exists for ${email}, a reset link is on its way.`,
  );
  await expect(page.getByRole("alert")).toHaveCount(0);
});

async function latestPhoneCode(page: Page, number: string): Promise<string> {
  const response = await page.request.get(
    "http://127.0.0.1:9099/emulator/v1/projects/demo-gym-tracker/verificationCodes",
  );
  const body: { verificationCodes: { phoneNumber: string; code: string }[] } =
    await response.json();
  const codes = body.verificationCodes.filter(
    (entry) => entry.phoneNumber === number,
  );
  return codes[codes.length - 1].code;
}

test("phone sign-in rejects a wrong code, resends and verifies", async ({
  page,
}) => {
  const number = "+12155550100";
  await page.goto("/");
  await openSignInMethod(page, "Phone");
  await page.getByLabel("Phone number").fill(number);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByLabel("Verification code")).toBeFocused();
  const first = await latestPhoneCode(page, number);
  const wrong = first === "000000" ? "111111" : "000000";
  await page.getByLabel("Verification code").fill(wrong);
  await page.getByRole("button", { name: "Verify code" }).click();
  await expect(page.getByRole("alert")).toHaveText("That code is not correct.");
  await page.getByRole("button", { name: "Use a different number" }).click();
  await page.getByLabel("Phone number").fill(number);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByLabel("Verification code")).toBeVisible();
  await page
    .getByLabel("Verification code")
    .fill(await latestPhoneCode(page, number));
  await page.getByRole("button", { name: "Verify code" }).click();
  await expectRoutinesHome(page);
  // The account label is hidden at phone width, so check the DOM text only.
  await expect(page.getByText(number)).toBeAttached();
  await signOut(page);
  await expect(
    page.getByRole("heading", { name: "Make every set count." }),
  ).toBeVisible();
});

test("a backup restores into a fresh account and restoring again adds nothing", async ({
  page,
}, testInfo) => {
  await login(page, `backup-source-${Date.now()}`);
  await createRoutine(page, "Restore day");
  await page
    .getByRole("button", { name: "Start Restore day", exact: true })
    .click();
  await page.getByLabel("Weight for set 1").fill("35");
  await page.getByLabel("Reps for set 1").fill("9");
  await page.getByRole("button", { name: "Log set 1", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Edit set 1", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Finish workout" }).click();
  await expect(
    page.getByRole("heading", { name: "Workout complete" }),
  ).toBeVisible();
  await openMe(page, "Settings");
  const downloaded = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download backup", exact: true })
    .click();
  const file = testInfo.outputPath("restore-backup.json");
  await (await downloaded).saveAs(file);

  await signOut(page);
  await expect(
    page.getByRole("heading", { name: "Make every set count." }),
  ).toBeVisible();
  await page.getByLabel("Local test name").fill(`backup-target-${Date.now()}`);
  await page.getByRole("button", { name: "Enter local test account" }).click();
  await expectRoutinesHome(page);
  await openMe(page, "Settings");

  await page.getByLabel("Restore from backup").setInputFiles(file);
  await expect(
    page.getByText("This backup has 1 routine and 1 workout."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Restored" }),
  ).toContainText(
    "Restored 1 routine and 1 workout. Already in your account: 0 routines, 0 workouts.",
    { timeout: 20_000 },
  );

  await openProgress(page, "History");
  await expect(
    page.getByRole("heading", { name: "Restore day" }),
  ).toBeVisible();
  await page.getByRole("link", { name: /Restore day/ }).click();
  await expect(page.getByText("35 kg × 9 reps")).toBeVisible();

  await openMe(page, "Settings");
  await page.getByLabel("Restore from backup").setInputFiles(file);
  await page.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Restored" }),
  ).toContainText(
    "Restored 0 routines and 0 workouts. Already in your account: 1 routine, 1 workout.",
    { timeout: 20_000 },
  );
});

test("deleting the account erases routines and history", async ({ page }) => {
  const name = `delete-me-${Date.now()}`;
  await login(page, name);
  await createRoutine(page, "Doomed day");
  await page
    .getByRole("button", { name: "Start Doomed day", exact: true })
    .click();
  await page.getByLabel("Weight for set 1").fill("30");
  await page.getByLabel("Reps for set 1").fill("8");
  await page.getByRole("button", { name: "Log set 1", exact: true }).click();
  await page.getByRole("button", { name: "Finish workout" }).click();
  await expect(
    page.getByRole("heading", { name: "Workout complete" }),
  ).toBeVisible();
  await openTab(page, "Food");
  await page.getByLabel("Weight (kg)").fill("80");
  await page.getByRole("button", { name: "Save weight" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Saved 80 kg" }),
  ).toBeVisible();

  await openMe(page, "Settings");
  const remove = page.getByRole("button", {
    name: "Delete account",
    exact: true,
  });
  await expect(remove).toBeDisabled();
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await remove.click();
  await expect(
    page.getByRole("heading", { name: "Make every set count." }),
  ).toBeVisible();

  await page.getByLabel("Local test name").fill(name);
  await page.getByRole("button", { name: "Enter local test account" }).click();
  await expectRoutinesHome(page);
  await expect(page.getByText("Doomed day")).toHaveCount(0);
  await openProgress(page, "History");
  await expect(page.getByText("Doomed day")).toHaveCount(0);
  await page.getByRole("link", { name: "Body", exact: true }).click();
  await expect(page.getByText("80 kg")).toHaveCount(0);
});

test("exercise dialog opens from the routine editor and keeps the draft", async ({
  page,
}) => {
  await login(page, `dialog-${Date.now()}`);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.getByRole("link", { name: "Create routine" }).click();
  await page.getByLabel("Routine name").fill("Draft routine");
  await page.getByLabel("Search exercises").fill("Bench Press · Barbell");
  const trigger = page.getByRole("button", {
    name: "Bench Press · Barbell",
    exact: true,
  });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Bench Press · Barbell" });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".infoPhotoCard img")).toHaveCount(2);
  expect(
    await dialog.locator(".infoSteps > li").count(),
  ).toBeGreaterThanOrEqual(3);
  await expect(
    dialog.getByRole("button", { name: "Instructions", exact: true }),
  ).toBeVisible();
  await expect(
    dialog.getByRole("button", { name: "Records", exact: true }),
  ).toBeVisible();
  const overflows = await page.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth,
  );
  expect(overflows).toBe(false);
  await dialog.getByRole("button", { name: "Done", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByLabel("Routine name")).toHaveValue("Draft routine");
  await expect(trigger).toBeFocused();

  await trigger.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(page.getByLabel("Routine name")).toHaveValue("Draft routine");
  await expect(trigger).toBeFocused();

  await trigger.click();
  await expect(dialog).toBeVisible();
  // The top-left corner is outside the centred dialog, so it is the backdrop.
  await page.mouse.click(5, 5);
  await expect(dialog).toBeHidden();
  await expect(page.getByLabel("Routine name")).toHaveValue("Draft routine");
});

async function startRoutineWith(page: Page, routine: string, exercise: string) {
  await page.getByRole("link", { name: "Create routine" }).click();
  await page.getByLabel("Routine name").fill(routine);
  await page.getByLabel("Search exercises").fill(exercise);
  await page
    .getByRole("button", { name: `Add ${exercise}`, exact: true })
    .click();
  await page.getByRole("button", { name: "Save routine", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your routines" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: `Start ${routine}`, exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: routine, exact: true }),
  ).toBeVisible();
}

test("workout dialog shows photos and steps for a mapped exercise", async ({
  page,
}) => {
  await login(page, `workout-dialog-${Date.now()}`);
  await startRoutineWith(page, "Press day", "Bench Press · Barbell");
  const trigger = page.getByRole("button", {
    name: "Bench Press · Barbell",
    exact: true,
  });
  await trigger.click();
  const dialog = page.getByRole("dialog", { name: "Bench Press · Barbell" });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".infoPhotoCard img")).toHaveCount(2);
  await expect(dialog.getByText("Your history")).toHaveCount(0);
  expect(
    await dialog.locator(".infoSteps > li").count(),
  ).toBeGreaterThanOrEqual(3);
  await dialog.getByRole("button", { name: "Done", exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test("workout dialog shows the fallback for an exercise without photos", async ({
  page,
}) => {
  await login(page, `workout-fallback-${Date.now()}`);
  await startRoutineWith(page, "Hydrant day", "Fire Hydrant");
  await page.getByRole("button", { name: "Fire Hydrant", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Fire Hydrant" });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByText("No photos or steps for this exercise yet."),
  ).toBeVisible();
  await expect(
    dialog.getByRole("link", { name: /How to do it/ }),
  ).toHaveAttribute("href", /youtube\.com\/results/);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

async function openPlan(page: Page, name: string) {
  await openTab(page, "Training");
  await page.getByRole("link", { name: "TRAINING", exact: true }).click();
  await page
    .getByRole("link", { name: `View all of ${name}`, exact: true })
    .click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
}

test("start a ready-made plan, log a set and find it in history", async ({
  page,
}) => {
  await login(page, `plan-${Date.now()}`);
  await openPlan(page, "5×5 Strength A");
  await expect(
    page.getByText("Do Day A, rest a day, then repeat."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "5×5 Strength A — Day A", exact: true }),
  ).toBeVisible();
  await page.getByLabel("Weight for set 1").first().fill("60");
  await page.getByLabel("Reps for set 1", { exact: true }).first().fill("5");
  await page
    .getByRole("button", { name: "Log set 1", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Edit set 1", exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Finish workout" }).click();
  await expect(
    page.getByRole("heading", { name: "Workout complete" }),
  ).toBeVisible();
  await openProgress(page, "History");
  await expect(
    page.getByRole("link", { name: /5×5 Strength A — Day A/ }),
  ).toBeVisible();
});

test("save a plan as a routine opens the editor with its exercises", async ({
  page,
}) => {
  await login(page, `plan-save-${Date.now()}`);
  await openPlan(page, "5×5 Strength A");
  await page.getByRole("button", { name: "Save as routine" }).click();
  await expect(
    page.getByRole("heading", { name: "Edit routine" }),
  ).toBeVisible();
  await expect(page.getByLabel("Routine name")).toHaveValue(
    "5×5 Strength A — Day A",
  );
  for (const name of ["Squat · Barbell", "Bench Press · Barbell"])
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeVisible();
});

test("the bottom bar shows on Training and hides on the workout screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await login(page, `bar-${Date.now()}`);
  await openTab(page, "Training");
  const bar = page.getByRole("navigation", { name: "Main navigation" });
  await expect(bar).toBeVisible();
  await expect(bar.getByRole("link")).toHaveText([
    "Training",
    "Custom",
    "Food",
    "Exercises",
    "Report",
    "Me",
  ]);
  await openPlan(page, "5×5 Strength A");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Finish workout" }),
  ).toBeVisible();
  await expect(bar).toBeHidden();
  await page.getByRole("link", { name: "← Training" }).click();
  await expect(bar).toBeVisible();
  await expect(page.locator("a.resume")).toBeVisible();
});

test("the TRAINING tab lists workout cards that open their program", async ({
  page,
}) => {
  await login(page, `cards-${Date.now()}`);
  await openTab(page, "Training");
  await page.getByRole("link", { name: "TRAINING", exact: true }).click();
  const card = page.getByRole("listitem").filter({
    has: page.getByRole("heading", { name: "Chest", exact: true }),
  });
  await expect(card.getByText(/^\d+ exercises$/)).toBeVisible();
  await expect(card.locator(".workoutRows li")).toHaveCount(3);
  await card.getByRole("link", { name: "View all of Chest" }).click();
  await expect(
    page.getByRole("heading", { name: "Chest", level: 1 }),
  ).toBeVisible();
  await page.getByRole("link", { name: "← Training" }).click();
  await expect(
    page.getByRole("link", { name: "TRAINING", exact: true }),
  ).toHaveAttribute("aria-current", "page");
});

test("main screens fit a 360px phone without sideways scrolling", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await login(page, `fit-${Date.now()}`);
  for (const [path, heading] of [
    ["/", "Training"],
    ["/?tab=training", "Training"],
    ["/custom", "Custom"],
    ["/plans/upper-lower", "Upper / Lower"],
    ["/food/setup", "Nutrition setup"],
    ["/exercises", "Exercises"],
    ["/history", "Your history"],
    ["/me", "Me"],
  ]) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: heading, level: 1 }),
    ).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test("PLAN tab unlocks the next day after a finished workout", async ({
  page,
}) => {
  await login(page, `plan30-${Date.now()}`);
  await openTab(page, "Training");
  const days = page.locator(".planDays > li");
  await expect(
    days.nth(0).getByRole("button", { name: "Start" }),
  ).toBeVisible();
  await expect(days.nth(1).getByLabel("Locked")).toBeVisible();
  await days.nth(0).getByRole("button", { name: "Start" }).click();
  await page.getByLabel("Weight for set 1").first().fill("40");
  await page.getByLabel("Reps for set 1", { exact: true }).first().fill("8");
  await page
    .getByRole("button", { name: "Log set 1", exact: true })
    .first()
    .click();
  await expect(
    page.getByRole("button", { name: "Edit set 1", exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Finish workout" }).click();
  await expect(
    page.getByRole("heading", { name: "Workout complete" }),
  ).toBeVisible();
  await openTab(page, "Training");
  await expect(days.nth(0).getByLabel("Done")).toBeVisible();
  await expect(
    days.nth(1).getByRole("button", { name: "Start" }),
  ).toBeVisible();
  await expect(days.nth(1).getByLabel("Locked")).toHaveCount(0);
});

async function startPlanDayOne(page: Page) {
  await openTab(page, "Training");
  await page
    .locator(".planDays > li")
    .first()
    .getByRole("button", { name: "Start" })
    .click();
  await expect(
    page.getByRole("button", { name: "Finish workout" }),
  ).toBeVisible();
}

test("plan day shows Continue while a workout is active", async ({ page }) => {
  await login(page, `plan-active-${Date.now()}`);
  await startPlanDayOne(page);
  await page.locator("a.back").click();
  const first = page.locator(".planDays > li").first();
  await expect(
    first.getByRole("link", { name: "Continue workout" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Start" })).toHaveCount(0);
});

test("discarding a plan session leaves the day as next", async ({ page }) => {
  await login(page, `plan-discard-${Date.now()}`);
  await startPlanDayOne(page);
  await page.getByRole("button", { name: "Discard workout" }).click();
  await page.getByRole("button", { name: "Confirm discard" }).click();
  await expect(
    page.getByRole("heading", { name: "Workout discarded" }),
  ).toBeVisible();
  await openTab(page, "Training");
  const days = page.locator(".planDays > li");
  await expect(
    days.nth(0).getByRole("button", { name: "Start" }),
  ).toBeVisible();
  await expect(days.nth(0).getByLabel("Done")).toHaveCount(0);
});

test("plan dots switch plans, the choice survives tabs, locked days preview read-only", async ({
  page,
}) => {
  await login(page, `plan-dots-${Date.now()}`);
  await openTab(page, "Training");
  const dots = page
    .getByRole("group", { name: "Choose a plan" })
    .getByRole("button");
  await dots.nth(1).click();
  await expect(dots.nth(1)).toHaveAttribute("aria-current", "true");
  await expect(dots.nth(0)).toHaveAttribute("aria-current", "false");
  await page.getByRole("link", { name: "TRAINING", exact: true }).click();
  await page.getByRole("link", { name: "PLAN", exact: true }).click();
  await expect(dots.nth(1)).toHaveAttribute("aria-current", "true");
  await page.locator(".planDay-locked a").first().click();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Start", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Save as routine" }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "← Training" }).click();
  await expect(dots.nth(1)).toHaveAttribute("aria-current", "true");
});

const shots =
  "/private/tmp/claude-501/-Users-harshal-ATDS-Gym-Workout-Tracker/d9e43af9-9c60-4be5-8fd9-a0e73af1c5aa/scratchpad";

/** Number inside a "Protein ... 12 / 80 g" style row. */
async function firstNumber(locator: ReturnType<Page["locator"]>) {
  return Number(((await locator.innerText()).match(/[\d.]+/) ?? ["NaN"])[0]);
}

test("food: set up targets, log a typed meal, save a recipe, edit, delete and quick add", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await login(page, `food-${Date.now()}`);
  const bar = page.getByRole("navigation", { name: "Main navigation" });
  await bar.getByRole("link", { name: "Food", exact: true }).click();
  await page.getByRole("link", { name: "Set up nutrition" }).click();
  await page.getByLabel("Birth year").fill("1990");
  await page.getByLabel("Height (cm)").fill("165");
  await page.getByLabel("Weight (kg)").fill("60");
  await page.getByLabel(/Moderate/).check();
  const expected = computePlan(
    {
      sex: "female",
      birthYear: 1990,
      heightCm: 165,
      weightKg: 60,
      activity: "moderate",
      goal: "maintain",
    },
    undefined,
    new Date(),
  ).macros;
  await expect(page.getByText(`${expected.kcal} kcal a day`)).toBeVisible();
  await page.screenshot({ path: `${shots}/food-setup.png`, fullPage: true });
  await page.getByRole("button", { name: "Save targets" }).click();
  await expect(page.locator(".ringText")).toContainText(
    `of ${expected.kcal} kcal`,
  );

  await page.getByRole("link", { name: "Add food to Lunch" }).click();
  await expect(bar).toBeHidden();
  await page
    .getByLabel("What did you eat?")
    .fill("200 g chicken breast, 150 g cooked rice, 10 g olive oil");
  await page.getByRole("button", { name: "Read meal" }).click();
  await expect(
    page.getByRole("heading", { name: "Confirm your meal" }),
  ).toBeVisible();
  await expect(page.locator(".foodDraft")).toHaveCount(3);
  await page.screenshot({ path: `${shots}/food-log.png`, fullPage: true });

  // The reader matches the best search hit, so the expectation uses the same dataset and search.
  const db = JSON.parse(
    await fs.readFile("public/food/usda-sr-legacy.v1.json", "utf8"),
  ) as FoodDb;
  let kcal = 0;
  let protein = 0;
  for (const [query, grams] of [
    ["chicken breast", 200],
    ["cooked rice", 150],
    ["olive oil", 10],
  ] as const) {
    const food = searchFoods(db, query, 1)[0];
    const values = nutrientsFor(food, grams);
    kcal += values.kcal ?? 0;
    protein += values.protein_g ?? 0;
  }
  await page.getByRole("button", { name: "Save as recipe" }).click();
  await page.getByLabel("Recipe name").fill("Chicken bowl");
  await page.getByLabel("Servings", { exact: true }).fill("2");
  await page.getByRole("button", { name: "Save recipe" }).click();
  await expect(page.getByText("Saved recipe “Chicken bowl”.")).toBeVisible();
  await page.getByRole("button", { name: "Log meal" }).click();

  await expect(page.locator(".foodEntries li")).toHaveCount(3);
  const eaten = await firstNumber(page.locator(".ringText strong"));
  expect(Math.abs(eaten - kcal) / kcal).toBeLessThan(0.05);
  const proteinRow = page.locator(".foodBar", { hasText: "Protein" });
  const loggedProtein = await firstNumber(proteinRow.locator(".barValue"));
  expect(Math.abs(loggedProtein - protein) / protein).toBeLessThan(0.05);
  await page.getByText("Micronutrients", { exact: true }).click();
  const potassium = page.locator(".foodMicro", { hasText: "Potassium" });
  await expect(potassium).toContainText("mg");
  await expect(potassium).not.toContainText("no data");
  await page.screenshot({ path: `${shots}/food-today.png`, fullPage: true });

  // Log one serving of the saved recipe for dinner.
  await page.getByRole("link", { name: "Add food to Dinner" }).click();
  await page.getByRole("button", { name: "Recipes" }).click();
  await page.getByRole("button", { name: "Log Chicken bowl" }).click();
  const dinner = page.getByRole("region", { name: "Dinner" });
  await expect(
    dinner.getByRole("button", { name: "Edit Chicken bowl" }),
  ).toContainText("1 serving");
  const afterRecipe = await firstNumber(page.locator(".ringText strong"));
  expect(Math.abs(afterRecipe - kcal * 1.5) / (kcal * 1.5)).toBeLessThan(0.05);

  // Change the amount, then delete the entry.
  await dinner.getByRole("button", { name: "Edit Chicken bowl" }).click();
  await page.getByLabel("Amount (g)").fill("100");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(
    dinner.getByRole("button", { name: "Edit Chicken bowl" }),
  ).toContainText("0.6 servings");
  await dinner.getByRole("button", { name: "Edit Chicken bowl" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("button", { name: "Confirm delete" }).click();
  await expect(dinner.getByRole("button", { name: /Edit/ })).toHaveCount(0);

  // Quick add.
  await page.getByRole("link", { name: "Add food to Snacks" }).click();
  await page.getByText("Quick add", { exact: true }).click();
  await page.getByLabel("Calories (kcal)").fill("250");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  const snacks = page.getByRole("region", { name: "Snacks" });
  await expect(snacks).toContainText("250 kcal");
  const total = await firstNumber(page.locator(".ringText strong"));
  expect(Math.abs(total - (kcal + 250)) / (kcal + 250)).toBeLessThan(0.05);

  await page.getByRole("button", { name: "Previous day" }).click();
  await expect(page.getByText("Yesterday")).toBeVisible();
  await expect(page.locator(".foodEntries")).toHaveCount(0);
});

test("food: six-item bottom bar and food screens fit 360px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await login(page, `food-bar-${Date.now()}`);
  const bar = page.getByRole("navigation", { name: "Main navigation" });
  await expect(bar.getByRole("link")).toHaveCount(6);
  for (const path of ["/food", "/food/setup", "/food/log?meal=lunch"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
  await page.goto("/");
  const widths = await bar.getByRole("link").evaluateAll((links) =>
    links.map((link) => ({
      clipped: link.scrollWidth > link.clientWidth,
      right: link.getBoundingClientRect().right,
    })),
  );
  expect(widths.every((link) => !link.clipped && link.right <= 360)).toBe(true);
});

test("food: scan a barcode by typing it and log 30 g", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await login(page, `food-scan-${Date.now()}`);
  const requested: string[] = [];
  await page.route("https://world.openfoodfacts.org/**", async (route) => {
    requested.push(route.request().url());
    await route.fulfill({
      json: {
        status: 1,
        product: {
          product_name: "Test Oat Bar",
          brands: "Acme",
          nutriments: { "energy-kcal_100g": 400, proteins_100g: 10 },
        },
      },
    });
  });
  await page.goto("/food/log?meal=snack");
  await page.getByRole("button", { name: "Scan", exact: true }).click();
  await page.getByRole("button", { name: "Scan barcode" }).click();
  // Headless Chromium has no camera, so the typed field is the way in.
  await page.getByLabel("Barcode number").fill("12345");
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page.getByRole("alert")).toContainText("8 to 14 digits");
  await page.getByLabel("Barcode number").fill("5000112637922");
  await page.getByRole("button", { name: "Look up" }).click();
  await expect(page.getByText("Test Oat Bar")).toBeVisible();
  await expect(page.getByText("Data:")).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("Grams for Test Oat Bar").fill("30");
  await page.getByRole("button", { name: "Log meal" }).click();
  await expect(page.getByRole("region", { name: "Snacks" })).toContainText(
    "120 kcal",
  );
  expect(requested).toHaveLength(1);
  expect(requested[0]).toContain("/5000112637922.json");
});

test("weight: one entry per day shows on Body, and Nutrition counts two logged days", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await login(page, `trends-${Date.now()}`);
  const bar = page.getByRole("navigation", { name: "Main navigation" });
  await bar.getByRole("link", { name: "Food", exact: true }).click();

  // Logging again on the same day replaces the first weight.
  await page.getByLabel("Weight (kg)").fill("70");
  await page.getByRole("button", { name: "Save weight" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Saved 70 kg" }),
  ).toBeVisible();
  await page.getByLabel("Weight (kg)").fill("69.5");
  await page.getByRole("button", { name: "Save weight" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "Saved 69.5 kg" }),
  ).toBeVisible();

  // 300 kcal today and 500 kcal yesterday.
  async function quickAdd(kcal: string) {
    await page.getByRole("link", { name: "Add food to Snacks" }).click();
    // The Recent list also shows "Quick add" as an entry name once one exists.
    await page.locator("summary", { hasText: "Quick add" }).click();
    await page.getByLabel("Calories (kcal)").fill(kcal);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await expect(page.getByRole("region", { name: "Snacks" })).toContainText(
      `${kcal} kcal`,
    );
  }
  await quickAdd("300");
  await page.getByRole("button", { name: "Previous day" }).click();
  await quickAdd("500");

  await openTab(page, "Report");
  await page.getByRole("link", { name: "Body", exact: true }).click();
  await expect(page).toHaveURL(/\/report\/body$/);
  const weights = page.getByRole("region", { name: "Logged weights" });
  await expect(weights.getByRole("listitem")).toHaveCount(1);
  await expect(weights).toContainText("69.5 kg");
  await expect(page.getByRole("region", { name: "Summary" })).toContainText(
    "69.5 kg",
  );
  await page.screenshot({ path: `${shots}/report-body.png`, fullPage: true });
  const clipped = await page
    .getByRole("navigation", { name: "Progress" })
    .evaluate(
      (nav) =>
        [...nav.children].some((tab) => tab.scrollWidth > tab.clientWidth) ||
        nav.scrollWidth > nav.clientWidth,
    );
  expect(clipped).toBe(false);

  await page.getByRole("link", { name: "Nutrition", exact: true }).click();
  await expect(page).toHaveURL(/\/report\/nutrition$/);
  const averages = page.getByRole("region", { name: "Averages" });
  await expect(averages).toContainText("2 of 7");
  await expect(averages).toContainText("400 kcal");
  await page.getByRole("button", { name: "28 days" }).click();
  await expect(averages).toContainText("2 of 28");
  await page.getByRole("button", { name: "7 days" }).click();
  await page.screenshot({
    path: `${shots}/report-nutrition.png`,
    fullPage: true,
  });
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
