import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useRows } from "../../lib/data";
import { Routines } from "../routines/Routines";
import { programs, type Program } from "../../domain/programs";
import { clockText, elapsedSeconds, type Session } from "../../domain/workout";
import { useProfile } from "../settings/profile";
import { filterPrograms, focusFilters } from "./plans";

function ContinueCard({ session }: { session: Session }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <Link className="resume" to={`/session/${session.id}`}>
      <span>
        <strong>Continue workout</strong>
        <br />
        {session.name} · {clockText(elapsedSeconds(session, now))}
      </span>
      <ArrowRight />
    </Link>
  );
}

function days(count: number): string {
  return `${count} ${count === 1 ? "day" : "days"}`;
}

function PlanCard({ program, from }: { program: Program; from: string }) {
  return (
    <li>
      <Link className="planCard" to={`/plans/${program.id}`} state={{ from }}>
        <h2>{program.name}</h2>
        <p>{program.summary}</p>
        <small>
          <span className="level">{program.level}</span> ·{" "}
          {days(program.days.length)} · ~{program.minutes} min
        </small>
        <ul className="chips" aria-label="Focus">
          {program.focus.map((area) => (
            <li key={area}>{area}</li>
          ))}
        </ul>
      </Link>
    </li>
  );
}

function Plans({ uid }: { uid: string }) {
  // The filters live in the URL so Back from a plan restores them.
  const [params, setParams] = useSearchParams();
  const { search } = useLocation();
  const owned = useProfile(uid).profile?.equipment;
  const filter =
    focusFilters.find((name) => name === params.get("focus")) ?? "All";
  // Without a choice in the URL, the toggle follows whether the profile has equipment.
  const fitsParam = params.get("fits");
  const fits = fitsParam === null ? Boolean(owned?.length) : fitsParam === "1";
  const shown = filterPrograms(programs, filter, fits ? owned : undefined);
  function update(key: "focus" | "fits", value: string | null) {
    const next = new URLSearchParams(params);
    if (value === null) next.delete(key);
    else next.set(key, value);
    setParams(next, { replace: true });
  }
  return (
    <>
      <div className="filterChips" role="group" aria-label="Focus">
        {focusFilters.map((name) => (
          <button
            type="button"
            key={name}
            aria-pressed={filter === name}
            onClick={() => update("focus", name === "All" ? null : name)}
          >
            {name}
          </button>
        ))}
      </div>
      <label className="checkRow">
        <input
          type="checkbox"
          checked={fits}
          onChange={(event) => update("fits", event.target.checked ? "1" : "0")}
        />
        Fits my equipment
      </label>
      <p className="hint" role="status">
        {shown.length} {shown.length === 1 ? "plan" : "plans"}
      </p>
      {!shown.length && (
        <p className="hint">
          Nothing matches. Pick All or untick Fits my equipment.
        </p>
      )}
      <ul className="planList">
        {shown.map((program) => (
          <PlanCard key={program.id} program={program} from={search} />
        ))}
      </ul>
    </>
  );
}

export function Workouts({ uid }: { uid: string }) {
  const [params] = useSearchParams();
  const tab = params.get("tab") === "routines" ? "routines" : "plans";
  const sessions = useRows<Session>(`users/${uid}/sessions`, "startedAt");
  const active = sessions.rows.find((session) => session.status === "active");
  return (
    <>
      <h1>Workouts</h1>
      {active && <ContinueCard session={active} />}
      <nav className="segmented" aria-label="Workouts sections">
        <Link to="/" aria-current={tab === "plans" ? "page" : undefined}>
          Plans
        </Link>
        <Link
          to="/?tab=routines"
          aria-current={tab === "routines" ? "page" : undefined}
        >
          My routines
        </Link>
      </nav>
      {tab === "plans" ? <Plans uid={uid} /> : <Routines uid={uid} />}
    </>
  );
}
