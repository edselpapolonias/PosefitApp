import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Navbar from '../../components/Navbar';
import { fetchSessionCoachFeedback } from '../../services/aiCoachService';
import { saveSessionAndGetComparison } from '../../services/sessionHistoryService';
import {
  createSessionResult,
  readLatestSessionResult,
  readSessionFeedback,
  saveLatestSessionResult,
  updateStoredSessionFeedback,
} from '../../services/summaryService';
import { formatTime } from '../../utils/formatters';
import {
  finishWorkoutDay,
  recordWorkoutSetResult,
  workoutProgress,
} from '../../services/workoutDaySessionService';
import './SessionSummaryPage.css';
import '../../components/SetBreakdownTable.css';

function resolveSessionResult(incomingResult) {
  const storedResult = readLatestSessionResult();
  if (!incomingResult) return storedResult;

  const normalizedIncoming = createSessionResult(incomingResult);
  const cachedFeedback = readSessionFeedback(normalizedIncoming.id);
  if (
    !normalizedIncoming.feedback
    && (cachedFeedback || (storedResult?.id === normalizedIncoming.id && storedResult.feedback))
  ) {
    return {
      ...normalizedIncoming,
      feedback: cachedFeedback || storedResult.feedback,
    };
  }
  return normalizedIncoming;
}

function formatCompletedDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return { date: 'Today', time: '' };
  return {
    date: new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(date),
    time: new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      minute: '2-digit',
    }).format(date),
  };
}

function resultLabel(accuracy) {
  if (accuracy >= 80) return { label: 'Good', tone: 'good' };
  if (accuracy >= 60) return { label: 'Fair', tone: 'fair' };
  return { label: 'Needs Work', tone: 'needs-work' };
}

function SummaryMetric({ icon, value, label, detail, secondaryDetail, tone = '' }) {
  return (
    <div className={`summary-metric${tone ? ` summary-metric--${tone}` : ''}`}>
      <span className="summary-metric__icon" aria-hidden="true">
        <i className={`fa-solid ${icon}`} />
      </span>
      <div className="summary-metric__content">
        <strong>{value}</strong>
        <span>{label}</span>
        {detail && <small>{detail}</small>}
        {secondaryDetail && <small className="summary-metric__secondary">{secondaryDetail}</small>}
      </div>
    </div>
  );
}

function comparisonValue(value, suffix = '') {
  return value === null || value === undefined ? '—' : `${value}${suffix}`;
}

function comparisonRatio(completed, target, formatter = (value) => value) {
  if (completed === null || completed === undefined) return '—';
  const completedValue = formatter(completed);
  return target === null || target === undefined
    ? String(completedValue)
    : `${completedValue} / ${formatter(target)}`;
}

function comparisonRepTarget(snapshot) {
  const reps = snapshot?.target?.repsPerSet;
  return reps === null || reps === undefined ? '—' : `${reps}${snapshot.target.perLeg ? ' each leg' : ''}`;
}

