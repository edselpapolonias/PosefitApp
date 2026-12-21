import React, { useId, useRef, useState } from 'react';
import ExerciseDemoModal from './ExerciseDemoModal';
import { exerciseDemonstrations } from '../exercises/demonstrationVideos';
import { formIssueCoaching, groupOpposingCoaching, isRetiredFormIssue } from '../services/formIssues';
import { GEMINI_COACHING_VERSION, hasEvaluatedMovement } from '../services/summaryService';
import './SessionCoaching.css';

const defaultCue = 'Review the exercise instructions before your next session.';

function emptyCoaching(session) {
  const evaluated = hasEvaluatedMovement(session);
  const zeroEvaluated = session.metricType === 'time'
    ? session.analysis?.evaluatedSeconds === 0
    : session.correctReps === 0 && session.incorrectReps === 0;
  const noMovement = zeroEvaluated
    ? 'PoseFit didn’t evaluate any movement in this session.'
    : 'This session has no recorded movement evaluation.';
  if (session.status === 'ended') {
    return { title: 'Session ended early', detail: evaluated ? 'This session has no specific form cue to review.' : noMovement, showGuide: true };
  }

  if (!evaluated) {
    return { title: 'Not enough form data', detail: noMovement, showGuide: true };
  }

  const issuesRecorded = session.analysis?.formIssuesRecorded === true
    && Array.isArray(session.formIssues) && session.formIssues.length === 0;
  if (!issuesRecorded) {
    return { title: 'Form feedback unavailable', detail: 'The saved results don’t include confirmed form-check details.', showGuide: true };
  }

  if (session.incorrectReps > 0 || (session.accuracy != null && session.accuracy < 100)) {
    return { title: 'No specific form cue recorded', detail: 'Review the movement before your next session.', showGuide: true };
  }

  return { title: 'No form issues flagged', detail: 'PoseFit recorded no specific form flags for the movement it evaluated.' };
}

function countLabel(count, unit) {
  return count > 0 ? `${count} ${unit}${Number(count) === 1 ? '' : 's'}` : '';
}

const repAttemptExercises = new Set(['push-up', 'lunge', 'leg-raise']);

function issueCount(issue, session, exerciseId) {
  if (issue.cameraSetup) return countLabel(issue.count, 'tracking interruption');
  if (session.metricType === 'time' && exerciseId === 'plank') return countLabel(issue.count, 'hold episode');
  return countLabel(issue.count, repAttemptExercises.has(exerciseId) ? 'flagged attempt' : 'form flag');
}

function IssueEvidence({ issue }) {
  return (
    <div className="session-coaching__issue-heading">
      <strong>{issue.label || issue.type}</strong>
      {issue.countLabel && <span className="session-coaching__count">{issue.countLabel}</span>}
    </div>
  );
}

function Observations({ issues }) {
  return <ul>{issues.map((issue) => <li key={issue.issueId || issue.label || issue.type}><IssueEvidence issue={issue} /></li>)}</ul>;
}

function IssueNotes({ issues }) {
  return (
    <ul>{issues.map((issue) => (
      <li key={issue.issueId || issue.label || issue.type}>
        <IssueEvidence issue={issue} />
        <p>{issue.generatedAdvice || issue.cue || defaultCue}</p>
        {issue.observations && <Observations issues={issue.observations} />}
      </li>
    ))}</ul>
  );
}

