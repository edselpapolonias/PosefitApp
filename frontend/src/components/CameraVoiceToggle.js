import React, { useLayoutEffect, useState } from 'react';

function readMuted(key) {
  if (!key) return false;
  try {
    return window.sessionStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
}

export default function CameraVoiceToggle({ started, workoutSessionId, mutedRef }) {
  const key = workoutSessionId ? 'posefit.cameraVoiceMuted.' + workoutSessionId : null;
  const [preference, setPreference] = useState(() => ({ key, muted: readMuted(key) }));
  const muted = preference.key === key ? preference.muted : readMuted(key);

  // The camera callbacks read the preference from this ref between renders.
  useLayoutEffect(() => {
    mutedRef.current = muted;
  }, [muted, mutedRef]);

  const toggleVoice = () => {
    const nextMuted = !mutedRef.current;
    mutedRef.current = nextMuted;
    setPreference({ key, muted: nextMuted });
    if (nextMuted) window.speechSynthesis?.cancel();

    if (key) {
      try {
        window.sessionStorage.setItem(key, String(nextMuted));
      } catch {
        // The control still works for this set when browser storage is unavailable.
      }
    }
  };

  if (!started) return null;

  return (
    <button
      className={'camera-session__voice' + (muted ? ' camera-session__voice--muted' : '')}
      type="button"
      aria-label="Voice coaching"
      aria-pressed={!muted}
      onClick={toggleVoice}
    >
      <i className={'fa-solid ' + (muted ? 'fa-volume-xmark' : 'fa-volume-high')} aria-hidden="true" />
      <span>Voice coaching {muted ? 'off' : 'on'}</span>
    </button>
  );
}
