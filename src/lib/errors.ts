export function reportWriteError(error: unknown): void {
  const message =
    error instanceof Error ? error.message : "The write was rejected.";
  window.dispatchEvent(
    new CustomEvent("workout-write-error", {
      detail: `A workout change could not sync: ${message}. Reopen the workout and check your last confirmed values.`,
    }),
  );
}
