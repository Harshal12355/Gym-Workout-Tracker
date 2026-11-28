import {
  collection,
  onSnapshot,
  orderBy,
  query,
  type DocumentData,
} from "firebase/firestore";
import { useEffect, useState } from "react";
import { getDatabase } from "./firebase";
export interface LiveRows<T> {
  rows: T[];
  loading: boolean;
  pending: boolean;
  cached: boolean;
  error: string;
}
export function useRows<T extends DocumentData>(
  path: string,
  sortField?: string,
): LiveRows<T> {
  const [source, setSource] = useState(path);
  const [state, setState] = useState<LiveRows<T>>({
    rows: [],
    loading: true,
    pending: false,
    cached: true,
    error: "",
  });
  if (source !== path) {
    setSource(path);
    setState({
      rows: [],
      loading: true,
      pending: false,
      cached: true,
      error: "",
    });
  }
  useEffect(() => {
    const ref = collection(getDatabase(), path);
    return onSnapshot(
      sortField ? query(ref, orderBy(sortField)) : ref,
      { includeMetadataChanges: true },
      (snapshot) => {
        setState({
          rows: snapshot.docs.map((doc) => doc.data() as T),
          loading: false,
          pending: snapshot.metadata.hasPendingWrites,
          cached: snapshot.metadata.fromCache,
          error: "",
        });
      },
      (error) =>
        setState((previous) => ({
          ...previous,
          loading: false,
          error: error.message,
        })),
    );
  }, [path, sortField]);
  return state;
}
