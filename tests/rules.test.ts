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
} from "firebase/firestore";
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