function ProgressComparisonCard({ comparison, loading, exerciseName }) {
  const difference = Number(comparison?.differencePercentagePoints || 0);
  const magnitude = Math.abs(difference);
  const status = comparison?.status || '';
  const differenceLabel = status === 'no_change'
    ? 'No change'
    : `${magnitude} percentage ${magnitude === 1 ? 'point' : 'points'}`;
  const current = comparison?.current;
  const previous = comparison?.previous;
  const isTimeBased = current?.metricType === 'time';
  const comparisonRows = current && previous
    ? isTimeBased
      ? [
          { label: 'Form Accuracy', current: comparisonValue(current.accuracy, '%'), previous: comparisonValue(previous.accuracy, '%') },
          { label: 'Target Hold', current: comparisonValue(current.target?.holdSecondsPerSet, ' sec'), previous: comparisonValue(previous.target?.holdSecondsPerSet, ' sec') },
          { label: 'Target Sets', current: comparisonValue(current.target?.sets), previous: comparisonValue(previous.target?.sets) },
          { label: 'Actual Hold', current: comparisonRatio(current.completed?.holdTime, current.target?.totalHoldTime, formatTime), previous: comparisonRatio(previous.completed?.holdTime, previous.target?.totalHoldTime, formatTime) },
          { label: 'Completed Sets', current: comparisonRatio(current.completed?.sets, current.target?.sets), previous: comparisonRatio(previous.completed?.sets, previous.target?.sets) },
        ]
      : [
          { label: 'Form Accuracy', current: comparisonValue(current.accuracy, '%'), previous: comparisonValue(previous.accuracy, '%') },
          { label: 'Target Reps', current: comparisonRepTarget(current), previous: comparisonRepTarget(previous) },
          { label: 'Target Sets', current: comparisonValue(current.target?.sets), previous: comparisonValue(previous.target?.sets) },
          { label: 'Completed Reps', current: comparisonRatio(current.completed?.reps, current.target?.totalReps), previous: comparisonRatio(previous.completed?.reps, previous.target?.totalReps) },
          { label: 'Completed Sets', current: comparisonRatio(current.completed?.sets, current.target?.sets), previous: comparisonRatio(previous.completed?.sets, previous.target?.sets) },
        ]
    : [];

  return (
    <section className="session-summary-card session-progress">
      <h2><i className="fa-solid fa-chart-line" aria-hidden="true" />Progress Comparison</h2>

      {loading ? (
        <div className="session-progress__state session-progress__loading">
          <span aria-hidden="true" />
          <p>Comparing with your previous {exerciseName} session...</p>
        </div>
      ) : !comparison ? (
        <div className="session-progress__state session-progress__error">
          <i className="fa-solid fa-circle-info" aria-hidden="true" />
          <p>Progress comparison is currently unavailable.</p>
        </div>
      ) : !comparison.hasPrevious ? (
        <div className="session-progress__first">
          <span aria-hidden="true"><i className="fa-solid fa-flag-checkered" /></span>
          <div>
            <strong>{comparison.title}</strong>
            <p>{comparison.message}</p>
          </div>
        </div>
      ) : (
        <div className="session-progress__content">
          <p className="session-progress__subtitle">{comparison.title}</p>
          <div className="session-progress__matrix" role="table" aria-label={`${exerciseName} session comparison`}>
            <div className="session-progress__matrix-row session-progress__matrix-header" role="row">
              <span role="columnheader">Metric</span>
              <span role="columnheader">Current</span>
              <span role="columnheader">Previous</span>
            </div>
            {comparisonRows.map((row) => (
              <div className="session-progress__matrix-row" role="row" key={row.label}>
                <span role="rowheader">{row.label}</span>
                <strong role="cell">{row.current}</strong>
                <strong role="cell">{row.previous}</strong>
              </div>
            ))}
          </div>
          <span className={`session-progress__configuration session-progress__configuration--${comparison.configurationStatus || 'configuration_unavailable'}`}>
            {comparison.configurationLabel || 'Workout Configuration Unavailable'}
          </span>
          <div
            className={`session-progress__difference session-progress__difference--${status}`}
            aria-label={status === 'no_change' ? 'No change' : `${status} by ${differenceLabel}`}
          >
            <span aria-hidden="true">
              <i className={`fa-solid ${status === 'no_change' ? 'fa-minus' : difference > 0 ? 'fa-arrow-up' : 'fa-arrow-down'}`} />
            </span>
            <strong>{differenceLabel}</strong>
          </div>
          <p className="session-progress__message">{comparison.message}</p>
        </div>
      )}
    </section>
  );
}

function SessionSaveNotice({ status, historySessionId, completed, isPlanSet, onRetry }) {
  const messageRef = useRef(null);
  const inHistory = status === 'saved' && completed && !isPlanSet;
  const isSaving = status === 'saving';
  const failed = status === 'error';
  let title;
  let detail;

  if (isSaving) {
    title = 'Saving session…';
  } else if (failed) {
    title = 'Save couldn’t be confirmed';
    detail = 'Your results are still available here. Retry to confirm the save.';
  } else if (!completed) {
    title = 'Partial session saved';
    detail = 'History lists completed sessions.';
  } else if (isPlanSet) {
    title = 'Set saved';
    detail = 'Plan sets appear in History after you finish the workout.';
  } else {
    title = 'Saved to History';
  }

  return (
    <section className={`session-save-notice session-save-notice--${status}`} aria-label="Session save">
      <div className="session-save-notice__message" role="status" ref={messageRef} tabIndex={-1}>
        <i className={`fa-solid ${isSaving ? 'fa-clock' : failed ? 'fa-circle-exclamation' : 'fa-circle-check'}`} aria-hidden="true" />
        <div>
          <strong>{title}</strong>
          {detail && <p>{detail}</p>}
        </div>
      </div>
      {failed && <button type="button" onClick={() => { messageRef.current?.focus(); onRetry(); }}>Retry save</button>}
      {inHistory && <Link to={`/history/session/${encodeURIComponent(historySessionId)}`}>View in History</Link>}
    </section>
  );
}

