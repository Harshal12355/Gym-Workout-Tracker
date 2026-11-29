import { useEffect, useRef } from "react";
import { Check, Lock } from "lucide-react";
import { Link, useSearchParams } from "react-router-dom";
import { readDefaultUnit } from "../settings/preferences";
import { useStartWorkout } from "./useStartWorkout";
import {
  dayStatus,
  dayWorkout,
  plan30RoutineId,
  planProgress,
  plans30,
  type Plan30,
} from "../../domain/plans30";

export function PlanTab({ uid }: { uid: string }) {
  const carousel = useRef<HTMLDivElement>(null);
  const [params, setParams] = useSearchParams();
  const {
    start: begin,
    active,
    error,
    loading,
    sessions,
  } = useStartWorkout(uid);
  // The chosen plan lives in the URL, so switching to TRAINING and back keeps it.
  const selected = Math.max(
    0,
    plans30.findIndex((item) => item.id === params.get("plan")),
  );
  const plan = plans30[selected];
  const completed = sessions.filter(
    (session) => session.status === "completed",
  );
  const progress = planProgress(plan, completed);
  const finished = progress >= plan.days.length;

  useEffect(() => {
    const box = carousel.current;
    if (box) box.scrollLeft = selected * box.clientWidth;
    // Only on mount: later changes come from scrolling the carousel itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function showPlan(index: number) {
    const box = carousel.current;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (box)
      box.scrollTo({
        left: index * box.clientWidth,
        behavior: reduced ? "auto" : "smooth",
      });
  }

  function start(day: number) {
    const workout = dayWorkout(plan.days[day - 1]);
    if (!workout) return;
    const now = Date.now();
    begin(
      {
        id: plan30RoutineId(plan, day),
        name: `${plan.name} — Day ${day}: ${workout.programDay.name}`,
        unit: readDefaultUnit(),
        createdAt: now,
        updatedAt: now,
      },
      workout.programDay,
    );
  }

  return (
    <section className="planTab" aria-label="30-day plans">
      <div
        className="planCarousel"
        ref={carousel}
        tabIndex={0}
        role="group"
        aria-roledescription="carousel"
        aria-label="Plans"
        onScroll={(event) => {
          const box = event.currentTarget;
          const index = Math.round(box.scrollLeft / box.clientWidth);
          if (index !== selected && plans30[index]) {
            const next = new URLSearchParams(params);
            next.set("plan", plans30[index].id);
            setParams(next, { replace: true });
          }
        }}
      >
        {plans30.map((item, index) => (
          <article
            key={item.id}
            className="planCover"
            style={{ backgroundImage: `url(${item.cover})` }}
            aria-roledescription="slide"
            aria-label={`${index + 1} of ${plans30.length}: ${item.name}`}
          >
            <div className="planCoverText">
              <h2>{item.name}</h2>
              <p>30 Days</p>
            </div>
          </article>
        ))}
      </div>
      <div className="planDots" role="group" aria-label="Choose a plan">
        {plans30.map((item, index) => (
          <button
            type="button"
            key={item.id}
            className="planDot"
            aria-label={`Show ${item.name}`}
            aria-current={index === selected}
            onClick={() => showPlan(index)}
          />
        ))}
      </div>
      <p className="planSummary">{plan.summary}</p>
      {finished && (
        <div className="notice" role="status">
          <p>
            Plan complete. Your history is kept. Start again from Day 1 for a
            new run.
          </p>
          {active ? (
            <Link className="button" to={`/session/${active.id}`}>
              Continue workout
            </Link>
          ) : (
            <button type="button" disabled={loading} onClick={() => start(1)}>
              Start again
            </button>
          )}
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <ol className="planDays">
        {plan.days.map((day, index) => (
          <PlanDayRow
            key={`${plan.id}:${day.day}`}
            plan={plan}
            index={index}
            progress={progress}
            active={active}
            loading={loading}
            onStart={start}
          />
        ))}
      </ol>
    </section>
  );
}

function PlanDayRow({
  plan,
  index,
  progress,
  active,
  loading,
  onStart,
}: {
  plan: Plan30;
  index: number;
  progress: number;
  active: { id: string } | undefined;
  loading: boolean;
  onStart: (day: number) => void;
}) {
  const day = plan.days[index];
  const status = dayStatus(plan, index, progress);
  const workout = dayWorkout(day);
  const title = workout ? workout.programDay.name : "Rest Day";
  const body = (
    <>
      <span className="planDayText">
        <strong>Day {day.day}</strong>
        <span>{title}</span>
      </span>
      {status === "done" && <Check aria-label="Done" size={22} />}
      {status === "locked" && <Lock aria-label="Locked" size={20} />}
    </>
  );
  return (
    <li className={`planDay planDay-${status}`}>
      {workout && status !== "next" ? (
        <Link
          className="planDayLink"
          to={`/plans/${workout.program.id}?preview=1&day=${workout.programDay.id}`}
          state={{ from: `?plan=${plan.id}` }}
        >
          {body}
        </Link>
      ) : (
        <div className="planDayLink">{body}</div>
      )}
      {status === "next" &&
        (active ? (
          <Link className="button planStart" to={`/session/${active.id}`}>
            Continue workout
          </Link>
        ) : (
          <button
            type="button"
            className="planStart"
            disabled={loading}
            onClick={() => onStart(day.day)}
          >
            Start
          </button>
        ))}
    </li>
  );
}
