import React from 'react';

export default function CameraSessionAction({ isComplete, onEnd }) {
  if (isComplete) {
    return <span className="camera-session__saving">Preparing summary…</span>;
  }

  return (
    <button className="camera-session__end-button" type="button" aria-label="End and review results" onClick={onEnd}>
      <i className="fa-solid fa-stop" aria-hidden="true" />
      <span>End and review results</span>
    </button>
  );
}