export default function SessionSummaryPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const incomingResult = location.state?.sessionResult;
  const incomingComparison = location.state?.comparison;
  const [sessionResult, setSessionResult] = useState(() => resolveSessionResult(incomingResult));
  const [generatedFeedback, setGeneratedFeedback] = useState(null);
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [feedbackError, setFeedbackError] = useState('');
  const [historySave, setHistorySave] = useState(null);
  const [saveAttempt, setSaveAttempt] = useState(0);
  const [workoutOutcome, setWorkoutOutcome] = useState(null);
  const [workoutActionError, setWorkoutActionError] = useState('');
  const [finishingWorkout, setFinishingWorkout] = useState(false);
  const recordedWorkoutResultRef = useRef(null);
  const currentSave = historySave?.resultId === sessionResult?.id ? historySave : null;
  const newFeedback = generatedFeedback?.resultId === sessionResult?.id ? generatedFeedback?.feedback : null;
  const sessionFeedback = sessionResult?.feedback || newFeedback;
  const needsFeedbackSync = currentSave?.status === 'saved' && !currentSave.includedFeedback && Boolean(newFeedback);

  useEffect(() => {
    if (!incomingResult) return;
    const resolvedResult = resolveSessionResult(incomingResult);
    saveLatestSessionResult(resolvedResult);
    setSessionResult((current) => current?.id === resolvedResult.id ? current : resolvedResult);
  }, [incomingResult]);

  useEffect(() => {
    if (!sessionResult?.id) return;

    let active = true;
    const feedback = sessionResult.feedback || readSessionFeedback(sessionResult.id);
    const payload = feedback ? { ...sessionResult, feedback } : sessionResult;
    saveSessionAndGetComparison(payload)
      .then(({ sessionId, comparison }) => {
        if (active) setHistorySave({ resultId: sessionResult.id, status: 'saved', sessionId, comparison, includedFeedback: Boolean(feedback) });
      })
      .catch(() => {
        if (active) setHistorySave({ resultId: sessionResult.id, status: 'error' });
      });

    return () => {
      active = false;
    };
  }, [sessionResult, saveAttempt]);

  useEffect(() => {
    if (needsFeedbackSync) {
      // The History entry is confirmed. Late coach feedback updates that same entry.
      saveSessionAndGetComparison({ ...sessionResult, feedback: newFeedback }).catch(() => {});
    }
  }, [needsFeedbackSync, sessionResult, newFeedback]);

  useEffect(() => {
    if (!sessionResult || sessionResult.feedback) return;

    let active = true;
    setFeedbackLoading(true);
    setFeedbackError('');

    fetchSessionCoachFeedback(sessionResult)
      .then((feedback) => {
        if (!active || !feedback) return;
        setGeneratedFeedback({ resultId: sessionResult.id, feedback });
        updateStoredSessionFeedback(sessionResult.id, feedback);
      })
      .catch(() => {
        if (!active) return;
        setFeedbackError('Your session was completed successfully. AI generated form feedback is currently unavailable.');
      })
      .finally(() => {
        if (active) setFeedbackLoading(false);
      });

    return () => {
      active = false;
    };
  }, [sessionResult]);

  useEffect(() => {
    if (!sessionResult?.workoutContext) return;
    if (recordedWorkoutResultRef.current === sessionResult.id) return;
    recordedWorkoutResultRef.current = sessionResult.id;
    setWorkoutOutcome(recordWorkoutSetResult(sessionResult));
  }, [sessionResult]);

  if (!sessionResult) {
    return (
      <div className="session-summary-page">
        <Navbar activeItem="Exercises" />
        <main className="session-summary-empty">
          <span><i className="fa-solid fa-chart-simple" aria-hidden="true" /></span>
          <h1>No session summary available</h1>
          <p>Complete an exercise session to view its results here.</p>
          <button type="button" onClick={() => navigate('/exercises')}>Choose an Exercise</button>
        </main>
      </div>
    );
  }

  const isTimeBased = sessionResult.metricType === 'time';
  const workoutContext = sessionResult.workoutContext;
  const exerciseId = sessionResult.exercise.id;
  const exerciseName = sessionResult.exercise.name;
  const completed = sessionResult.status === 'completed';
  const summaryTitle = workoutContext
    ? `${exerciseName} set ${completed ? 'complete' : 'ended'}`
    : `${exerciseName} session ${completed ? 'summary' : 'ended'}`;
  const completedAt = formatCompletedDate(sessionResult.completedAt);
  const totalSetsGoal = workoutContext?.totalSets || sessionResult.config?.totalSets || sessionResult.setResults.length || sessionResult.setsCompleted;
  const isPerLeg = Boolean(workoutContext?.target?.perLeg || sessionResult.config?.perLeg);
  const repsGoal = sessionResult.config?.repsPerSet
    ? (workoutContext ? sessionResult.config.repsPerSet : totalSetsGoal * sessionResult.config.repsPerSet)
    : null;
  const holdGoal = sessionResult.config?.holdSecondsPerSet || sessionResult.config?.holdTime || null;
  const overallResult = resultLabel(sessionResult.accuracy);
  const completedSetNumber = workoutContext?.currentSet || sessionResult.setsCompleted;
  const planProgress = workoutProgress(workoutOutcome?.session);
  const nextContext = workoutOutcome?.next?.workoutContext;

  const continueWorkout = async () => {
    setWorkoutActionError('');
    if (workoutOutcome?.complete) {
      setFinishingWorkout(true);
      try {
        await workoutOutcome.syncPromise;
        const { session } = await finishWorkoutDay(workoutContext.workoutSessionId);
        navigate(session.detailsRoute || workoutContext.detailsRoute || '/workout-plans', { replace: true });
      } catch (failure) {
        setWorkoutActionError(failure.response?.data?.error || failure.message || 'Unable to finish this workout. Please try again.');
        setFinishingWorkout(false);
      }
      return;
    }
    if (workoutOutcome?.next) {
      navigate(
        { pathname: workoutOutcome.next.pathname, search: workoutOutcome.next.search },
        { state: workoutOutcome.next.state },
      );
    }
  };

  const metrics = isTimeBased
    ? [
        {
          icon: 'fa-stopwatch',
          value: formatTime(sessionResult.totalHoldTime),
          label: 'Total Hold Time',
          detail: holdGoal ? `Goal: ${formatTime(holdGoal * (workoutContext ? 1 : totalSetsGoal))}` : 'Recorded hold time',
        },
        {
          icon: 'fa-clock',
          value: formatTime(sessionResult.duration),
          label: 'Session Duration',
          detail: 'Total workout time',
        },
        {
          icon: 'fa-layer-group',
          value: workoutContext ? `${completedSetNumber} / ${totalSetsGoal}` : `${sessionResult.setsCompleted} / ${totalSetsGoal || sessionResult.setsCompleted}`,
          label: workoutContext ? 'Plan Set' : 'Sets Completed',
          detail: workoutContext ? `Round ${workoutContext.currentRound}` : totalSetsGoal ? `Goal: ${totalSetsGoal} sets` : null,
        },
        {
          icon: 'fa-bullseye',
          value: `${sessionResult.accuracy}%`,
          label: 'Form Accuracy',
          detail: overallResult.label,
          tone: overallResult.tone,
        },
      ]
    : [
        {
          icon: 'fa-rotate',
          value: sessionResult.totalReps,
          label: 'Total Reps',
          detail: repsGoal ? `Goal: ${repsGoal} reps${isPerLeg ? ' each leg' : ''}` : null,
          secondaryDetail: `${sessionResult.correctReps} correct / ${sessionResult.incorrectReps} incorrect`,
        },
        {
          icon: 'fa-clock',
          value: formatTime(sessionResult.duration),
          label: 'Total Time',
          detail: 'Session duration',
        },
        {
          icon: 'fa-layer-group',
          value: workoutContext ? `${completedSetNumber} / ${totalSetsGoal}` : `${sessionResult.setsCompleted} / ${totalSetsGoal || sessionResult.setsCompleted}`,
          label: workoutContext ? 'Plan Set' : 'Sets Completed',
          detail: workoutContext ? `Round ${workoutContext.currentRound}` : totalSetsGoal ? `Goal: ${totalSetsGoal} sets` : null,
        },
        {
          icon: 'fa-bullseye',
          value: `${sessionResult.accuracy}%`,
          label: 'Form Accuracy',
          detail: overallResult.label,
          tone: overallResult.tone,
        },
      ];

  return (
    <div className="session-summary-page">
      <Navbar activeItem={workoutContext ? 'Workout Plans' : 'Exercises'} />
      <main className="session-summary">
        <nav className="session-summary__breadcrumb" aria-label="Breadcrumb">
          <button type="button" onClick={() => navigate(workoutContext?.detailsRoute || '/exercises')}>
            <i className="fa-solid fa-arrow-left" aria-hidden="true" />
            {workoutContext ? workoutContext.planName : 'Exercises'}
          </button>
          <i className="fa-solid fa-chevron-right" aria-hidden="true" />
          <button type="button" onClick={() => navigate(`/exercises/${exerciseId}`)}>{exerciseName}</button>
          <i className="fa-solid fa-chevron-right" aria-hidden="true" />
          <span>Summary</span>
        </nav>

        <header className="session-summary__heading">
          <h1>{summaryTitle}</h1>
          <div className="session-summary__date">
            <span><i className="fa-regular fa-calendar" aria-hidden="true" />{completedAt.date}</span>
            {completedAt.time && <span><i className="fa-regular fa-clock" aria-hidden="true" />{completedAt.time}</span>}
          </div>
        </header>

        <SessionSaveNotice
          status={currentSave?.status || 'saving'}
          historySessionId={currentSave?.sessionId}
          completed={completed}
          isPlanSet={Boolean(workoutContext)}
          onRetry={() => {
            setHistorySave(null);
            setSaveAttempt((attempt) => attempt + 1);
          }}
        />

        {workoutContext && (
          <section className="session-summary__plan-context" aria-label="Workout plan set">
            <div>
              <span>{workoutContext.planName}</span>
              <strong>Week {workoutContext.week} · {workoutContext.workoutLabel || workoutContext.workoutDay}</strong>
            </div>
            <div>
              <strong>{exerciseName} · Set {workoutContext.currentSet} of {workoutContext.totalSets} · Round {workoutContext.currentRound}</strong>
            </div>
          </section>
        )}

        <section className="session-summary__top">
          <section className="session-summary-card session-overview">
            <h2>Performance Overview</h2>
            <div className="session-overview__metrics">
              {metrics.map((metric) => <SummaryMetric key={metric.label} {...metric} />)}
            </div>
          </section>
        </section>

        <div className="session-summary__middle">
          <section className="session-breakdown">
            <h2>Set Breakdown</h2>
            {sessionResult.setResults.length > 0 ? (
              <div className="session-breakdown__scroll">
                <table className="set-breakdown-table" aria-label="Set breakdown">
                  <thead>
                    <tr>
                      <th scope="col">Set</th>
                      <th scope="col" className="set-breakdown-table__value">{isTimeBased ? 'Hold Time (Goal)' : 'Reps (Goal)'}</th>
                      {!isTimeBased && <th scope="col" className="set-breakdown-table__value">Invalid</th>}
                      <th scope="col" className="set-breakdown-table__value">Accuracy</th>
                      <th scope="col">Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessionResult.setResults.map((set, index) => {
                      const attempts = (set.goodReps || 0) + (set.badReps || 0);
                      const setAccuracy = Number.isFinite(Number(set.accuracy))
                        ? Math.round(Number(set.accuracy))
                        : attempts > 0
                          ? Math.round(((set.goodReps || 0) / attempts) * 100)
                          : sessionResult.accuracy;
                      const setResult = resultLabel(setAccuracy);
                      const achieved = isTimeBased
                        ? formatTime(set.holdTime ?? set.duration)
                        : isPerLeg
                          ? `${set.perLegReps?.left ?? sessionResult.analysis?.perLegCounts?.left ?? 0} left / ${set.perLegReps?.right ?? sessionResult.analysis?.perLegCounts?.right ?? 0} right`
                          : (set.completedReps ?? set.goodReps ?? 0);
                      const goal = isTimeBased ? holdGoal : sessionResult.config?.repsPerSet;
                      return (
                        <tr key={set.setNum || index}>
                          <td className="set-breakdown-table__set">{workoutContext ? workoutContext.currentSet : set.setNum || index + 1}</td>
                          <td className="set-breakdown-table__value">{achieved}{goal ? isPerLeg ? ` (Goal: ${goal} each)` : ` / ${isTimeBased ? formatTime(goal) : goal}` : ''}</td>
                          {!isTimeBased && <td className="set-breakdown-table__value">{set.badReps || 0}</td>}
                          <td className={`set-breakdown-table__value session-breakdown__accuracy session-breakdown__accuracy--${setResult.tone}`}>{setAccuracy}%</td>
                          <td><span className={`set-breakdown-table__result session-breakdown__result session-breakdown__result--${setResult.tone}`}>{setResult.label}</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="session-breakdown__empty">No set data was recorded for this session.</p>
            )}
          </section>
        </div>

        <div className="session-summary__lower-grid">
          <section className="session-summary-card session-feedback">
            <h2><i className="fa-solid fa-message" aria-hidden="true" />Form Feedback</h2>
            <div className="session-feedback__panel">
              <span className="session-feedback__robot" aria-hidden="true"><i className="fa-solid fa-clipboard-check" /></span>
              <div className="session-feedback__body">
                {feedbackLoading ? (
                  <div className="session-feedback__loading">
                    <span />
                    <p>Generating your form feedback...</p>
                  </div>
                ) : sessionFeedback ? (
                  <p className="session-feedback__paragraph">{sessionFeedback.feedbackParagraph}</p>
                ) : (
                  <div className="session-feedback__unavailable">
                    <i className="fa-solid fa-circle-info" aria-hidden="true" />
                    <p>{feedbackError || 'Your session was completed successfully. AI generated form feedback is currently unavailable.'}</p>
                  </div>
                )}

                {sessionResult.formIssues.length ? sessionResult.formIssues.map((issue) => (
                  <div className="session-feedback__issue" key={issue.issueId}>
                    <strong>{issue.label}</strong>
                    <p>{sessionFeedback?.issueFeedback?.find((item) => item.issueId === issue.issueId)?.advice || issue.advice}</p>
                    <p><span>{issue.count} {issue.count === 1 ? 'occurrence' : 'occurrences'}</span></p>
                  </div>
                )) : (
                  <div className="session-feedback__issue">
                    <p>Great form! No significant form issues were detected during this session.</p>
                  </div>
                )}
              </div>
            </div>
          </section>

          <ProgressComparisonCard
            comparison={currentSave?.comparison || incomingComparison}
            loading={!currentSave && !incomingComparison}
            exerciseName={exerciseName}
          />
        </div>

        {workoutContext && workoutOutcome && (
          <section className="session-summary-card session-summary__workout-progress">
            <div className="session-summary__workout-progress-heading">
              <div><span>Workout Progress</span><h2>{workoutOutcome.complete ? 'All sets completed' : `Up next: ${nextContext?.currentExercise ? workoutOutcome.session.exercises[nextContext.currentExerciseIndex].name : exerciseName}`}</h2></div>
              {!workoutOutcome.complete && nextContext && <strong>{nextContext.target.metricType === 'time' ? `${nextContext.target.duration} sec` : `${nextContext.target.reps} reps${nextContext.target.perLeg ? ' each leg' : ''}`}</strong>}
            </div>
            <div className="session-summary__workout-exercises">
              {planProgress.map((item) => <div key={item.exerciseId} className={item.completedSets === item.setsRequired ? 'is-complete' : ''}>
                <i className={`fa-solid ${item.completedSets === item.setsRequired ? 'fa-circle-check' : 'fa-circle'}`} aria-hidden="true" />
                <span>{item.name}</span><strong>{item.completedSets}/{item.setsRequired}</strong>
              </div>)}
            </div>
            {workoutActionError && <p className="session-summary__workout-error" role="alert">{workoutActionError}</p>}
            <button className="session-summary__next-button" type="button" disabled={finishingWorkout} onClick={continueWorkout}>
              {finishingWorkout ? 'Finishing Workout…' : workoutOutcome.complete ? 'Finish Workout' : `${completed ? 'Next Exercise' : 'Resume Set'}: ${workoutOutcome.session.exercises[nextContext.currentExerciseIndex].name}`}
              <i className={`fa-solid ${workoutOutcome.complete ? 'fa-flag-checkered' : 'fa-arrow-right'}`} aria-hidden="true" />
            </button>
          </section>
        )}

        {!workoutContext && <button className="session-summary__dashboard-button" type="button" onClick={() => navigate('/dashboard')}>
          Back to Dashboard
          <i className="fa-solid fa-arrow-right" aria-hidden="true" />
        </button>}

      </main>
    </div>
  );
}
