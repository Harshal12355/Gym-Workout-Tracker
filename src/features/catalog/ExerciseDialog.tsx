import { useEffect, useId, useRef } from "react";
import type { Exercise } from "../../domain/workout";
import { ExerciseInfo } from "./ExerciseInfo";

export interface OpenExercise {
  exercise: Exercise;
  // The element that opened the dialog, which receives focus back on close.
  trigger: HTMLElement;
}

// Rendered only while open, so its history listener exists only for the open dialog.
export function ExerciseDialog({
  exercise,
  trigger,
  uid,
  onClose,
}: OpenExercise & { uid: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  // Escape and the Close button both fire the close event, so focus and state update in one place.
  // A click on the dialog element itself lands on the backdrop, because the content fills the box.
  function closed() {
    trigger.focus();
    onClose();
  }

  return (
    <dialog
      ref={dialog}
      className="exerciseDialog"
      aria-labelledby={titleId}
      onClose={closed}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
    >
      <div className="exerciseDialogBar">
        <button
          type="button"
          className="secondary"
          onClick={() => dialog.current?.close()}
        >
          Close
        </button>
      </div>
      <div className="exerciseDialogBody">
        <ExerciseInfo
          exercise={exercise}
          uid={uid}
          titleId={titleId}
          headingLevel={2}
          showHistory={false}
        />
      </div>
    </dialog>
  );
}