export default function SessionCoaching({ session, feedback = session.feedback, status = null, syncStatus, onRetrySync, onRefreshCoaching, className, focusFirst = false }) {
  const headingId = useId();
  const notesToggle = useRef(null);
  const [showDemonstration, setShowDemonstration] = useState(false);
  const exerciseId = typeof session.exercise === 'string' ? session.exercise : session.exercise?.id;
  const exerciseName = session.exerciseName || session.exercise?.name;
  const demonstration = exerciseDemonstrations.get(exerciseId);
  const issues = (Array.isArray(session.formIssues) ? session.formIssues : [])
    .filter((issue) => (issue?.label || issue?.type) && !isRetiredFormIssue(exerciseId, issue))
    .sort((a, b) => (Number(b.count) || 0) - (Number(a.count) || 0));
  const formIssues = [];
  const cameraIssues = [];
  for (const issue of issues) {
    const coaching = formIssueCoaching(exerciseId, issue);
    const item = { ...issue, ...coaching };
    item.countLabel = issueCount(item, session, exerciseId);
    (item.cameraSetup ? cameraIssues : formIssues).push(item);
  }
  const [focus, ...otherIssues] = groupOpposingCoaching(exerciseId, formIssues);
  const empty = issues.length ? null : emptyCoaching(session);
  const watchDemonstration = demonstration && (
    <button type="button" className="session-coaching__demonstration" aria-haspopup="dialog" onClick={() => setShowDemonstration(true)}>
      <i className="fa-solid fa-play" aria-hidden="true" />
      <span>{exerciseName ? `Watch ${exerciseName} demonstration` : 'Watch demonstration'}</span>
    </button>
  );

  const details = feedback?.source !== 'detector_fallback' && Array.isArray(feedback?.issueFeedback)
    ? feedback.issueFeedback : [];
  const adviceFor = (issue) => {
    if (!issue.issueId) return '';
    const advice = details.find((item) => item?.issueId === issue.issueId)?.advice;
    if (typeof advice !== 'string') return '';
    const text = advice.trim();
    return text === (issue.cue || defaultCue) ? '' : text;
  };
  const hasGeminiFeedback = feedback?.source === 'gemini';
  const takeaway = hasGeminiFeedback && feedback.coachingVersion >= GEMINI_COACHING_VERSION
    ? feedback.feedbackParagraph
    : '';
  const canRefresh = hasGeminiFeedback && !takeaway && onRefreshCoaching && focus;
  const cue = focus?.cue || defaultCue;
  const moreAdvice = focus ? adviceFor(focus) : '';
  const moreIssues = otherIssues.map((issue) => ({ ...issue, generatedAdvice: adviceFor(issue) }));
  const noteCount = Number(Boolean(moreAdvice)) + moreIssues.filter((issue) => issue.generatedAdvice).length;
  const noteCountLabel = countLabel(noteCount, status === 'ready' ? 'new coaching note' : 'coaching note');
  let statusMessage = {
    loading: 'Checking for additional coaching…',
    refreshing: 'Updating Gemini coaching…',
    'refresh-error': 'Gemini could not update the coaching. The saved notes are still available.',
    unavailable: 'Additional coaching is unavailable. Your recorded cue is above.',
    ready: takeaway ? 'Gemini coaching is ready.' : noteCount ? 'Additional coaching is available in More form notes.' : 'Coaching check complete.',
  }[status];
  const showSync = Boolean((noteCount > 0 || takeaway) && syncStatus);
  if (showSync) {
    statusMessage = syncStatus === 'error'
      ? 'Your coaching is available here. The update to History couldn’t be confirmed.'
      : 'Additional coaching is available. Saving the notes to History…';
  }

  const geminiCoaching = (takeaway || canRefresh) && (
    <div className="session-coaching__gemini">
      <h3>Gemini coaching</h3>
      {takeaway && <p>{takeaway}</p>}
      {canRefresh && (
        <button type="button" className="session-coaching__retry" onClick={onRefreshCoaching} disabled={status === 'refreshing'}>
          Refresh Gemini coaching
        </button>
      )}
    </div>
  );

  return (
    <section className={`session-coaching ${className}`} aria-labelledby={headingId}>
      <h2 id={headingId}><i className="fa-solid fa-message" aria-hidden="true" />Session Feedback</h2>
      <div className="session-coaching__content">
        {!focusFirst && geminiCoaching}

        {empty && (
          <div className="session-coaching__empty">
            <h3>{empty.title}</h3>
            <p>{empty.detail}</p>
            {empty.showGuide && watchDemonstration}
          </div>
        )}

        {focus && (
          <div className="session-coaching__focus">
            <div className="session-coaching__cue-row">
              <div className="session-coaching__cue-copy">
                <h3 className="session-coaching__focus-heading">Next-session focus</h3>
                <p className="session-coaching__cue">{cue}</p>
                <IssueEvidence issue={focus} />
              </div>
              {watchDemonstration}
            </div>
          </div>
        )}

        {focusFirst && geminiCoaching}

        {focus && (
          <>
            {(moreIssues.length > 0 || moreAdvice || focus.observations) && (
              <details className="session-coaching__more">
                <summary ref={notesToggle}>More form notes{noteCountLabel && <span className="session-coaching__note-count">{noteCountLabel}</span>}</summary>
                {moreAdvice && <p>{moreAdvice}</p>}
                {focus.observations && <Observations issues={focus.observations} />}
                {moreIssues.length > 0 && <IssueNotes issues={moreIssues} />}
              </details>
            )}
            {status !== null && (
              <p className={status === 'ready' && !showSync ? 'sr-only' : 'session-coaching__status'} role="status">{statusMessage}</p>
            )}
            {showSync && syncStatus === 'error' && (
              <button type="button" className="session-coaching__retry" onClick={() => {
                notesToggle.current?.focus();
                onRetrySync();
              }}>Retry saving coaching notes</button>
            )}
          </>
        )}

        {cameraIssues.length > 0 && (
          <div className="session-coaching__camera">
            <h3>Camera setup</h3>
            <IssueNotes issues={cameraIssues} />
          </div>
        )}
      </div>
      {showDemonstration && demonstration && (
        <ExerciseDemoModal
          layout="summary"
          exerciseName={exerciseName || 'Exercise'}
          {...demonstration}
          focusLabel={focus?.label || focus?.type}
          focusCue={focus ? cue : undefined}
          onClose={() => setShowDemonstration(false)}
        />
      )}
    </section>
  );
}
