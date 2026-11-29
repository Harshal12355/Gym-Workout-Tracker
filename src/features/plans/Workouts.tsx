import { useEffect, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { useRows } from "../../lib/data";
import { clockText, elapsedSeconds, type Session } from "../../domain/workout";
import { PlanTab } from "./PlanTab";
import { TrainingTab } from "./TrainingTab";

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

export function Workouts({ uid }: { uid: string }) {
  const [params] = useSearchParams();
  const sessions = useRows<Session>(`users/${uid}/sessions`, "startedAt");
  const active = sessions.rows.find((session) => session.status === "active");
  // Older links used /?tab=routines for the routine list.
  if (params.get("tab") === "routines")
    return <Navigate to="/custom" replace />;
  const tab = params.get("tab") === "training" ? "training" : "plan";
  // Keep the chosen 30-day plan while switching tabs.
  const plan = params.get("plan");
  const planQuery = plan ? `plan=${plan}` : "";
  return (
    <>
      <h1 className="srOnly">Training</h1>
      {active && <ContinueCard session={active} />}
      <nav className="topTabs" aria-label="Training sections">
        <Link
          to={planQuery ? `/?${planQuery}` : "/"}
          aria-current={tab === "plan" ? "page" : undefined}
        >
          PLAN
        </Link>
        <Link
          to={`/?tab=training${planQuery ? `&${planQuery}` : ""}`}
          aria-current={tab === "training" ? "page" : undefined}
        >
          TRAINING
        </Link>
      </nav>
      {tab === "plan" ? <PlanTab uid={uid} /> : <TrainingTab />}
    </>
  );
}
