import { useRegisterSW } from "virtual:pwa-register/react";

// The service worker waits instead of reloading on its own, so an update never interrupts a workout.
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    // An installed app can stay open for days, so look for a new deploy every hour too.
    onRegisteredSW(_url, registration) {
      if (registration)
        setInterval(() => void registration.update(), 60 * 60 * 1000);
    },
  });
  if (!needRefresh) return null;
  return (
    <div className="notice updatePrompt" role="status">
      <p>A new version of the app is ready.</p>
      <button
        className="secondary"
        onClick={() => void updateServiceWorker(true)}
      >
        Reload to update
      </button>
    </div>
  );
}
