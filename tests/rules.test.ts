import { readFileSync } from "node:fs";
import { beforeAll, afterAll, beforeEach, describe, expect, it } from "vitest";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
  doc,
  setDoc,
  getDoc,
  getDocs,
  collection,
  updateDoc,
  deleteDoc,
  writeBatch,
  query,
  where,
} from "firebase/firestore";
import { nutrientKeys, nutrientMax } from "../src/domain/nutrition";
let environment: RulesTestEnvironment;
const routine = {
  id: "r",
  name: "Leg day",
  unit: "kg",
  createdAt: 1000,
  updatedAt: 1000,
};
const exercise = {
  id: "e",
  catalogId: "10000",
  name: "Fire Hydrant",
  order: 0,
  targetSets: 3,
  targetReps: 10,
  restSeconds: 90,
};
const session = {
  id: "s",
  routineId: "r",
  name: "Leg day",
  unit: "kg",
  status: "active",
  startedAt: 1000,
  endedAt: null,
  pausedAt: null,
  pausedMs: 0,
  restEndsAt: null,
  deviceId: "device-a",
  writerVersion: 0,
};
const loggedSet = {
  id: "e_0",
  exerciseId: "e",
  index: 0,
  weightKg: 20,
  reps: 10,
  completed: true,
  deviceId: "device-a",
  writerVersion: 0,
};
beforeAll(async () => {
  environment = await initializeTestEnvironment({
    projectId: "demo-gym-tracker",
    firestore: {
      host: "127.0.0.1",
      port: 8080,
      rules: readFileSync("firestore.rules", "utf8"),
    },
  });
});
afterAll(async () => {
  await environment.cleanup();
});
beforeEach(async () => {
  await environment.clearFirestore();
});
const owner = () => environment.authenticatedContext("alice").firestore();
const omit = (data: Record<string, unknown>, ...keys: string[]) =>
  Object.fromEntries(
    Object.entries(data).filter(([key]) => !keys.includes(key)),
  );
