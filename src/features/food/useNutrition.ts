import { doc, onSnapshot, type DocumentData } from "firebase/firestore";
import { useEffect, useState } from "react";
import {
  computePlan,
  nutrientTargets,
  ageIn,
  validateNutritionSettings,
  type NutritionPlan,
  type NutritionSettings,
  type NutrientTarget,
} from "../../domain/nutritionTargets";
import type { NutrientKey } from "../../domain/nutrition";
import { getDatabase } from "../../lib/firebase";
import { useProfile } from "../settings/profile";

export interface NutritionState {
  loading: boolean;
  error: string;
  /** Null when the person has not set up nutrition yet. */
  settings: NutritionSettings | null;
  plan: NutritionPlan | null;
  targets: Partial<Record<NutrientKey, NutrientTarget>>;
}

function readSettings(
  data: DocumentData | undefined,
): NutritionSettings | null {
  if (!data) return null;
  const settings = data as NutritionSettings;
  try {
    validateNutritionSettings(settings, new Date());
    return settings;
  } catch {
    // A stored value that no longer passes (for example a birth year that now makes the user under 18) asks for setup again.
    return null;
  }
}

export function useNutrition(uid: string): NutritionState {
  const [stored, setStored] = useState<{
    uid: string;
    settings: NutritionSettings | null;
    error: string;
  }>();
  const { profile } = useProfile(uid);
  useEffect(
    () =>
      onSnapshot(
        doc(getDatabase(), "users", uid, "settings", "nutrition"),
        (snapshot) =>
          setStored({
            uid,
            settings: readSettings(snapshot.data()),
            error: "",
          }),
        (cause) => setStored({ uid, settings: null, error: cause.message }),
      ),
    [uid],
  );
  const current = stored?.uid === uid ? stored : undefined;
  const settings = current?.settings ?? null;
  if (!settings)
    return {
      loading: !current,
      error: current?.error ?? "",
      settings: null,
      plan: null,
      targets: {},
    };
  const now = new Date();
  const plan = computePlan(settings, profile?.goal, now);
  return {
    loading: false,
    error: "",
    settings,
    plan,
    targets: nutrientTargets(
      settings.sex,
      ageIn(now.getFullYear(), settings.birthYear),
      plan.macros.kcal,
    ),
  };
}
