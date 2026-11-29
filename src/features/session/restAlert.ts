export interface RestAlertSettings {
  vibrate: boolean;
  sound: boolean;
  voice: boolean;
}

const storageKey = "gym.restAlert";
const defaultSettings: RestAlertSettings = {
  vibrate: true,
  sound: false,
  voice: false,
};
let sharedAudioContext: AudioContext | undefined;

export function readRestAlertSettings(): RestAlertSettings {
  try {
    const parsed: unknown = JSON.parse(
      localStorage.getItem(storageKey) ?? "null",
    );
    if (isRestAlertSettings(parsed))
      return {
        vibrate: parsed.vibrate,
        sound: parsed.sound,
        voice: parsed.voice ?? false,
      };
  } catch {
    // Blocked storage or invalid JSON falls back to the defaults.
  }
  return { ...defaultSettings };
}

export function saveRestAlertSettings(settings: RestAlertSettings): void {
  try {
    localStorage.setItem(storageKey, JSON.stringify(settings));
  } catch {
    // Blocked storage keeps the choice for this page only.
  }
}

export function playRestAlert(settings: RestAlertSettings): void {
  if (settings.vibrate && "vibrate" in navigator)
    navigator.vibrate([200, 100, 200]);
  if (settings.sound) playBeep();
  if (settings.voice) speakRestCue("Rest over. Next set.");
}

export function supportsVoice(): boolean {
  return "speechSynthesis" in window;
}

// Cancels only when something is queued: cancel() then speak() back to back can drop the new phrase on Android Chrome.
export function speakRestCue(text: string): void {
  if (!supportsVoice()) return;
  if (speechSynthesis.speaking || speechSynthesis.pending)
    speechSynthesis.cancel();
  speechSynthesis.speak(new SpeechSynthesisUtterance(text));
}

// Call from a user gesture (the Sound toggle or logging a set) so later beeps may play.
export function primeRestSound(): void {
  try {
    audioContext();
  } catch {
    // Audio is unavailable in this browser; beeps stay silent.
  }
}

function isRestAlertSettings(
  value: unknown,
): value is Omit<RestAlertSettings, "voice"> & { voice?: boolean } {
  if (typeof value !== "object" || value === null) return false;
  const { vibrate, sound, voice } = value as Record<string, unknown>;
  return (
    typeof vibrate === "boolean" &&
    typeof sound === "boolean" &&
    (voice === undefined || typeof voice === "boolean")
  );
}

function audioContext(): AudioContext {
  sharedAudioContext ??= new AudioContext();
  if (sharedAudioContext.state === "suspended")
    // Resume can reject before a user gesture; the beep is then skipped.
    void sharedAudioContext.resume().catch(() => undefined);
  return sharedAudioContext;
}

function playBeep(): void {
  try {
    const context = audioContext();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime;
    oscillator.type = "sine";
    oscillator.frequency.value = 880;
    gain.gain.setValueAtTime(0.2, start);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.25);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.25);
  } catch {
    // Some browsers refuse audio without a user gesture; a missed beep is acceptable.
  }
}
