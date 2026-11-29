import { useEffect, useRef, useState } from "react";
import {
  allEquipment,
  goalTargets,
  isGoal,
  saveProfile,
  useProfile,
  type Goal,
  type TrainingProfile as Profile,
} from "./profile";

const goalNames: Record<Goal, string> = {
  strength: "Strength",
  hypertrophy: "Hypertrophy",
  endurance: "Endurance",
  general: "General",
};

export function TrainingProfile({ uid }: { uid: string }) {
  const { profile, error: loadError } = useProfile(uid);
  const [status, setStatus] = useState("");
  // Holds the newest requested profile so quick successive edits build on each other, not on a stale render.
  const latest = useRef<Profile | undefined>(undefined);
  const inFlight = useRef(0);
  const latestSave = useRef(0);

  // While a save is in flight the requested value is authoritative; otherwise follow the stored profile.
  useEffect(() => {
    if (profile && inFlight.current === 0) latest.current = profile;
  }, [profile]);

  async function update(next: Profile) {
    const save = ++latestSave.current;
    latest.current = next;
    inFlight.current++;
    setStatus(
      "Saving… Waiting for cloud confirmation. Reconnect if you are offline.",
    );
    try {
      await saveProfile(uid, next);
      if (save === latestSave.current) setStatus("Saved to your account.");
    } catch (cause) {
      if (save === latestSave.current)
        setStatus(
          `Not saved: ${cause instanceof Error ? cause.message : "Unknown error"}`,
        );
    } finally {
      inFlight.current--;
    }
  }

  if (loadError)
    return (
      <section className="settingsSection">
        <h2>Training profile</h2>
        <p role="alert" className="error">
          Could not load your training profile: {loadError}
        </p>
      </section>
    );
  if (!profile)
    return (
      <section className="settingsSection">
        <h2>Training profile</h2>
        <p role="status">Loading training profile…</p>
      </section>
    );

  const toggle = (name: string, checked: boolean) => {
    const current = latest.current ?? profile;
    const next = new Set(current.equipment);
    if (checked) next.add(name);
    else next.delete(name);
    void update({
      ...current,
      equipment: allEquipment.filter((item) => next.has(item)),
    });
  };

  return (
    <section className="settingsSection trainingProfile">
      <h2>Training profile</h2>
      <label>
        Goal
        <select
          value={profile.goal}
          onChange={(event) => {
            const goal = event.target.value;
            if (isGoal(goal))
              void update({ ...(latest.current ?? profile), goal });
          }}
        >
          {(Object.keys(goalTargets) as Goal[]).map((goal) => (
            <option key={goal} value={goal}>
              {goalNames[goal]} — {goalTargets[goal].reps} reps,{" "}
              {goalTargets[goal].restSeconds} s rest
            </option>
          ))}
        </select>
      </label>
      <EquipmentChecklist
        selected={profile.equipment}
        onToggle={toggle}
        onSelectAll={() =>
          void update({
            ...(latest.current ?? profile),
            equipment: allEquipment,
          })
        }
        onClear={() =>
          void update({ ...(latest.current ?? profile), equipment: [] })
        }
      />
      <p role="status" className="hint">
        {status}
      </p>
    </section>
  );
}

// Mounted only once the profile has loaded, so the open state can start from the saved selection.
function EquipmentChecklist({
  selected,
  onToggle,
  onSelectAll,
  onClear,
}: {
  selected: string[];
  onToggle: (name: string, checked: boolean) => void;
  onSelectAll: () => void;
  onClear: () => void;
}) {
  const [open, setOpen] = useState(selected.length === 0);
  const owned = new Set(selected);
  return (
    <details
      className="equipmentDetails"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>
        Equipment you have <span className="count">{owned.size}</span>
      </summary>
      <div className="equipmentActions">
        <button type="button" className="textButton" onClick={onSelectAll}>
          Select all
        </button>
        <button type="button" className="textButton" onClick={onClear}>
          Clear
        </button>
      </div>
      <div
        className="equipmentGrid"
        role="group"
        aria-label="Equipment you have"
      >
        {allEquipment.map((name) => (
          <label key={name} className="checkRow">
            <input
              type="checkbox"
              checked={owned.has(name)}
              onChange={(event) => onToggle(name, event.target.checked)}
            />
            {name}
          </label>
        ))}
      </div>
      <p className="hint">Leave all unchecked to see every exercise.</p>
    </details>
  );
}
