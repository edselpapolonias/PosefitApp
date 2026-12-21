import React, { useEffect, useId, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Navbar from '../../components/Navbar';
import SessionCoaching from '../../components/SessionCoaching';
import useSessionCoaching from '../../hooks/useSessionCoaching';
import { formIssueCoaching, hasTrackingInterruptions, REP_ACCURACY_NOTE, TRACKING_ACCURACY_NOTE } from '../../services/formIssues';
import { confirmCoachingSave, requestSessionCoaching, sessionCoachingOwner, syncSessionCoaching } from '../../services/sessionCoachingService';
import { saveSessionAndGetComparison } from '../../services/sessionHistoryService';
import { clearPendingPlanSummary, pendingPlanSummaries, stagePlanSummary } from '../../services/pendingPlanSummaries';
import {
  createSessionResult,
  hasEvaluatedMovement,
  readLatestSessionResult,
  readSessionFeedback,
  recordedHoldTime,
  recordedRepCount,
  recordedRepTotals,
  recordedSetAccuracy,
  recordedSetHoldTime,
  saveLatestSessionResult,
} from '../../services/summaryService';
import { formatCountedReps, formatTime } from '../../utils/formatters';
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
  const cachedFeedback = readSessionFeedback(normalizedIncoming.id)
    || (storedResult?.id === normalizedIncoming.id && storedResult.feedback);
  if (cachedFeedback && (!normalizedIncoming.feedback
    || (cachedFeedback.coachingVersion || 0) > (normalizedIncoming.feedback.coachingVersion || 0))) {
    return { ...normalizedIncoming, feedback: cachedFeedback };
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
        <strong className={value === null ? 'summary-metric__unevaluated' : undefined}>{value ?? 'Form not evaluated'}</strong>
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

function comparisonDate(snapshot) {
  return snapshot.completedAt && !Number.isNaN(Date.parse(snapshot.completedAt))
    ? formatCompletedDate(snapshot.completedAt).date
    : 'Date unavailable';
}

function comparisonWorkoutType(snapshot) {
  if (snapshot.workoutType === 'plan_set') return 'Workout plan set';
  if (snapshot.workoutType === 'standalone') return 'Standalone workout';
  return 'Workout type unavailable';
}

function ProgressComparisonCard({ comparison, loading, exerciseId, exerciseName, trackingInterrupted }) {
  const difference = comparison?.differencePercentagePoints;
  const magnitude = Math.abs(difference);
  const direction = difference === 0 ? 'no_change' : difference > 0 ? 'improved' : 'decreased';
  const differenceLabel = difference === 0
    ? 'No change'
    : `${difference > 0 ? 'Up' : 'Down'} ${magnitude} percentage ${magnitude === 1 ? 'point' : 'points'}`;
  const current = comparison?.current;
  const previous = comparison?.previous;
  const unavailable = !loading && (!comparison || (comparison.hasPrevious && (!current || !previous)));
  const isTimeBased = current?.metricType === 'time';
  const currentReps = current && !isTimeBased ? recordedRepTotals(current) : null;
  const previousReps = previous && !isTimeBased ? recordedRepTotals(previous) : null;
  const currentEvaluated = current && hasEvaluatedMovement(current);
  const previousEvaluated = previous && hasEvaluatedMovement(previous);
  const currentInterrupted = trackingInterrupted || (current && hasTrackingInterruptions({ ...current, exercise: exerciseId }));
  const previousInterrupted = previous && hasTrackingInterruptions({ ...previous, exercise: exerciseId });
  const accuracyLabel = currentInterrupted || previousInterrupted ? 'Recorded Accuracy' : 'Form Accuracy';
  const currentAccuracy = current && recordedRepCount(current.accuracy);
  const previousAccuracy = previous && recordedRepCount(previous.accuracy);
  let comparisonNotice;
  if (currentInterrupted) {
    const affectedSessions = previousInterrupted ? 'both sessions' : 'the current session';
    comparisonNotice = `Camera tracking was interrupted in ${affectedSessions}. An accuracy change is unavailable.`;
  } else if (previousInterrupted) {
    comparisonNotice = 'Camera tracking was interrupted in the previous session. An accuracy change is unavailable.';
  } else if (!currentEvaluated) {
    comparisonNotice = 'No evaluated movement was recorded in the current comparison result. An accuracy change is unavailable.';
  } else if (!previousEvaluated) {
    comparisonNotice = 'No evaluated movement was recorded in the previous session. An accuracy change is unavailable.';
  } else if (current?.metricType && previous.metricType && current.metricType !== previous.metricType) {
    comparisonNotice = 'The sessions recorded different types of results. An accuracy change is unavailable.';
  } else if (currentAccuracy == null || previousAccuracy == null) {
    comparisonNotice = 'An accuracy change is unavailable because a score is missing.';
  } else if (!Number.isFinite(difference)) {
    comparisonNotice = 'An accuracy change is currently unavailable.';
  }

  const comparisonRows = current && previous
    ? [
        { label: 'Date', current: comparisonDate(current), previous: comparisonDate(previous) },
        { label: 'Workout Type', current: comparisonWorkoutType(current), previous: comparisonWorkoutType(previous) },
        isTimeBased
          ? { label: 'Target Hold per Set', current: comparisonValue(current.target?.holdSecondsPerSet, ' sec'), previous: comparisonValue(previous.target?.holdSecondsPerSet, ' sec') }
          : { label: 'Target Reps per Set', current: comparisonRepTarget(current), previous: comparisonRepTarget(previous) },
        { label: 'Target Sets', current: comparisonValue(current.target?.sets), previous: comparisonValue(previous.target?.sets) },
        ...(isTimeBased ? [
          { label: 'Actual Hold', current: comparisonRatio(current.completed?.holdTime, current.target?.totalHoldTime, formatTime), previous: comparisonRatio(previous.completed?.holdTime, previous.target?.totalHoldTime, formatTime) },
        ] : [
          { label: 'Counted Reps / Goal', current: formatCountedReps(currentReps.counted, current.target?.totalReps), previous: formatCountedReps(previousReps.counted, previous.target?.totalReps) },
          { label: 'Attempts', current: comparisonValue(currentReps.attempts), previous: comparisonValue(previousReps.attempts) },
        ]),
        { label: 'Completed Sets', current: comparisonRatio(current.completed?.sets, current.target?.sets), previous: comparisonRatio(previous.completed?.sets, previous.target?.sets) },
        {
          label: accuracyLabel,
          current: currentEvaluated ? comparisonValue(currentAccuracy, '%') : 'Not evaluated',
          previous: previousEvaluated ? comparisonValue(previousAccuracy, '%') : 'Not evaluated',
          score: true,
        },
      ]
    : [];

  return (
    <section className={`session-summary-card session-progress${unavailable ? ' session-progress--unavailable' : ''}`}>
      <h2><i className="fa-solid fa-chart-line" aria-hidden="true" />Progress Comparison</h2>

      {loading ? (
        <div className="session-progress__state session-progress__loading">
          <span aria-hidden="true" />
          <p>Comparing with your previous {exerciseName} session...</p>
        </div>
      ) : unavailable ? (
        <div className="session-progress__error">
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
          {comparisonNotice && <p className="session-progress__notice">{comparisonNotice}</p>}
          <div className="session-progress__matrix" role="table" aria-label={`${exerciseName} session comparison`}>
            <div className="session-progress__matrix-row session-progress__matrix-header" role="row">
              <span role="columnheader">Metric</span>
              <span role="columnheader">Current</span>
              <span role="columnheader">Previous</span>
            </div>
            {comparisonRows.map((row) => (
              <div className={`session-progress__matrix-row${row.score ? ' session-progress__matrix-score' : ''}`} role="row" key={row.label}>
                <span role="rowheader">{row.label}</span>
                <strong role="cell">{row.current}</strong>
                <strong role="cell">{row.previous}</strong>
              </div>
            ))}
          </div>
          <span className={`session-progress__configuration session-progress__configuration--${comparison.configurationStatus || 'configuration_unavailable'}`}>
            {comparison.configurationLabel || 'Workout Configuration Unavailable'}
          </span>
          {!comparisonNotice && (
            <>
              <div className={`session-progress__difference session-progress__difference--${direction}`}>
                <span aria-hidden="true">
                  <i className={`fa-solid ${difference === 0 ? 'fa-minus' : difference > 0 ? 'fa-arrow-up' : 'fa-arrow-down'}`} />
                </span>
                <strong>{differenceLabel}</strong>
              </div>
              <p className="session-progress__message">{comparison.message}</p>
            </>
          )}
        </div>
      )}
    </section>
  );
}

function SessionSaveNotice({ status, historySessionId, completed, isPlanSet, pendingInPlan, endedForInactivity, onRetry }) {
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
    detail = pendingInPlan
      ? 'Retry here or finish the workout and retry this set summary in Plan History.'
      : 'Your results are still available here. Retry to confirm the save.';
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
          {endedForInactivity && <p>This session ended because the camera was inactive.</p>}
          {detail && <p>{detail}</p>}
        </div>
      </div>
      {failed && <button type="button" onClick={() => { messageRef.current?.focus(); onRetry(); }}>Retry save</button>}
      {inHistory && <Link to={`/history/session/${encodeURIComponent(historySessionId)}`}>View in History</Link>}
    </section>
  );
}

export default function SessionSummaryPage() {
  const trackingNoteId = useId();
  const attemptsNoteId = useId();
  const workoutActionDetailId = useId();
  const location = useLocation();
  const navigate = useNavigate();
  const incomingResult = location.state?.sessionResult;
  const incomingComparison = location.state?.comparison;
  const [sessionResult, setSessionResult] = useState(() => resolveSessionResult(incomingResult));
  const [historySave, setHistorySave] = useState(null);
  const [saveAttempt, setSaveAttempt] = useState(0);
  const [workoutOutcome, setWorkoutOutcome] = useState(null);
  const [workoutActionError, setWorkoutActionError] = useState('');
  const [finishingWorkout, setFinishingWorkout] = useState(false);
  const recordedWorkoutResultRef = useRef(null);
  const currentSave = historySave?.resultId === sessionResult?.id ? historySave : null;
  const coaching = useSessionCoaching(sessionResult);
  const refreshCoaching = () => {
    const owner = sessionCoachingOwner();
    return requestSessionCoaching(sessionResult, owner, { refresh: true })
      ?.then((feedback) => syncSessionCoaching(sessionResult, feedback, owner));
  };

  useEffect(() => {
    if (!incomingResult) return;
    const resolvedResult = resolveSessionResult(incomingResult);
    saveLatestSessionResult(resolvedResult);
    setSessionResult((current) => current?.id === resolvedResult.id ? current : resolvedResult);
  }, [incomingResult]);

  useEffect(() => {
    if (!sessionResult?.id) return;

    let active = true;
    const owner = sessionCoachingOwner();
    const feedback = sessionResult.feedback || readSessionFeedback(sessionResult.id);
    const payload = feedback ? { ...sessionResult, feedback } : sessionResult;
    const pendingInPlan = stagePlanSummary(owner, payload);
    const coachingRequest = requestSessionCoaching(sessionResult, owner);
    saveSessionAndGetComparison(payload)
      .then(({ sessionId, comparison }) => {
        clearPendingPlanSummary(owner, payload.id);
        if (active) setHistorySave({ resultId: sessionResult.id, status: 'saved', sessionId, comparison });
        if (coachingRequest) coachingRequest.then((generated) => syncSessionCoaching(sessionResult, generated, owner));
        else if (feedback) confirmCoachingSave(sessionResult.id, owner);
      })
      .catch(() => {
        if (active) setHistorySave({ resultId: sessionResult.id, status: 'error', pendingInPlan });
      });

    return () => {
      active = false;
    };
  }, [sessionResult, saveAttempt]);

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
  const repsPerSet = workoutContext?.target?.reps || sessionResult.config?.repsPerSet;
  const repGoalSets = workoutContext ? 1 : totalSetsGoal;
  const repsGoal = repsPerSet && repGoalSets ? repsPerSet * repGoalSets * (isPerLeg ? 2 : 1) : null;
  const { counted, attempts } = recordedRepTotals(sessionResult);
  const holdGoal = sessionResult.config?.holdSecondsPerSet || sessionResult.config?.holdTime || null;
  const holdTime = recordedHoldTime(sessionResult.totalHoldTime);
  const evaluated = hasEvaluatedMovement(sessionResult);
  const trackingInterrupted = evaluated && hasTrackingInterruptions(sessionResult);
  const overallResult = evaluated && !trackingInterrupted ? resultLabel(sessionResult.accuracy) : null;
  const formAccuracyMetric = {
    icon: 'fa-bullseye',
    value: evaluated ? `${sessionResult.accuracy}%` : null,
    label: trackingInterrupted ? 'Recorded Accuracy' : 'Form Accuracy',
    detail: overallResult?.label,
    tone: overallResult?.tone,
  };
  const completedSetNumber = workoutContext?.currentSet || sessionResult.setsCompleted;
  const planProgress = workoutProgress(workoutOutcome?.session);
  const nextContext = workoutOutcome?.next?.workoutContext;
  const nextExercise = nextContext && workoutOutcome.session.exercises[nextContext.currentExerciseIndex];
  const nextTarget = nextContext?.target;
  const nextAction = !completed ? 'Resume Set' : nextContext?.currentExercise === exerciseId ? 'Next Set' : 'Next Exercise';
  let workoutActionDetail;
  if (workoutOutcome?.complete) workoutActionDetail = 'All sets completed';
  else if (nextTarget?.metricType === 'time') workoutActionDetail = `Target: ${nextTarget.duration} sec`;
  else if (nextTarget) workoutActionDetail = `Target: ${nextTarget.reps} reps${nextTarget.perLeg ? ' each leg' : ''}`;

  const continueWorkout = async () => {
    if (finishingWorkout) return;
    setWorkoutActionError('');
    if (workoutOutcome?.complete) {
      setFinishingWorkout(true);
      try {
        // Let the initial save settle before Finish replays the locally recorded sets.
        await workoutOutcome.syncPromise.catch(() => {});
        const { session } = await finishWorkoutDay(workoutContext.workoutSessionId);
        const pending = pendingPlanSummaries(sessionCoachingOwner(), workoutContext.planInstanceId);
        const hasPendingSet = pending.some((result) => result.workoutContext.workoutSessionId === workoutContext.workoutSessionId);
        const destination = hasPendingSet
          ? `/history/plan/${encodeURIComponent(workoutContext.planInstanceId)}`
          : session.detailsRoute || workoutContext.detailsRoute || '/workout-plans';
        navigate(destination, { replace: true });
      } catch {
        setWorkoutActionError('Couldn’t finish the workout. Select Finish Workout to try again.');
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
          value: holdTime === null ? '—' : formatTime(holdTime),
          label: 'Total Hold Time',
          detail: holdTime === null ? 'Hold time not recorded' : holdGoal ? `Goal: ${formatTime(holdGoal * (workoutContext ? 1 : totalSetsGoal))}` : 'Recorded hold time',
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
        formAccuracyMetric,
      ]
    : [
        {
          icon: 'fa-rotate',
          value: formatCountedReps(counted, repsGoal),
          label: repsGoal ? 'Counted Reps / Goal' : 'Counted Reps',
          detail: attempts === null ? null : `${attempts} ${attempts === 1 ? 'attempt' : 'attempts'}`,
          secondaryDetail: isPerLeg && repsGoal ? `Goal: ${repsPerSet * repGoalSets} reps each leg` : null,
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
        formAccuracyMetric,
      ];

  const hasSpecificCue = sessionResult.formIssues.some((issue) => formIssueCoaching(exerciseId, issue).canonicalId);
  const showResultsFirst = !workoutContext && !hasSpecificCue;
  const repeatableExercise = ['squat', 'push-up', 'plank', 'lunge', 'leg-raise'].includes(exerciseId);
  const performanceOverview = (
    <section className="session-summary__top">
      <section className="session-summary-card session-overview">
        <header className="session-overview__heading">
          <h2>Performance Overview</h2>
          {!workoutContext && repeatableExercise && (
            <Link className="session-overview__repeat" to={`/exercises/${exerciseId}`} state={{ repeatWorkout: sessionResult.config }}>
              <i className="fa-solid fa-rotate-right" aria-hidden="true" />
              Repeat Workout
            </Link>
          )}
        </header>
        <div className="session-overview__metrics">
          {metrics.map((metric) => <SummaryMetric key={metric.label} {...metric} />)}
        </div>
        {trackingInterrupted && <p id={trackingNoteId} className="session-overview__tracking-note">{TRACKING_ACCURACY_NOTE}</p>}
      </section>
    </section>
  );
  const breakdownDescription = [
    !isTimeBased && attemptsNoteId,
    trackingInterrupted && trackingNoteId,
  ].filter(Boolean).join(' ') || undefined;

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
          pendingInPlan={currentSave?.pendingInPlan}
          endedForInactivity={location.state?.endedForInactivity}
          onRetry={() => {
            setHistorySave(null);
            setSaveAttempt((attempt) => attempt + 1);
          }}
        />

        {workoutContext && (
          <section className="session-summary__plan-context" aria-label="Workout plan set">
            <div className="session-summary__plan-set">
              <strong>{workoutContext.planName}</strong>
              <span>Week {workoutContext.week} · {workoutContext.workoutLabel || workoutContext.workoutDay}</span>
              <span>{exerciseName} · Set {workoutContext.currentSet} of {workoutContext.totalSets} · Round {workoutContext.currentRound}</span>
            </div>
            {(workoutOutcome?.complete || nextExercise) && (
              <div className="session-summary__plan-actions">
                {workoutActionDetail && <span id={workoutActionDetailId}>{workoutActionDetail}</span>}
                <button className="session-summary__next-button" type="button" aria-describedby={workoutActionDetail ? workoutActionDetailId : undefined} disabled={finishingWorkout} onClick={continueWorkout}>
                  {finishingWorkout ? 'Finishing Workout…' : workoutOutcome.complete ? 'Finish Workout' : `${nextAction}: ${nextExercise.name}`}
                  <i className={`fa-solid ${workoutOutcome.complete ? 'fa-flag-checkered' : 'fa-arrow-right'}`} aria-hidden="true" />
                </button>
                {workoutActionError && <p className="session-summary__workout-error" role="alert">{workoutActionError}</p>}
              </div>
            )}
          </section>
        )}

        {showResultsFirst && performanceOverview}

        <SessionCoaching
          className="session-feedback"
          focusFirst
          session={sessionResult}
          {...coaching}
          onRefreshCoaching={currentSave?.status === 'saved' ? refreshCoaching : undefined}
          syncStatus={currentSave?.status === 'saved' ? coaching.syncStatus : null}
        />

        {!showResultsFirst && performanceOverview}

        <div className="session-summary__middle">
          <section className="session-breakdown">
            <h2>Set Breakdown</h2>
            {!isTimeBased && sessionResult.setResults.length > 0 && (
              <p className="session-breakdown__note" id={attemptsNoteId}>{REP_ACCURACY_NOTE}</p>
            )}
            {sessionResult.setResults.length > 0 ? (
              <div className="session-breakdown__scroll">
                <table className="set-breakdown-table" aria-label="Set breakdown" aria-describedby={breakdownDescription}>
                  <thead>
                    <tr>
                      <th scope="col">Set</th>
                      <th scope="col" className="set-breakdown-table__value">{isTimeBased ? 'Hold Time (Goal)' : 'Counted Reps / Goal'}</th>
                      {!isTimeBased && <th scope="col" className="set-breakdown-table__value">Attempts not counted</th>}
                      <th scope="col" className="set-breakdown-table__value">Accuracy</th>
                      {!trackingInterrupted && <th scope="col">Result</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {sessionResult.setResults.map((set, index) => {
                      const setAccuracy = evaluated ? recordedSetAccuracy(set, isTimeBased) : null;
                      const setResult = setAccuracy !== null && !trackingInterrupted ? resultLabel(setAccuracy) : null;
                      const measuredHold = isTimeBased ? recordedSetHoldTime(set) : null;
                      const holdMissing = isTimeBased && measuredHold === null;
                      const achieved = isTimeBased
                        ? holdMissing ? 'Hold time not recorded' : formatTime(Math.round(measuredHold))
                        : isPerLeg
                          ? `${set.perLegReps?.left ?? sessionResult.analysis?.perLegCounts?.left ?? 0} left / ${set.perLegReps?.right ?? sessionResult.analysis?.perLegCounts?.right ?? 0} right`
                          : (recordedRepCount(set.goodReps) ?? recordedRepCount(set.completedReps) ?? '—');
                      const goal = isTimeBased ? holdGoal : repsPerSet;
                      return (
                        <tr key={set.setNum || index}>
                          <td className="set-breakdown-table__set">{workoutContext ? workoutContext.currentSet : set.setNum || index + 1}</td>
                          <td className="set-breakdown-table__value">{achieved}{goal && !holdMissing ? isPerLeg ? ` (Goal: ${goal} each)` : ` / ${isTimeBased ? formatTime(goal) : goal}` : ''}</td>
                          {!isTimeBased && <td className="set-breakdown-table__value">{recordedRepCount(set.badReps) ?? 'Not recorded'}</td>}
                          <td className={`set-breakdown-table__value${setResult ? ` session-breakdown__accuracy session-breakdown__accuracy--${setResult.tone}` : ''}`}>
                            {setAccuracy === null ? (evaluated ? 'Not recorded' : '—') : `${setAccuracy}%`}
                          </td>
                          {!trackingInterrupted && <td>{setResult ? <span className={`set-breakdown-table__result session-breakdown__result session-breakdown__result--${setResult.tone}`}>{setResult.label}</span> : evaluated ? '—' : 'Not evaluated'}</td>}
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

        {evaluated && (
          <ProgressComparisonCard
            comparison={currentSave?.status === 'saved' ? currentSave.comparison : incomingComparison}
            loading={!currentSave && !incomingComparison}
            exerciseId={exerciseId}
            exerciseName={exerciseName}
            trackingInterrupted={trackingInterrupted}
          />
        )}

        {workoutContext && workoutOutcome && (
          <section className="session-summary-card session-summary__workout-progress">
            <h2>Workout Progress</h2>
            <div className="session-summary__workout-exercises">
              {planProgress.map((item) => <div key={item.exerciseId} className={item.completedSets === item.setsRequired ? 'is-complete' : ''}>
                <i className={`fa-solid ${item.completedSets === item.setsRequired ? 'fa-circle-check' : 'fa-circle'}`} aria-hidden="true" />
                <span>{item.name}</span><strong>{item.completedSets}/{item.setsRequired}</strong>
              </div>)}
            </div>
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
