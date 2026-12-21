import React from 'react';
import { formatTime } from '../utils/formatters';

export default function CameraWorkoutStrip({ setNumber, totalSets, progress, percent, holdStatus, children }) {
  return (
    <section className="camera-session__workout-strip" aria-label="Current set and coaching">
      <div className="camera-session__set-progress">
        <span>Set {setNumber} of {totalSets}</span>
        <strong>{progress}</strong>
        {holdStatus && <span>{holdStatus}</span>}
        <div className="camera-session__progress-track" aria-hidden="true">
          <span style={{ width: percent + '%' }} />
        </div>
      </div>
      {children}
    </section>
  );
}

export function CameraSetupGuide({ children }) {
  return (
    <details className="camera-session__setup-guide">
      <summary>Camera setup guide</summary>
      <div className="camera-session__setup-guide-content">{children}</div>
    </details>
  );
}

export function CameraRestOverlay({ seconds, nextSetText }) {
  return (
    <div className="camera-session__rest-overlay">
      <h2>Rest</h2>
      <time dateTime={'PT' + seconds + 'S'}>{formatTime(seconds)}</time>
      <p>{nextSetText}</p>
    </div>
  );
}

export function CameraWorkoutAnnouncement({
  started,
  tracking,
  isCameraInterrupted,
  isCameraRecovering,
  isWarningVisible,
  restMessage,
  completionMessage,
}) {
  let message = '';
  if (completionMessage) {
    message = completionMessage + '. Preparing your session summary.';
  } else if (restMessage) {
    message = 'Rest started. ' + restMessage + '.';
  } else if (isCameraInterrupted) {
    message = 'Camera interrupted. Check the camera connection.';
  } else if (isCameraRecovering) {
    message = 'Camera connected. Waiting for tracking.';
  } else if (isWarningVisible) {
    message = 'Tracking paused. Return to view before the session ends.';
  } else if (started) {
    message = tracking ? 'Body tracking active.' : 'Tracking paused. Check your position in the camera.';
  }

  return <p className="camera-session__announcement" role="status" aria-atomic="true">{message}</p>;
}
