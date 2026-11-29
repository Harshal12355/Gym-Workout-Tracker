import { useState } from "react";
import type { Exercise, Unit } from "../../domain/workout";
import { exerciseContent, howToUrl } from "../../domain/exerciseContent";
import { writtenSteps } from "../../domain/programs";
import { readDefaultUnit } from "../settings/preferences";
import { ExerciseHistory } from "./ExerciseHistory";

const freeExerciseDbUrl = "https://github.com/yuhonas/free-exercise-db";

type InfoTab = "instructions" | "records";

// Shared by the exercise page and the in-workout dialog. Records load the first time their tab opens,
// so opening the dialog mid-workout does not start a history listener.
export function ExerciseInfo({
  exercise,
  uid,
  headingLevel,
  unit = readDefaultUnit(),
  onDone,
}: {
  exercise: Exercise;
  uid: string;
  headingLevel: 1 | 2;
  unit?: Unit;
  onDone: () => void;
}) {
  const [tab, setTab] = useState<InfoTab>("instructions");
  const [recordsVisited, setRecordsVisited] = useState(false);
  const content = exerciseContent(exercise.id);
  const written = content ? undefined : writtenSteps(exercise.id);
  const Heading = headingLevel === 1 ? "h1" : "h2";
  // Sections sit one level below the title, so the outline has no skipped levels.
  const SectionHeading = headingLevel === 1 ? "h2" : "h3";
  const muscles = content
    ? [...content.primaryMuscles, ...content.secondaryMuscles]
    : [];
  const focus = muscles.length ? muscles : exercise.bodyParts;
  const equipment = [...exercise.mainEquipment, ...exercise.supportEquipment];

  function selectTab(next: InfoTab) {
    setTab(next);
    if (next === "records") setRecordsVisited(true);
  }

  return (
    <div className="exerciseInfo">
      <div className="infoBody">
        <div className="infoTabs">
          <button
            type="button"
            className="infoTab"
            aria-pressed={tab === "instructions"}
            onClick={() => selectTab("instructions")}
          >
            Instructions
          </button>
          <button
            type="button"
            className="infoTab"
            aria-pressed={tab === "records"}
            onClick={() => selectTab("records")}
          >
            Records
          </button>
        </div>
        <Heading className="infoName">{exercise.name}</Heading>
        {tab === "instructions" && (
          <div>
            {content && (
              <div className="infoPhotoCard">
                {content.images.map((src, index) => (
                  <Photo
                    key={src}
                    src={src}
                    alt={`${exercise.name}, ${index === 0 ? "start" : "end"} position`}
                  />
                ))}
              </div>
            )}
            <dl className="infoRows">
              <div>
                <dt>Focus area</dt>
                <dd>{focus.join(", ")}</dd>
              </div>
              <div>
                <dt>Equipment</dt>
                <dd>{equipment.join(", ") || "Bodyweight"}</dd>
              </div>
            </dl>
            <hr className="infoDivider" />
            <SectionHeading className="infoSectionTitle">
              Preparation
            </SectionHeading>
            {content ? (
              <>
                <ol className="infoSteps">
                  {content.instructions.map((step, index) => (
                    <li key={index}>{step}</li>
                  ))}
                </ol>
                <p className="infoSource">
                  Photos and steps:{" "}
                  <a href={freeExerciseDbUrl} target="_blank" rel="noopener noreferrer">
                    Free Exercise DB
                  </a>{" "}
                  (public domain)
                </p>
              </>
            ) : written ? (
              <>
                <ol className="infoSteps">
                  {written.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
                <ul className="infoCues">
                  {written.cues.map((cue) => (
                    <li key={cue}>{cue}</li>
                  ))}
                </ul>
                <p className="infoSource">Steps and cues written for this app.</p>
              </>
            ) : (
              <>
                <p>No photos or steps for this exercise yet.</p>
                {/* We have no rights to the reference app's instructions or videos, so this links to a public search. */}
                <a
                  className="howToLink"
                  href={howToUrl(exercise.name)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`How to do it: ${exercise.name} (opens YouTube search)`}
                >
                  How to do it
                </a>
              </>
            )}
          </div>
        )}
        {recordsVisited && (
          <div className="infoRecords" hidden={tab !== "records"}>
            <ExerciseHistory
              uid={uid}
              catalogId={exercise.id}
              unit={unit}
              level={SectionHeading}
            />
          </div>
        )}
      </div>
      <div className="infoFooter">
        <button type="button" className="infoDone" onClick={onDone}>
          Done
        </button>
      </div>
    </div>
  );
}

// A failed photo is replaced in place, so the rest of the page stays usable offline.
function Photo({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="hint photoFallback">Photos load when you're online.</p>;
  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
    />
  );
}
