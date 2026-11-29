import { useEffect, useState } from "react";
import { loadFoodDb, type FoodDb } from "../../domain/foodDb";

export interface FoodDbState {
  db: FoodDb | undefined;
  error: string;
  retry: () => void;
}

export const foodDbOfflineMessage =
  "The food list is not on this device yet. Connect once to download it (about 2 MB), then it works offline.";

/** The USDA dataset is fetched once per page load and cached by the service worker. */
export function useFoodDb(): FoodDbState {
  const [state, setState] = useState<{ db?: FoodDb; error: string }>({
    error: "",
  });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    loadFoodDb().then(
      (db) => {
        if (current) setState({ db, error: "" });
      },
      () => {
        if (current) setState({ error: foodDbOfflineMessage });
      },
    );
    return () => {
      current = false;
    };
  }, [attempt]);
  return {
    db: state.db,
    error: state.error,
    retry: () => {
      setState({ error: "" });
      setAttempt((count) => count + 1);
    },
  };
}
