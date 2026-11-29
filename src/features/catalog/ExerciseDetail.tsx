import { useId } from "react";
import { Link, useParams } from "react-router-dom";
import { findCatalogExercise } from "../../domain/exerciseContent";
import { ExerciseInfo } from "./ExerciseInfo";
import { readDefaultUnit } from "../settings/preferences";

export function ExerciseDetail({ uid }: { uid: string }) {
  const { catalogId = "" } = useParams();
  const exercise = findCatalogExercise(catalogId);
  const titleId = useId();
  if (!exercise)
    return (
      <>
        <Link className="back" to="/">
          ← Workouts
        </Link>
        <p role="status">Exercise not found in the library.</p>
      </>
    );
  return (
    <>
      <Link className="back" to="/">
        ← Workouts
      </Link>
      <ExerciseInfo
        exercise={exercise}
        uid={uid}
        titleId={titleId}
        headingLevel={1}
        showHistory
        unit={readDefaultUnit()}
      />
    </>
  );
}
