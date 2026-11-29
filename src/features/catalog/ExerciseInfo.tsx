import { useState } from "react";
import type { Exercise, Unit } from "../../domain/workout";
import { exerciseContent, howToUrl } from "../../domain/exerciseContent";
import { readDefaultUnit } from "../settings/preferences";
import { ExerciseHistory } from "./ExerciseHistory";

const freeExerciseDbUrl = "https://github.com/yuhonas/free-exercise-db";

// Shared by the exercise page and the in-workout dialog, so it renders its own heading.
// History is page-only: the dialog is opened mid-edit and mid-workout, where a second listener is noise.
export function ExerciseInfo({
  exercise,
  uid,
  titleId,
  headingLevel,
  showHistory,
  unit = readDefaultUnit(),
}: {
  exercise: Exercise;
  uid: string;
  titleId: string;
  headingLevel: 1 | 2;
  showHistory: boolean;
  unit?: Unit;
}) {
  const content = exerciseContent(exercise.id);
  const Heading = headingLevel === 1 ? "h1" : "h2";
  // Sections sit one level below the title, so the outline has no skipped levels.
  const sectionLevel = headingLevel === 1 ? "h2" : "h3";
  const SectionHeading = sectionLevel;
  const equipment = exercise.mainEquipment.join(", ") || "Bodyweight";

  return (
    <>
      <Heading id={titleId}>{exercise.name}</Heading>
      <p className="hint">
        {exercise.bodyParts.join(", ")} · {equipment}
      </p>
      {content ? (
        <>
          <div className="exercisePhotos">
            {content.images.map((src, index) => (
              <Photo
                key={src}
                src={src}
                alt={`${exercise.name}, ${index === 0 ? "start" : "end"} position`}
              />
            ))}
          </div>
          <div className="chipGroups">
            <Chips label="Primary" items={content.primaryMuscles} level={sectionLevel} />
            <Chips label="Secondary" items={content.secondaryMuscles} level={sectionLevel} />
          </div>
          <ul className="badges">
            {content.level && <li>{content.level}</li>}
            {content.mechanic && <li>{content.mechanic}</li>}
            {content.force && <li>{content.force}</li>}
          </ul>
          <SectionHeading>Steps</SectionHeading>
          <ol className="exerciseSteps">
            {content.instructions.map((step, index) => (
              <li key={index}>{step}</li>
            ))}
          </ol>
          <p className="hint">
            Photos and steps:{" "}
            <a href={freeExerciseDbUrl} target="_blank" rel="noopener noreferrer">
              Free Exercise DB
            </a>{" "}
            (public domain)
          </p>
        </>
      ) : (
        <>
          <Chips label="Body parts" items={exercise.bodyParts} level={sectionLevel} />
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
      {showHistory && (
        <ExerciseHistory uid={uid} catalogId={exercise.id} unit={unit} level={sectionLevel} />
      )}
    </>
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

function Chips({
  label,
  items,
  level: Level,
}: {
  label: string;
  items: string[];
  level: "h2" | "h3";
}) {
  if (!items.length) return null;
  return (
    <div className="chipGroup">
      <Level>{label}</Level>
      <ul className="chips">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