const startWorkout = async (db: ReturnType<typeof owner>) => {
  const batch = writeBatch(db);
  batch.set(doc(db, "users/alice/sessions/s"), session);
  batch.set(doc(db, "users/alice/sessions/s/exercises/e"), exercise);
  await assertSucceeds(batch.commit());
};
describe("private workout rules", () => {
  it("allows owner routine CRUD and exercise targets", async () => {
    const db = owner();
    await assertSucceeds(setDoc(doc(db, "users/alice/routines/r"), routine));
    await assertSucceeds(
      setDoc(doc(db, "users/alice/routines/r/exercises/e"), exercise),
    );
    await assertSucceeds(getDocs(collection(db, "users/alice/routines")));
    await assertSucceeds(
      updateDoc(doc(db, "users/alice/routines/r"), {
        name: "Updated",
        updatedAt: 2000,
      }),
    );
    await assertSucceeds(
      deleteDoc(doc(db, "users/alice/routines/r/exercises/e")),
    );
    await assertSucceeds(deleteDoc(doc(db, "users/alice/routines/r")));
  });
  it("rejects unauthenticated and cross-user reads, writes and lists", async () => {
    await environment.withSecurityRulesDisabled(async (ctx) =>
      setDoc(doc(ctx.firestore(), "users/alice/routines/r"), routine),
    );
    for (const db of [
      environment.unauthenticatedContext().firestore(),
      environment.authenticatedContext("bob").firestore(),
    ]) {
      await assertFails(getDoc(doc(db, "users/alice/routines/r")));
      await assertFails(getDocs(collection(db, "users/alice/routines")));
      await assertFails(
        setDoc(doc(db, "users/alice/routines/r2"), { ...routine, id: "r2" }),
      );
      await assertFails(
        updateDoc(doc(db, "users/alice/routines/r"), { name: "Stolen" }),
      );
      await assertFails(deleteDoc(doc(db, "users/alice/routines/r")));
    }
  });
  it("rejects missing fields, extra fields, invalid types and oversized updates", async () => {
    const db = owner(),
      ref = doc(db, "users/alice/routines/r");
    await assertFails(setDoc(ref, { name: "Incomplete" }));
    await assertFails(setDoc(ref, { ...routine, ownerId: "bob" }));
    await assertFails(setDoc(ref, { ...routine, unit: 3 }));
    await setDoc(ref, routine);
    await assertFails(updateDoc(ref, { name: "x".repeat(161) }));
    await assertFails(updateDoc(ref, { createdAt: 2000 }));
    await assertFails(
      setDoc(doc(db, "users/alice/routines/r/exercises/e"), {
        ...exercise,
        targetSets: -1,
      }),
    );
    await assertFails(
      setDoc(doc(db, "users/alice/routines/r/exercises/e"), {
        ...exercise,
        targetReps: 1.5,
      }),
    );
    await assertFails(
      setDoc(doc(db, "users/alice/routines/r/exercises/e"), {
        ...exercise,
        extra: true,
      }),
    );
  });
  it("accepts a boolean supersetWithNext on routine and session exercises and rejects other types", async () => {
    const db = owner(),
      linked = { ...exercise, supersetWithNext: true };
    await setDoc(doc(db, "users/alice/routines/r"), routine);
    await assertSucceeds(
      setDoc(doc(db, "users/alice/routines/r/exercises/e"), linked),
    );
    await assertFails(
      setDoc(doc(db, "users/alice/routines/r/exercises/e"), {
        ...exercise,
        supersetWithNext: "yes",
      }),
    );
    const batch = writeBatch(db);
    batch.set(doc(db, "users/alice/sessions/s"), session);
    batch.set(doc(db, "users/alice/sessions/s/exercises/e"), linked);
    await assertSucceeds(batch.commit());
    const bad = writeBatch(db);
    bad.set(doc(db, "users/alice/sessions/t"), { ...session, id: "t" });
    bad.set(doc(db, "users/alice/sessions/t/exercises/e"), {
      ...exercise,
      supersetWithNext: 1,
    });
    await assertFails(bad.commit());
  });
  it("starts session with immutable snapshots and stable validated sets, then seals history", async () => {
    const db = owner(),
      batch = writeBatch(db);
    batch.set(doc(db, "users/alice/sessions/s"), session);
    batch.set(doc(db, "users/alice/sessions/s/exercises/e"), exercise);
    await assertSucceeds(batch.commit());
    const ref = doc(db, "users/alice/sessions/s/sets/e_0");
    await assertSucceeds(setDoc(ref, loggedSet));
    await assertSucceeds(setDoc(ref, { ...loggedSet, reps: 12 }));
    expect(
      (await getDocs(collection(db, "users/alice/sessions/s/sets"))).size,
    ).toBe(1);
    await assertFails(setDoc(ref, { ...loggedSet, weightKg: -1 }));
    await assertFails(setDoc(ref, { ...loggedSet, deviceId: "stale-device" }));
    await assertFails(
      updateDoc(doc(db, "users/alice/sessions/s/exercises/e"), {
        name: "Rewritten",
      }),
    );
    await assertFails(
      updateDoc(doc(db, "users/alice/sessions/s"), { name: "Rewritten" }),
    );
    await assertSucceeds(
      updateDoc(doc(db, "users/alice/sessions/s"), {
        status: "completed",
        endedAt: 10000,
        restEndsAt: null,
      }),
    );
    await assertFails(setDoc(ref, { ...loggedSet, reps: 15 }));
    await assertFails(
      updateDoc(doc(db, "users/alice/sessions/s"), {
        status: "active",
        endedAt: null,
      }),
    );
  });
  it("rejects orphaned and out-of-target sets and unrecognized collections", async () => {
    const db = owner();
    await assertFails(
      setDoc(doc(db, "users/alice/sessions/missing/sets/e_0"), loggedSet),
    );
    await assertFails(
      setDoc(doc(db, "users/alice/admin/access"), { role: "admin" }),
    );
    const batch = writeBatch(db);
    batch.set(doc(db, "users/alice/sessions/s"), session);
    batch.set(doc(db, "users/alice/sessions/s/exercises/e"), exercise);
    await batch.commit();
    await assertFails(
      setDoc(doc(db, "users/alice/sessions/s/sets/e_3"), {
        ...loggedSet,
        id: "e_3",
        index: 3,
      }),
    );
    await assertFails(
      setDoc(doc(db, "users/alice/sessions/s/sets/x_0"), {
        ...loggedSet,
        id: "x_0",
        exerciseId: "x",
      }),
    );
  });
  it("rejects a stale device session update after online takeover", async () => {
    const db = owner(),
      ref = doc(db, "users/alice/sessions/s");
    await setDoc(ref, session);
    await assertSucceeds(
      updateDoc(ref, { deviceId: "device-b", writerVersion: 1 }),
    );
    await assertFails(
      updateDoc(ref, {
        deviceId: "device-a",
        writerVersion: 0,
        pausedAt: 2000,
      }),
    );
    await assertSucceeds(
      updateDoc(ref, {
        deviceId: "device-b",
        writerVersion: 1,
        pausedAt: 2000,
      }),
    );
  });
  it("does not interpret a stale no-op control as a deliberate takeover", async () => {
    const db = owner(),
      ref = doc(db, "users/alice/sessions/s");
    await setDoc(ref, session);
    await updateDoc(ref, { deviceId: "device-b", writerVersion: 1 });
    await assertFails(
      updateDoc(ref, {
        deviceId: "device-a",
        writerVersion: 0,
        restEndsAt: null,
      }),
    );
  });
  it("allows owner deletes of a session", async () => {
    const db = owner();
    await startWorkout(db);
    await assertSucceeds(deleteDoc(doc(db, "users/alice/sessions/s")));
  });
  it("allows owner deletes of a session exercise", async () => {
    const db = owner();
    await startWorkout(db);
    await assertSucceeds(
      deleteDoc(doc(db, "users/alice/sessions/s/exercises/e")),
    );
  });
  it("allows owner deletes of a logged set", async () => {
    const db = owner();
    await startWorkout(db);
    await assertSucceeds(
      setDoc(doc(db, "users/alice/sessions/s/sets/e_0"), loggedSet),
    );
    await assertSucceeds(deleteDoc(doc(db, "users/alice/sessions/s/sets/e_0")));
  });
  it("rejects another user's deletes of sessions, exercises and sets", async () => {
    const db = owner(),
      other = environment.authenticatedContext("bob").firestore();
    await startWorkout(db);
    await assertSucceeds(
      setDoc(doc(db, "users/alice/sessions/s/sets/e_0"), loggedSet),
    );
    await assertFails(deleteDoc(doc(other, "users/alice/sessions/s")));
    await assertFails(
      deleteDoc(doc(other, "users/alice/sessions/s/exercises/e")),
    );
    await assertFails(deleteDoc(doc(other, "users/alice/sessions/s/sets/e_0")));
  });
  it("rejects signed-out deletes of a session and a set", async () => {
    const db = owner(),
      anon = environment.unauthenticatedContext().firestore();
    await startWorkout(db);
    await assertSucceeds(
      setDoc(doc(db, "users/alice/sessions/s/sets/e_0"), loggedSet),
    );
    await assertFails(deleteDoc(doc(anon, "users/alice/sessions/s")));
    await assertFails(deleteDoc(doc(anon, "users/alice/sessions/s/sets/e_0")));
  });
  it("rejects set writes and set updates after the session is completed", async () => {
    const db = owner(),
      ref = doc(db, "users/alice/sessions/s/sets/e_0");
    await startWorkout(db);
    await assertSucceeds(setDoc(ref, loggedSet));
    await assertSucceeds(
      updateDoc(doc(db, "users/alice/sessions/s"), {
        status: "completed",
        endedAt: 10000,
        pausedAt: null,
        restEndsAt: null,
      }),
    );
    await assertFails(setDoc(ref, { ...loggedSet, reps: 12 }));
    await assertFails(
      setDoc(doc(db, "users/alice/sessions/s/sets/e_1"), {
        ...loggedSet,
        id: "e_1",
        index: 1,
      }),
    );
  });
  it("rejects session updates after the session is completed", async () => {
    const db = owner(),
      ref = doc(db, "users/alice/sessions/s");
    await startWorkout(db);
    await assertSucceeds(
      updateDoc(ref, {
        status: "completed",
        endedAt: 10000,
        pausedAt: null,
        restEndsAt: null,
      }),
    );
    await assertFails(updateDoc(ref, { endedAt: 20000 }));
  });
  it("accepts a takeover that changes only deviceId and writerVersion", async () => {
    const db = owner(),
      ref = doc(db, "users/alice/sessions/s");
    await setDoc(ref, session);
    await assertSucceeds(
      updateDoc(ref, { deviceId: "device-b", writerVersion: 1 }),
    );
  });
  it("rejects a takeover that also changes restEndsAt", async () => {
    const db = owner(),
      ref = doc(db, "users/alice/sessions/s");
    await setDoc(ref, session);
    await assertFails(
      updateDoc(ref, {
        deviceId: "device-b",
        writerVersion: 1,
        restEndsAt: 5000,
      }),
    );
  });
  it("rejects a set write whose writerVersion differs from the session's", async () => {
    const db = owner(),
      ref = doc(db, "users/alice/sessions/s/sets/e_0");
    await startWorkout(db);
    await assertFails(setDoc(ref, { ...loggedSet, writerVersion: 1 }));
    await assertSucceeds(setDoc(ref, loggedSet));
  });
  // The emulator may not enforce production's per-request document-access-call limit
  // exactly, so these tests guard regressions in rule shape, not production limits.
  it("accepts a session start batch with 50 exercises", async () => {
    const db = owner(),
      batch = writeBatch(db);
    batch.set(doc(db, "users/alice/sessions/s"), session);
    for (let order = 0; order < 50; order++)
      batch.set(doc(db, `users/alice/sessions/s/exercises/e${order}`), {
        ...exercise,
        id: `e${order}`,
        order,
      });
    await assertSucceeds(batch.commit());
  });
  it("accepts a routine save batch with 50 exercises", async () => {
    const db = owner(),
      batch = writeBatch(db);
    batch.set(doc(db, "users/alice/routines/r"), routine);
    for (let order = 0; order < 50; order++)
      batch.set(doc(db, `users/alice/routines/r/exercises/e${order}`), {
        ...exercise,
        id: `e${order}`,
        order,
      });
    await assertSucceeds(batch.commit());
  });
  describe("backup restore", () => {
    const restoring = {
      ...session,
      status: "restoring",
      endedAt: 5000,
    };
    const restore = async (db: ReturnType<typeof owner>) => {
      const batch = writeBatch(db);
      batch.set(doc(db, "users/alice/sessions/s"), restoring);
      batch.set(doc(db, "users/alice/sessions/s/exercises/e"), exercise);
      await assertSucceeds(batch.commit());
    };
    it("lets the owner create, fill and flip a restoring session", async () => {
      const db = owner(),
        ref = doc(db, "users/alice/sessions/s");
      await restore(db);
      const sets = writeBatch(db);
      sets.set(doc(db, "users/alice/sessions/s/sets/e_0"), loggedSet);
      sets.set(doc(db, "users/alice/sessions/s/sets/e_1"), {
        ...loggedSet,
        id: "e_1",
        index: 1,
      });
      await assertSucceeds(sets.commit());
      await assertSucceeds(updateDoc(ref, { status: "completed" }));
      await assertFails(
        setDoc(doc(db, "users/alice/sessions/s/sets/e_2"), {
          ...loggedSet,
          id: "e_2",
          index: 2,
        }),
      );
    });
    it("lets the owner discard a restoring session", async () => {
      const db = owner();
      await restore(db);
      await assertSucceeds(
        updateDoc(doc(db, "users/alice/sessions/s"), { status: "discarded" }),
      );
    });
    it("rejects a flip that changes another field", async () => {
      const db = owner();
      await restore(db);
      await assertFails(
        updateDoc(doc(db, "users/alice/sessions/s"), {
          status: "completed",
          endedAt: 6000,
        }),
      );
      await assertFails(
        updateDoc(doc(db, "users/alice/sessions/s"), { endedAt: 6000 }),
      );
    });
    it("rejects a restoring session that is not terminal-shaped", async () => {
      const db = owner(),
        ref = doc(db, "users/alice/sessions/s");
      await assertFails(setDoc(ref, { ...restoring, endedAt: null }));
      await assertFails(setDoc(ref, { ...restoring, pausedAt: 2000 }));
      await assertFails(setDoc(ref, { ...restoring, restEndsAt: 2000 }));
      await assertFails(setDoc(ref, { ...restoring, writerVersion: 1 }));
      await assertFails(setDoc(ref, { ...restoring, endedAt: 500 }));
    });
    it("rejects creating sets in a completed session", async () => {
      const db = owner();
      await restore(db);
      await assertSucceeds(
        updateDoc(doc(db, "users/alice/sessions/s"), { status: "completed" }),
      );
      await assertFails(
        setDoc(doc(db, "users/alice/sessions/s/sets/e_0"), loggedSet),
      );
    });
    it("rejects another user creating or flipping a restoring session", async () => {
      const bob = environment.authenticatedContext("bob").firestore();
      await assertFails(setDoc(doc(bob, "users/alice/sessions/s"), restoring));
      await restore(owner());
      await assertFails(
        updateDoc(doc(bob, "users/alice/sessions/s"), { status: "completed" }),
      );
      await assertFails(
        setDoc(doc(bob, "users/alice/sessions/s/sets/e_0"), loggedSet),
      );
    });
    it("rejects moving an active session to restoring and a restoring session back to active", async () => {
      const db = owner(),
        ref = doc(db, "users/alice/sessions/s");
      await startWorkout(db);
      await assertFails(updateDoc(ref, { status: "restoring", endedAt: 5000 }));
      await assertFails(updateDoc(ref, { status: "restoring" }));
      await environment.clearFirestore();
      await restore(db);
      await assertFails(updateDoc(ref, { status: "active", endedAt: null }));
      await assertFails(
        updateDoc(ref, { deviceId: "device-b", writerVersion: 1 }),
      );
    });
    it("rejects overwriting an existing completed session", async () => {
      const db = owner(),
        ref = doc(db, "users/alice/sessions/s");
      await restore(db);
      await assertSucceeds(updateDoc(ref, { status: "completed" }));
      await assertFails(setDoc(ref, restoring));
      await assertFails(setDoc(ref, { ...restoring, status: "completed" }));
    });
    it("rejects a flip combined with a set write in one batch", async () => {
      const db = owner(),
        batch = writeBatch(db);
      await restore(db);
      batch.update(doc(db, "users/alice/sessions/s"), { status: "completed" });
      batch.set(doc(db, "users/alice/sessions/s/sets/e_0"), loggedSet);
      await assertFails(batch.commit());
    });
    it("rejects a restoring to restoring no-op update", async () => {
      const db = owner();
      await restore(db);
      await assertFails(
        updateDoc(doc(db, "users/alice/sessions/s"), { status: "restoring" }),
      );
    });
    it("rejects a set write with a different deviceId", async () => {
      const db = owner();
      await restore(db);
      await assertFails(
        setDoc(doc(db, "users/alice/sessions/s/sets/e_0"), {
          ...loggedSet,
          deviceId: "device-b",
        }),
      );
    });
    it("restores 25 exercises with each exercise's sets in its own batch", async () => {
      const db = owner(),
        start = writeBatch(db);
      start.set(doc(db, "users/alice/sessions/s"), restoring);
      for (let order = 0; order < 25; order++)
        start.set(doc(db, `users/alice/sessions/s/exercises/e${order}`), {
          ...exercise,
          id: `e${order}`,
          order,
        });
      await assertSucceeds(start.commit());
      for (let order = 0; order < 25; order++) {
        const sets = writeBatch(db);
        for (let index = 0; index < 3; index++)
          sets.set(doc(db, `users/alice/sessions/s/sets/e${order}_${index}`), {
            ...loggedSet,
            id: `e${order}_${index}`,
            exerciseId: `e${order}`,
            index,
          });
        await assertSucceeds(sets.commit());
      }
      await assertSucceeds(
        updateDoc(doc(db, "users/alice/sessions/s"), { status: "completed" }),
      );
    });
    it("allows the owner to delete restoring documents", async () => {
      const db = owner();
      await restore(db);
      await assertSucceeds(deleteDoc(doc(db, "users/alice/sessions/s")));
      await assertSucceeds(
        deleteDoc(doc(db, "users/alice/sessions/s/exercises/e")),
      );
    });
  });
});

