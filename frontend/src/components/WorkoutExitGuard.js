import React, { useEffect, useLayoutEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useBlocker } from 'react-router-dom';
import './WorkoutExitGuard.css';

export default function WorkoutExitGuard({ hasProgress, onSave }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const descriptionId = useId();
  const blocker = useBlocker(({ historyAction, nextLocation }) => {
    const isSaving = historyAction === 'REPLACE'
      && nextLocation.pathname === '/session-summary'
      && nextLocation.state?.sessionResult;
    return !isSaving && hasProgress();
  });
  const isBlocked = blocker.state === 'blocked';

  useEffect(() => {
    const warnBeforeLeaving = (event) => {
      if (!hasProgress()) return;
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
  }, [hasProgress]);

  useLayoutEffect(() => {
    if (!isBlocked) return undefined;
    const dialog = dialogRef.current;
    dialog.showModal();
    return () => dialog.close();
  }, [isBlocked]);

  if (!isBlocked) return null;

  return createPortal(
    <dialog
      ref={dialogRef}
      className="workout-exit-dialog"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => { event.preventDefault(); blocker.reset(); }}
    >
      <h2 id={titleId}>Leave this workout?</h2>
      <p id={descriptionId}>You’ve recorded progress in this session. You can keep exercising or save what you’ve done so far.</p>
      <div className="workout-exit-dialog__actions">
        <button type="button" onClick={() => blocker.reset()}>Keep exercising</button>
        <button type="button" className="workout-exit-dialog__save" onClick={() => { blocker.reset(); onSave(); }}>End and save</button>
        <button type="button" className="workout-exit-dialog__discard" onClick={() => blocker.proceed()}>Discard session</button>
      </div>
    </dialog>,
    document.body,
  );
}
