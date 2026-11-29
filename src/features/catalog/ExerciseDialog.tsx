import { useEffect, useRef } from "react";
import type { Exercise } from "../../domain/workout";
import { ExerciseInfo } from "./ExerciseInfo";

export interface OpenExercise {
  exercise: Exercise;
  // The element that opened the dialog, which receives focus back on close.
  trigger: HTMLElement;
}

// Rendered only while open, so its state and history listener exist only for the open dialog.
export function ExerciseDialog({
  exercise,
  trigger,
  uid,
  onClose,
}: OpenExercise & { uid: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
  }, []);

  // Escape and the Done button both fire the close event, so focus and state update in one place.
  // A click on the dialog element itself lands on the backdrop, because the content fills the box.
  function closed() {
    trigger.focus();
    onClose();
  }

  return (
    <dialog
      ref={dialog}
      className="exerciseDialog"
      aria-label={exercise.name}
      onClose={closed}
      onClick={(event) => {
        if (event.target === event.currentTarget) dialog.current?.close();
      }}
    >
      <ExerciseInfo
        exercise={exercise}
        uid={uid}
        headingLevel={2}
        onDone={() => dialog.current?.close()}
      />
    </dialog>
  );
}