describe("training profile", () => {
  const profile = { equipment: ["barbell"], goal: "strength", updatedAt: 1000 };
  const ref = (db: ReturnType<typeof owner>) =>
    doc(db, "users/alice/settings/profile");
  it("lets the owner write, read, update and delete it", async () => {
    const db = owner();
    await assertSucceeds(setDoc(ref(db), profile));
    await assertSucceeds(getDoc(ref(db)));
    await assertSucceeds(setDoc(ref(db), { ...profile, goal: "general" }));
    await assertSucceeds(deleteDoc(ref(db)));
  });
  it.each([
    ["an unknown goal", { ...profile, goal: "bulk" }],
    [
      "more than 60 equipment items",
      { ...profile, equipment: Array(61).fill("x") },
    ],
    ["equipment that is not a list", { ...profile, equipment: "barbell" }],
    ["an extra key", { ...profile, nickname: "x" }],
    ["a missing key", { equipment: [], goal: "strength" }],
    ["a negative updatedAt", { ...profile, updatedAt: -1 }],
  ])("rejects %s", async (_name, data) => {
    await assertFails(setDoc(ref(owner()), data));
  });
  it("accepts exactly 60 equipment items", async () => {
    await assertSucceeds(
      setDoc(ref(owner()), { ...profile, equipment: Array(60).fill("x") }),
    );
  });
  it("rejects other users and signed-out clients", async () => {
    const other = environment.authenticatedContext("bob").firestore();
    await assertSucceeds(setDoc(ref(owner()), profile));
    await assertFails(setDoc(ref(other), profile));
    await assertFails(getDoc(ref(other)));
    await assertFails(deleteDoc(ref(other)));
    await assertFails(
      getDoc(ref(environment.unauthenticatedContext().firestore())),
    );
  });
  it("rejects other documents in settings", async () => {
    await assertFails(
      setDoc(doc(owner(), "users/alice/settings/other"), profile),
    );
  });
});

