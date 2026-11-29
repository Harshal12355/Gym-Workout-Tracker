import { Link } from "react-router-dom";
import { findCatalogExercise } from "../../domain/exerciseContent";
import { programs, type Program } from "../../domain/programs";
import { MiniBody } from "./MiniBody";

// Single-area workouts come first; broad multi-area programs follow.
const ordered = [...programs].sort((a, b) => a.focus.length - b.focus.length);

function summary(program: Program): string {
  if (program.days.length > 1) return `${program.days.length} days`;
  const count = program.days[0].exercises.length;
  return `${count} ${count === 1 ? "exercise" : "exercises"}`;
}

function WorkoutCard({ program }: { program: Program }) {
  return (
    <li className="workoutCard">
      <div className="workoutCardHead">
        <div>
          <h2>{program.name}</h2>
          <p>{summary(program)}</p>
        </div>
        <MiniBody focus={program.focus} />
      </div>
      <ul className="workoutRows">
        {program.days[0].exercises.slice(0, 3).map((item) => (
          <li key={item.catalogId}>
            <span>{findCatalogExercise(item.catalogId)?.name}</span>
            <strong>
              {item.sets}×{item.reps}
            </strong>
          </li>
        ))}
      </ul>
      <Link
        className="viewAll"
        to={`/plans/${program.id}`}
        state={{ from: "?tab=training" }}
        aria-label={`View all of ${program.name}`}
      >
        View all
      </Link>
    </li>
  );
}

export function TrainingTab() {
  return (
    <ul className="workoutList">
      {ordered.map((program) => (
        <WorkoutCard key={program.id} program={program} />
      ))}
    </ul>
  );
}
