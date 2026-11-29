import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { findCatalogExercise } from "../../domain/exerciseContent";
import { ExerciseInfo } from "./ExerciseInfo";
import { readDefaultUnit } from "../settings/preferences";

export function ExerciseDetail({ uid }: { uid: string }) {
  const { catalogId = "" } = useParams();
  const exercise = findCatalogExercise(catalogId);
  const navigate = useNavigate();
  const location = useLocation();
  if (!exercise)
    return (
      <>
        <Link className="back" to="/">
          ← Training
        </Link>
        <p role="status">Exercise not found in the library.</p>
      </>
    );
  // A deep link has no earlier entry to return to, so Done goes to the start screen instead of leaving the app.
  function done() {
    if (location.key === "default") navigate("/");
    else navigate(-1);
  }
  return (
    <>
      <Link className="back" to="/">
        ← Training
      </Link>
      <ExerciseInfo
        exercise={exercise}
        uid={uid}
        headingLevel={1}
        unit={readDefaultUnit()}
        onDone={done}
      />
    </>
  );
}