describe("nutrition profile", () => {
  const settings = {
    sex: "female",
    birthYear: 1996,
    heightCm: 165,
    weightKg: 60,
    activity: "light",
    goal: "maintain",
    rate: null,
    targets: null,
    updatedAt: 1000,
  };
  const ref = (db: ReturnType<typeof owner>) =>
    doc(db, "users/alice/settings/nutrition");
  it("lets the owner write, read, update and delete it", async () => {
    const db = owner();
    await assertSucceeds(setDoc(ref(db), settings));
    await assertSucceeds(getDoc(ref(db)));
    await assertSucceeds(
      setDoc(ref(db), {
        ...settings,
        goal: "lose",
        rate: 0.5,
        targets: { kcal: 2000, protein_g: 150, carbs_g: 200, fat_g: 60 },
      }),
    );
    await assertSucceeds(deleteDoc(ref(db)));
  });
  it("accepts a document without rate and targets", async () => {
    await assertSucceeds(
      setDoc(ref(owner()), omit(settings, "rate", "targets")),
    );
  });
  it.each([
    ["an unknown sex", { sex: "x" }],
    ["an unknown activity", { activity: "couch" }],
    ["an unknown goal", { goal: "bulk" }],
    ["a fractional birth year", { birthYear: 1990.5 }],
    ["a birth year before 1900", { birthYear: 1899 }],
    ["a height under 50 cm", { heightCm: 49 }],
    ["a weight over 500 kg", { weightKg: 501 }],
    ["a rate above 1", { rate: 1.5 }],
    ["a string weight", { weightKg: "60" }],
    ["an extra key", { nickname: "x" }],
    ["partial targets", { targets: { kcal: 2000 } }],
    [
      "targets with an extra key",
      { targets: { kcal: 1, protein_g: 1, carbs_g: 1, fat_g: 1, fiber_g: 1 } },
    ],
    [
      "targets over 10000 kcal",
      { targets: { kcal: 10001, protein_g: 1, carbs_g: 1, fat_g: 1 } },
    ],
    ["a negative updatedAt", { updatedAt: -1 }],
  ])("rejects %s", async (_name, change) => {
    await assertFails(setDoc(ref(owner()), { ...settings, ...change }));
  });
  it("rejects a missing required key", async () => {
    await assertFails(setDoc(ref(owner()), omit(settings, "sex")));
  });
  it("rejects other users and signed-out clients", async () => {
    const other = environment.authenticatedContext("bob").firestore();
    await assertSucceeds(setDoc(ref(owner()), settings));
    await assertFails(setDoc(ref(other), settings));
    await assertFails(getDoc(ref(other)));
    await assertFails(deleteDoc(ref(other)));
    await assertFails(
      getDoc(ref(environment.unauthenticatedContext().firestore())),
    );
  });
  it("allows exactly the profile and nutrition documents in settings", async () => {
    const db = owner();
    await assertSucceeds(
      setDoc(doc(db, "users/alice/settings/profile"), {
        equipment: [],
        goal: "general",
        updatedAt: 1,
      }),
    );
    await assertSucceeds(setDoc(ref(db), settings));
    await assertFails(setDoc(doc(db, "users/alice/settings/other"), settings));
    await assertFails(
      setDoc(doc(db, "users/alice/settings/nutrition2"), settings),
    );
  });
});

