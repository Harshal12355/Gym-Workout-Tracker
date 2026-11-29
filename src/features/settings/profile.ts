import { doc, onSnapshot, setDoc, type DocumentData } from "firebase/firestore";
import { useEffect, useState } from "react";
import catalog from "../../../catalog/exercises.json";
import { getDatabase } from "../../lib/firebase";
import { trackWrite } from "../../lib/recovery";

export type Goal = "strength" | "hypertrophy" | "endurance" | "general";

export interface TrainingProfile {
  equipment: string[];
  goal: Goal;
}

export interface ProfileState {
  /** Undefined until the first snapshot arrives. */
  profile: TrainingProfile | undefined;
  error: string;
}

export const goalTargets: Record<Goal, { reps: number; restSeconds: number }> =
  {
    strength: { reps: 5, restSeconds: 180 },
    hypertrophy: { reps: 10, restSeconds: 90 },
    endurance: { reps: 15, restSeconds: 60 },
    general: { reps: 10, restSeconds: 90 },
  };

const maxEquipment = 60;

// Support equipment (benches, pull-up bars) is not matched against exercises, so it is not offered.
export const allEquipment: string[] = [
  ...new Set(catalog.exercises.flatMap((exercise) => exercise.mainEquipment)),
].sort((a, b) => a.localeCompare(b));

const defaultProfile: TrainingProfile = { equipment: [], goal: "general" };

export function isGoal(value: unknown): value is Goal {
  return typeof value === "string" && Object.keys(goalTargets).includes(value);
}

// Exercises with no main equipment (bodyweight-style) are always shown.
// An empty owned list means every exercise is available.
export function hasEquipmentFor(
  mainEquipment: string[],
  owned: string[],
): boolean {
  if (!owned.length || !mainEquipment.length) return true;
  return mainEquipment.every((item) => owned.includes(item));
}

function profileRef(uid: string) {
  return doc(getDatabase(), "users", uid, "settings", "profile");
}

export function parseProfile(data: DocumentData | undefined): TrainingProfile {
  if (!data) return defaultProfile;
  const equipment = Array.isArray(data.equipment)
    ? data.equipment.filter(
        (item: unknown): item is string => typeof item === "string",
      )
    : [];
  return { equipment, goal: isGoal(data.goal) ? data.goal : "general" };
}

export function useProfile(uid: string): ProfileState {
  const [state, setState] = useState<
    { uid: string; profile?: TrainingProfile; error: string } | undefined
  >();
  useEffect(
    () =>
      onSnapshot(
        profileRef(uid),
        (snapshot) =>
          setState({
            uid,
            profile: parseProfile(snapshot.data()),
            error: "",
          }),
        (cause) => setState({ uid, error: cause.message }),
      ),
    [uid],
  );
  if (state?.uid !== uid) return { profile: undefined, error: "" };
  return { profile: state.profile, error: state.error };
}

export async function saveProfile(
  uid: string,
  profile: TrainingProfile,
): Promise<void> {
  if (profile.equipment.length > maxEquipment)
    throw new Error(`Choose up to ${maxEquipment} equipment items.`);
  const value = {
    equipment: profile.equipment,
    goal: profile.goal,
    updatedAt: Date.now(),
  };
  await trackWrite(
    uid,
    [{ path: `users/${uid}/settings/profile`, expected: value }],
    () => setDoc(profileRef(uid), value),
  );
}
