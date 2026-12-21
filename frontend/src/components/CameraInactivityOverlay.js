import React, { useEffect, useId, useRef } from 'react';
import { formatTime } from '../utils/formatters';
import './CameraInactivityOverlay.css';

export function CameraCancelledSession({ isCameraInterrupted, isWorkoutPlan, onBack }) {
  const titleId = useId();
  const descriptionId = useId();
  const actionRef = useRef(null);

  useEffect(() => {
    actionRef.current?.focus();
  }, []);

  return (
    <main className="camera-inactivity camera-inactivity--cancelled" aria-labelledby={titleId}>
      <div className="camera-inactivity__cancelled-card">
        <span className="camera-inactivity__cancelled-icon" aria-hidden="true">
          <i className="fa-solid fa-person-circle-xmark" />
        </span>
        <h1 id={titleId}>Session Automatically Cancelled</h1>
        <p id={descriptionId}>
          {isCameraInterrupted
            ? 'The camera feed did not return before the inactivity timer expired.'
            : 'Tracking did not resume before the inactivity timer expired.'}
        </p>
        <p>You can start another session whenever you’re ready.</p>
        <button ref={actionRef} type="button" onClick={onBack} aria-describedby={titleId + ' ' + descriptionId}>
          <i className="fa-solid fa-arrow-left" aria-hidden="true" />
          {isWorkoutPlan ? 'Back to Workout Plan' : 'Back to Exercises'}
        </button>
      </div>
    </main>
  );
}

export default function CameraInactivityOverlay({
  isCameraInterrupted,
  isCameraRecovering,
  isPersonMissing,
  isWarningVisible,
  remainingSeconds,
  onBackToSetup,
  onSave,
}) {
  const showAction = onSave || (isCameraInterrupted && onBackToSetup);
  let heading = 'Tracking paused';
  let instruction = 'Check the camera preview and get back into position.';
  if (isCameraInterrupted) {
    heading = 'Camera interrupted';
    instruction = 'Check the camera connection or close other apps using it.';
  } else if (isCameraRecovering) {
    heading = 'Waiting for tracking';
    instruction = 'The camera reconnected. Waiting for a fresh frame.';
  } else if (isPersonMissing) {
    heading = 'No person detected';
    instruction = 'Step back into view to continue.';
  }

  return (
    <div className="camera-inactivity camera-inactivity--warning">
      <div className="camera-inactivity__warning-copy">
        <strong>{heading}</strong>
        <p>{instruction}</p>
        {isWarningVisible && (
          <p>{onSave ? 'Your summary opens when time runs out.' : 'The session ends when time runs out.'}</p>
        )}
      </div>
      {isWarningVisible && (
        <div className="camera-inactivity__countdown">
          <time dateTime={'PT' + remainingSeconds + 'S'}>{formatTime(remainingSeconds)}</time>
          <span>Time remaining</span>
        </div>
      )}
      {showAction && (
        <button className="camera-inactivity__save" type="button" onClick={onSave || onBackToSetup}>
          {onSave ? 'End and save' : 'Back to setup'}
        </button>
      )}
    </div>
  );
}
