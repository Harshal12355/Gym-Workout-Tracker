import { useEffect, useState } from "react";
export function SyncStatus({
  states,
  loadingText = "Loading workouts…",
}: {
  loadingText?: string;
  states: {
    pending: boolean;
    cached: boolean;
    error: string;
    loading: boolean;
  }[];
}) {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  const error = states.find((state) => state.error)?.error;
  const pending = states.some((state) => state.pending);
  const text = error
    ? `Sync failed: ${error}`
    : states.some((state) => state.loading)
      ? loadingText
      : pending
        ? "Queued on this device"
        : !online || states.some((state) => state.cached)
          ? "Showing device cache"
          : "Cloud confirmed";
  return (
    <p className="sync" role="status">
      <span className={pending ? "statusPending" : "statusDot"} />
      {text}
    </p>
  );
}