describe("food entries", () => {
  const allNutrients = Object.fromEntries(
    nutrientKeys.map((key) => [key, nutrientMax(key)]),
  );
  const entry = {
    id: "f1",
    date: "2026-03-05",
    meal: "lunch",
    name: "Oats",
    source: "usda",
    ref: "173904",
    grams: 40,
    nutrients: { kcal: 150, protein_g: 5, iron_mg: null },
    createdAt: 1000,
  };
  const ref = (db: ReturnType<typeof owner>, id = "f1") =>
    doc(db, "users/alice/foodEntries", id);
  it("lets the owner create, read, update and delete an entry", async () => {
    const db = owner();
    await assertSucceeds(setDoc(ref(db), entry));
    await assertSucceeds(getDoc(ref(db)));
    await assertSucceeds(
      setDoc(ref(db), { ...entry, grams: 80, servings: 2, meal: "dinner" }),
    );
    await assertSucceeds(deleteDoc(ref(db)));
  });
  it("accepts every nutrient key at its maximum on create and on update", async () => {
    const full = {
      ...entry,
      ref: "",
      source: "quick",
      servings: 1000,
      nutrients: allNutrients,
    };
    await assertSucceeds(setDoc(ref(owner()), full));
    await assertSucceeds(setDoc(ref(owner()), { ...full, grams: 5000 }));
  });
  it("queries one day by equality on date", async () => {
    const db = owner();
    await assertSucceeds(setDoc(ref(db, "a"), { ...entry, id: "a" }));
    await assertSucceeds(
      setDoc(ref(db, "b"), { ...entry, id: "b", date: "2026-03-06" }),
    );
    const day = await assertSucceeds(
      getDocs(
        query(
          collection(db, "users/alice/foodEntries"),
          where("date", "==", "2026-03-05"),
        ),
      ),
    );
    expect(day.docs.map((row) => row.id)).toEqual(["a"]);
  });
  it("queries a date range on the single date field, for the owner only", async () => {
    const db = owner();
    for (const [id, date] of [
      ["a", "2026-03-04"],
      ["b", "2026-03-05"],
      ["c", "2026-03-06"],
      ["d", "2026-03-07"],
    ])
      await assertSucceeds(setDoc(ref(db, id), { ...entry, id, date }));
    const range = (client: ReturnType<typeof owner>) =>
      getDocs(
        query(
          collection(client, "users/alice/foodEntries"),
          where("date", ">=", "2026-03-05"),
          where("date", "<=", "2026-03-06"),
        ),
      );
    const rows = await assertSucceeds(range(db));
    expect(rows.docs.map((row) => row.id).sort()).toEqual(["b", "c"]);
    await assertFails(
      range(environment.authenticatedContext("bob").firestore()),
    );
    await assertFails(range(environment.unauthenticatedContext().firestore()));
  });
  it.each([
    ["an unknown nutrient key", { nutrients: { kcal: 1, bogus: 1 } }],
    ["a missing kcal", { nutrients: { protein_g: 1 } }],
    ["null kcal", { nutrients: { kcal: null } }],
    ["more than 10000 kcal", { nutrients: { kcal: 10001 } }],
    ["a negative nutrient", { nutrients: { kcal: 1, zinc_mg: -1 } }],
    ["a string nutrient", { nutrients: { kcal: 1, zinc_mg: "1" } }],
    ["a boolean nutrient", { nutrients: { kcal: 1, zinc_mg: true } }],
    ["a map nutrient", { nutrients: { kcal: 1, zinc_mg: { a: 1 } } }],
    ["a list nutrient", { nutrients: { kcal: 1, zinc_mg: [1] } }],
    // NaN and Infinity cannot be sent through the SDK; a huge finite number covers the bound.
    ["a huge nutrient", { nutrients: { kcal: 1, zinc_mg: 1e300 } }],
    ["a huge kcal", { nutrients: { kcal: 1e300 } }],
    ["protein over 2000 g", { nutrients: { kcal: 1, protein_g: 2001 } }],
    ["sodium over 100000 mg", { nutrients: { kcal: 1, sodium_mg: 100001 } }],
    [
      "vitamin K over 1000000 ug",
      { nutrients: { kcal: 1, vit_k_ug: 1000001 } },
    ],
    ["nutrients that is not a map", { nutrients: [1] }],
    ["grams over 5000", { grams: 5001 }],
    ["negative grams", { grams: -1 }],
    ["zero servings", { servings: 0 }],
    ["servings over 1000", { servings: 1001 }],
    ["an unknown meal", { meal: "brunch" }],
    ["an unknown source", { source: "web" }],
    ["a ref over 64 characters", { ref: "x".repeat(65) }],
    ["a name over 160 characters", { name: "x".repeat(161) }],
    ["an empty name", { name: "" }],
    ["a malformed date", { date: "5/3/2026" }],
    ["a month of 13", { date: "2026-13-01" }],
    ["a date with a time", { date: "2026-03-05T10:00" }],
    ["a different id than the path", { id: "other" }],
    ["an extra key", { note: "x" }],
    ["a fractional createdAt", { createdAt: 1.5 }],
  ])("rejects %s", async (_name, change) => {
    await assertFails(setDoc(ref(owner()), { ...entry, ...change }));
  });
  it("rejects a missing required key", async () => {
    await assertFails(setDoc(ref(owner()), omit(entry, "meal")));
  });
  it("rejects an update that changes createdAt or breaks the schema", async () => {
    const db = owner();
    await assertSucceeds(setDoc(ref(db), entry));
    await assertFails(setDoc(ref(db), { ...entry, createdAt: 2000 }));
    await assertFails(
      setDoc(ref(db), { ...entry, nutrients: { kcal: 20000 } }),
    );
    await assertFails(updateDoc(ref(db), { grams: 9999 }));
  });
  it("rejects other users and signed-out clients", async () => {
    const other = environment.authenticatedContext("bob").firestore();
    const anon = environment.unauthenticatedContext().firestore();
    await assertSucceeds(setDoc(ref(owner()), entry));
    for (const db of [other, anon]) {
      await assertFails(setDoc(ref(db), entry));
      await assertFails(setDoc(ref(db, "g"), { ...entry, id: "g" }));
      await assertFails(getDoc(ref(db)));
      await assertFails(updateDoc(ref(db), { grams: 1 }));
      await assertFails(deleteDoc(ref(db)));
      await assertFails(getDocs(collection(db, "users/alice/foodEntries")));
    }
  });
});

