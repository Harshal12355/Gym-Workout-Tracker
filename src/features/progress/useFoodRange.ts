import { collection, onSnapshot, query, where } from "firebase/firestore";
import { useEffect, useState } from "react";
import type { FoodEntry } from "../../domain/nutrition";
import type { LiveRows } from "../../lib/data";
import { getDatabase } from "../../lib/firebase";

/** Entries from `from` to `to` (inclusive dates). Both bounds are on `date`, so no composite index is needed. */
export function useFoodRange(
  uid: string,
  from: string,
  to: string,
): LiveRows<FoodEntry> {
  const source = `${uid}/${from}/${to}`;
  const empty: LiveRows<FoodEntry> = {
    rows: [],
    loading: true,
    pending: false,
    cached: true,
    error: "",
  };
  const [current, setCurrent] = useState(source);
  const [state, setState] = useState(empty);
  if (current !== source) {
    setCurrent(source);
    setState(empty);
  }
  useEffect(
    () =>
      onSnapshot(
        query(
          collection(getDatabase(), "users", uid, "foodEntries"),
          where("date", ">=", from),
          where("date", "<=", to),
        ),
        { includeMetadataChanges: true },
        (snapshot) =>
          setState({
            rows: snapshot.docs.map((row) => row.data() as FoodEntry),
            loading: false,
            pending: snapshot.metadata.hasPendingWrites,
            cached: snapshot.metadata.fromCache,
            error: "",
          }),
        (error) =>
          setState((previous) => ({
            ...previous,
            loading: false,
            error: error.message,
          })),
      ),
    [uid, from, to],
  );
  return state;
}
