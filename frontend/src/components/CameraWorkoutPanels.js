import React from 'react';
import { formatTime } from '../utils/formatters';

export function CameraProgressCards({ setNumber, totalSets, label = 'Reps', progress, target, status, percent }) {
  return (
    <>
      <div className="camera-session__metric camera-session__target-card">
        <p className="camera-session__target-label">Set</p>
        <p className="camera-session__target-value">{setNumber}</p>
        <p className="camera-session__target-detail">of {totalSets} {totalSets === 1 ? 'set' : 'sets'}</p>
      </div>
      <section className="camera-session__metric camera-session__target-card" aria-label={label}>
        <p className="camera-session__target-label">{label}</p>
        <p className="camera-session__target-value">{progress}</p>
        {target && <p className="camera-session__target-detail">{target}</p>}
        {status && <p className="camera-session__target-detail">{status}</p>}
        <div className="camera-session__progress-track" aria-hidden="true">
          <span style={{ width: percent + '%' }} />
        </div>
      </section>
    </>
  );
}

export function CameraFeedbackPanel({ paused, children }) {
  return (
    <section className="camera-session__insight-card camera-session__live-feedback" aria-label="Live feedback">
      <p className="camera-session__target-label">Live feedback</p>
      {paused ? <p className="camera-session__coaching-note">Coaching paused</p> : children}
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