describe("recipes", () => {
  const recipe = {
    id: "r1",
    name: "Beef stew",
    ingredients: [{ fdcId: "1", name: "Beef", grams: 300 }],
    servings: 4,
    per100g: { kcal: 120, protein_g: 9 },
    updatedAt: 1000,
  };
  const ref = (db: ReturnType<typeof owner>) =>
    doc(db, "users/alice/recipes/r1");
  const items = (count: number) =>
    Array.from({ length: count }, (_, id) => ({
      fdcId: String(id),
      name: "x",
      grams: 1,
    }));
  it("lets the owner create, read, update and delete a recipe", async () => {
    const db = owner();
    await assertSucceeds(setDoc(ref(db), recipe));
    await assertSucceeds(getDoc(ref(db)));
    await assertSucceeds(
      setDoc(ref(db), { ...recipe, cookedWeightG: 400, servings: 50 }),
    );
    await assertSucceeds(deleteDoc(ref(db)));
  });
  it("accepts every nutrient key at its maximum on create and on update", async () => {
    const per100g = Object.fromEntries(
      nutrientKeys.map((key) => [key, nutrientMax(key)]),
    );
    await assertSucceeds(setDoc(ref(owner()), { ...recipe, per100g }));
    await assertSucceeds(
      setDoc(ref(owner()), { ...recipe, per100g, cookedWeightG: 200000 }),
    );
  });
  it("accepts 40 ingredients and rejects 41 or none", async () => {
    await assertSucceeds(
      setDoc(ref(owner()), { ...recipe, ingredients: items(40) }),
    );
    await assertFails(
      setDoc(ref(owner()), { ...recipe, ingredients: items(41) }),
    );
    await assertFails(setDoc(ref(owner()), { ...recipe, ingredients: [] }));
  });
  it.each([
    ["ingredients that is not a list", { ingredients: "beef" }],
    ["servings of 0", { servings: 0 }],
    ["51 servings", { servings: 51 }],
    ["fractional servings", { servings: 1.5 }],
    ["a zero cooked weight", { cookedWeightG: 0 }],
    ["a cooked weight over 200000 g", { cookedWeightG: 200001 }],
    ["a name over 160 characters", { name: "x".repeat(161) }],
    ["an unknown per100g key", { per100g: { kcal: 1, bogus: 1 } }],
    ["per100g without kcal", { per100g: { protein_g: 1 } }],
    ["per100g over 10000 kcal", { per100g: { kcal: 10001 } }],
    ["a different id than the path", { id: "other" }],
    ["an extra key", { notes: "x" }],
  ])("rejects %s", async (_name, change) => {
    await assertFails(setDoc(ref(owner()), { ...recipe, ...change }));
  });
  it("rejects a missing required key", async () => {
    await assertFails(setDoc(ref(owner()), omit(recipe, "servings")));
  });
  it("rejects other users and signed-out clients", async () => {
    const other = environment.authenticatedContext("bob").firestore();
    const anon = environment.unauthenticatedContext().firestore();
    await assertSucceeds(setDoc(ref(owner()), recipe));
    for (const db of [other, anon]) {
      await assertFails(setDoc(ref(db), recipe));
      await assertFails(getDoc(ref(db)));
      await assertFails(deleteDoc(ref(db)));
      await assertFails(getDocs(collection(db, "users/alice/recipes")));
    }
  });
});

