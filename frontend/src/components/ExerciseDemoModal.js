import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatTime } from '../utils/formatters';
import './ExerciseDemoModal.css';

function playVideo(video) {
  video.play()?.catch(() => {
    // The Play button is still available if the browser blocks autoplay.
  });
}

export default function ExerciseDemoModal({ exerciseName, videoSrc, description, focusLabel, focusCue, layout, onClose }) {
  const dialogRef = useRef(null);
  const videoRef = useRef(null);
  const closeRef = useRef(null);
  const retryRef = useRef(null);
  const titleId = useId();
  const cueId = `${titleId}-cue`;
  const descriptionId = `${titleId}-movement`;
  const describedBy = [focusCue && cueId, description && descriptionId].filter(Boolean).join(' ');
  const [mediaStatus, setMediaStatus] = useState('loading');
  const [videoRatio, setVideoRatio] = useState(16 / 9);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const ready = mediaStatus === 'ready';
  const elapsedLabel = formatTime(Math.floor(position));
  const durationLabel = formatTime(Math.floor(duration));

  useEffect(() => {
    const dialog = dialogRef.current;
    const video = videoRef.current;
    const close = closeRef.current;
    const trigger = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    close.focus();
    video.defaultMuted = true;
    video.muted = true;
    video.volume = 0;
    playVideo(video);
    return () => {
      video.pause();
      video.currentTime = 0;
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);

  useEffect(() => {
    if (mediaStatus === 'error' && !dialogRef.current?.contains(document.activeElement)) {
      retryRef.current?.focus();
    }
  }, [mediaStatus]);

  const togglePlayback = () => {
    const video = videoRef.current;
    if (video.paused) playVideo(video);
    else video.pause();
  };

  const seekTo = (time) => {
    videoRef.current.currentTime = time;
    setPosition(time);
  };

  const replay = () => {
    seekTo(0);
    playVideo(videoRef.current);
  };

  const retry = () => {
    closeRef.current?.focus();
    setMediaStatus('loading');
    setPlaying(false);
    setDuration(0);
    setPosition(0);
    const video = videoRef.current;
    video.load();
    playVideo(video);
  };

  return createPortal(
    <dialog
      ref={dialogRef}
      className={layout === 'summary' ? 'exercise-demo exercise-demo--summary' : 'exercise-demo'}
      style={{ '--demo-video-ratio': videoRatio }}
      aria-labelledby={titleId}
      aria-describedby={describedBy || undefined}
      aria-modal="true"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="exercise-demo__panel">
        <header>
          <h2 id={titleId}>{exerciseName} demonstration</h2>
          <button ref={closeRef} type="button" className="exercise-demo__close" aria-label="Close demonstration video" onClick={onClose}><i className="fa-solid fa-xmark" aria-hidden="true" /></button>
        </header>
        <div className="exercise-demo__body">
          {(focusCue || description) && (
            <div className="exercise-demo__guidance">
              {focusCue && <p id={cueId} className="exercise-demo__cue"><strong>{focusLabel}</strong><span>{focusCue}</span></p>}
              {description && <p id={descriptionId} className="exercise-demo__description"><strong>Movement in words</strong><span>{description}</span></p>}
            </div>
          )}
          <div className="exercise-demo__media">
            <div className="exercise-demo__player">
              <video
                ref={videoRef}
                src={videoSrc}
                aria-label={`${exerciseName} demonstration video`}
                muted autoPlay loop playsInline preload="metadata"
                disablePictureInPicture disableRemotePlayback
                onVolumeChange={(event) => { event.currentTarget.muted = true; if (event.currentTarget.volume !== 0) event.currentTarget.volume = 0; }}
                onLoadedMetadata={(event) => {
                  const { videoWidth, videoHeight } = event.currentTarget;
                  if (videoWidth > 0 && videoHeight > 0) setVideoRatio(videoWidth / videoHeight);
                }}
                onDurationChange={(event) => {
                  const total = event.currentTarget.duration;
                  setDuration(Number.isFinite(total) && total > 0 ? total : 0);
                }}
                onLoadedData={() => setMediaStatus('ready')}
                onPlay={() => setPlaying(true)}
                onPlaying={() => { setMediaStatus('ready'); setPlaying(true); }}
                onPause={() => setPlaying(false)}
                onEnded={() => setPlaying(false)}
                onTimeUpdate={(event) => setPosition(event.currentTarget.currentTime)}
                onError={() => { setMediaStatus('error'); setPlaying(false); }}
              />
              {!ready && (
                <div className="exercise-demo__status">
                  {mediaStatus === 'error' ? (
                    <>
                      <p role="alert">Unable to load the demonstration video.</p>
                      <button ref={retryRef} type="button" className="exercise-demo__retry" onClick={retry}>Retry video</button>
                    </>
                  ) : <p role="status">Loading demonstration…</p>}
                </div>
              )}
            </div>
            {ready && (
              <div className="exercise-demo__controls" role="group" aria-label="Demonstration playback">
                <button className="exercise-demo__playback-button" type="button" onClick={togglePlayback}>
                  <i className={`fa-solid ${playing ? 'fa-pause' : 'fa-play'}`} aria-hidden="true" />
                  {playing ? 'Pause' : 'Play'}
                </button>
                <button className="exercise-demo__playback-button" type="button" onClick={replay}>
                  <i className="fa-solid fa-rotate-left" aria-hidden="true" />Replay
                </button>
                <div className="exercise-demo__timeline">
                  <input
                    type="range"
                    aria-label="Video position"
                    aria-valuetext={`${position.toFixed(1)} of ${duration.toFixed(1)} seconds`}
                    min={0}
                    max={duration || 1}
                    step={0.1}
                    value={Math.min(position, duration)}
                    disabled={!duration}
                    onChange={(event) => seekTo(Number(event.target.value))}
                  />
                  <span aria-hidden="true">{elapsedLabel} / {durationLabel}</span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
