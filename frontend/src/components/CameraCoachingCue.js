import React from 'react';

export default function CameraCoachingCue({ feedback, detail, tone = 'neutral' }) {
  return (
    <div className={'camera-session__feedback camera-session__feedback--' + tone}>
      <strong>{feedback}</strong>
      {detail && <small>{detail}</small>}
    </div>
  );
}