describe("body weights", () => {
  const weight = {
    date: "2026-03-05",
    kg: 70.5,
    createdAt: 1000,
    updatedAt: 1000,
  };
  const ref = (db: ReturnType<typeof owner>, id = "2026-03-05") =>
    doc(db, "users/alice/weights", id);
  it("lets the owner create, read, overwrite and delete a day", async () => {
    const db = owner();
    await assertSucceeds(setDoc(ref(db), weight));
    await assertSucceeds(getDoc(ref(db)));
    await assertSucceeds(
      setDoc(ref(db), { ...weight, kg: 69.5, updatedAt: 2000 }),
    );
    await assertSucceeds(deleteDoc(ref(db)));
  });
  it("accepts the bounds 20 and 400 kg", async () => {
    await assertSucceeds(setDoc(ref(owner()), { ...weight, kg: 20 }));
    await assertSucceeds(setDoc(ref(owner()), { ...weight, kg: 400 }));
  });
  it("lists the owner's weights and a date range", async () => {
    const db = owner();
    await assertSucceeds(setDoc(ref(db), weight));
    await assertSucceeds(
      setDoc(ref(db, "2026-03-06"), { ...weight, date: "2026-03-06" }),
    );
    const all = await assertSucceeds(
      getDocs(collection(db, "users/alice/weights")),
    );
    expect(all.docs).toHaveLength(2);
  });
  it.each([
    ["19.9 kg", { kg: 19.9 }],
    ["400.1 kg", { kg: 400.1 }],
    ["a negative weight", { kg: -70 }],
    ["a string weight", { kg: "70" }],
    ["a null weight", { kg: null }],
    ["a malformed date", { date: "5/3/2026" }],
    ["a month of 13", { date: "2026-13-01" }],
    ["a date with a time", { date: "2026-03-05T10:00" }],
    ["a different date than the id", { date: "2026-03-06" }],
    ["an extra key", { note: "x" }],
    ["a fractional createdAt", { createdAt: 1.5 }],
    ["an update time before creation", { updatedAt: 999 }],
  ])("rejects %s", async (_name, change) => {
    await assertFails(setDoc(ref(owner()), { ...weight, ...change }));
  });
  it("rejects a document id that is not the date", async () => {
    await assertFails(setDoc(ref(owner(), "other"), weight));
    await assertFails(
      setDoc(ref(owner(), "other"), { ...weight, date: "other" }),
    );
  });
  it("rejects a missing required key", async () => {
    await assertFails(setDoc(ref(owner()), omit(weight, "updatedAt")));
    await assertFails(setDoc(ref(owner()), omit(weight, "kg")));
  });
  it("lets a device that never saw the day replace it with a new createdAt", async () => {
    const db = owner();
    await assertSucceeds(setDoc(ref(db), weight));
    await assertSucceeds(
      setDoc(ref(db), { ...weight, kg: 71, createdAt: 2000, updatedAt: 2000 }),
    );
    await assertFails(
      setDoc(ref(db), { ...weight, createdAt: 3000, updatedAt: 2000 }),
    );
  });
  it("rejects an update that breaks the schema", async () => {
    const db = owner();
    await assertSucceeds(setDoc(ref(db), weight));
    await assertFails(setDoc(ref(db), { ...weight, kg: 500 }));
    await assertFails(updateDoc(ref(db), { kg: 1 }));
    await assertFails(updateDoc(ref(db), { extra: 1 }));
  });
  it("rejects other users and signed-out clients", async () => {
    const other = environment.authenticatedContext("bob").firestore();
    const anon = environment.unauthenticatedContext().firestore();
    await assertSucceeds(setDoc(ref(owner()), weight));
    for (const db of [other, anon]) {
      await assertFails(setDoc(ref(db), weight));
      await assertFails(
        setDoc(ref(db, "2026-03-06"), { ...weight, date: "2026-03-06" }),
      );
      await assertFails(getDoc(ref(db)));
      await assertFails(updateDoc(ref(db), { kg: 71 }));
      await assertFails(deleteDoc(ref(db)));
      await assertFails(getDocs(collection(db, "users/alice/weights")));
    }
  });
});
