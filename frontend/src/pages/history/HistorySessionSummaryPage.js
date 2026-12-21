import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import Navbar from '../../components/Navbar';
import SessionCoaching from '../../components/SessionCoaching';
import useSessionCoaching from '../../hooks/useSessionCoaching';
import { hasTrackingInterruptions, REP_ACCURACY_NOTE, TRACKING_ACCURACY_NOTE } from '../../services/formIssues';
import { getHistorySession } from '../../services/historyService';
import { hasEvaluatedMovement, recordedHoldTime, recordedRepCount, recordedRepTotals, recordedSetAccuracy, recordedSetHoldTime } from '../../services/summaryService';
import { formatCountedReps } from '../../utils/formatters';
import squatIcon from '../../images/icon-squat.png';
import pushUpIcon from '../../images/icon-push-up.png';
import plankIcon from '../../images/icon-plank.png';
import lungeIcon from '../../images/icon-lunge.png';
import legRaiseIcon from '../../images/icon-leg-raise.png';
import './HistorySessionSummaryPage.css';
import '../../components/SetBreakdownTable.css';

const exerciseIcons = {
  squat: squatIcon,
  'push-up': pushUpIcon,
  plank: plankIcon,
  lunge: lungeIcon,
  'leg-raise': legRaiseIcon,
};

function validNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function positiveNumber(...values) {
  for (const value of values) {
    const parsed = validNumber(value);
    if (parsed !== null && parsed > 0) return parsed;
  }
  return null;
}

function formatClock(value) {
  const total = Math.max(0, Math.round(validNumber(value) || 0));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const clock = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  return hours ? `${hours}:${clock}` : clock;
}

function formatMeasure(value) {
  const seconds = validNumber(value);
  if (seconds === null) return '—';
  if (seconds < 60) return `${seconds} sec`;
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return remainder ? `${minutes}m ${remainder}s` : `${minutes} min`;
}

function formatCompletedAt(value) {
  const completedAt = new Date(value);
  if (Number.isNaN(completedAt.getTime())) return { date: 'Date unavailable', time: '' };
  return {
    date: new Intl.DateTimeFormat('en-US', {
      month: 'short', day: 'numeric', year: 'numeric',
    }).format(completedAt),
    time: new Intl.DateTimeFormat('en-US', {
      hour: 'numeric', minute: '2-digit',
    }).format(completedAt),
  };
}

function resultLabel(value) {
  const accuracy = validNumber(value);
  if (accuracy === null) return null;
  if (accuracy >= 80) return { label: 'Good', tone: 'good', accuracy };
  if (accuracy >= 60) return { label: 'Fair', tone: 'fair', accuracy };
  return { label: 'Needs Work', tone: 'needs-work', accuracy };
}

function sessionPresentation(session) {
  const configuration = session.configuration || {};
  const setResults = Array.isArray(session.setResults) ? session.setResults : [];
  const requiredSets = positiveNumber(
    configuration.totalSets,
    configuration.targetSets,
    configuration.sets,
    setResults.length,
    session.setsCompleted,
  );
  const repsPerSet = positiveNumber(configuration.repsPerSet, configuration.targetReps, configuration.reps);
  const holdPerSet = positiveNumber(configuration.holdSecondsPerSet, configuration.holdTime, configuration.targetHoldTime);
  const perLeg = Boolean(configuration.perLeg);
  const isTimeBased = session.metricType === 'time';
  const configurationLabel = isTimeBased
    ? [requiredSets ? `${requiredSets} ${requiredSets === 1 ? 'set' : 'sets'}` : '', holdPerSet ? `${holdPerSet} sec hold` : ''].filter(Boolean).join(' × ')
    : [requiredSets ? `${requiredSets} ${requiredSets === 1 ? 'set' : 'sets'}` : '', repsPerSet ? `${repsPerSet} reps${perLeg ? ' each leg' : ''}` : ''].filter(Boolean).join(' × ');
  let goal;
  if (isTimeBased && holdPerSet && requiredSets) goal = `${formatMeasure(holdPerSet * requiredSets)} total`;
  else if (isTimeBased && holdPerSet) goal = `${formatMeasure(holdPerSet)} per set`;
  const repsGoal = repsPerSet && requiredSets ? repsPerSet * requiredSets * (perLeg ? 2 : 1) : null;

  return {
    configuration,
    setResults,
    requiredSets,
    repsPerSet,
    holdPerSet,
    perLeg,
    isTimeBased,
    configurationLabel: configurationLabel || 'Completed workout',
    goal,
    repsGoal,
  };
}

function SummaryMetric({ icon, value, label, detail, result }) {
  return (
    <div className="history-session-metric">
      <span aria-hidden="true"><i className={`fa-solid ${icon}`} /></span>
      <div>
        <strong className={value === null ? 'history-session-metric__unevaluated' : undefined}>{value ?? 'Form not evaluated'}</strong>
        <p>{label}</p>
        {result ? <small className={`history-session-result history-session-result--${result.tone}`}>{result.label}</small> : <small>{detail}</small>}
      </div>
    </div>
  );
}

function SetBreakdown({ presentation, evaluated, trackingInterrupted }) {
  const noteId = useId();
  const flaggedRepCounts = presentation.isTimeBased ? [] : presentation.setResults.map((set) => recordedRepCount(set.badReps));
  const showFlaggedReps = flaggedRepCounts.some((count) => count !== null);

  let note = 'Saved results by set';
  if (trackingInterrupted) note = 'Attempts that did not count can include camera tracking interruptions.';
  else if (evaluated && showFlaggedReps) {
    note = REP_ACCURACY_NOTE;
  }

  const setValue = (set) => {
    if (presentation.isTimeBased) {
      const achieved = recordedSetHoldTime(set);
      const goal = presentation.holdPerSet;
      if (achieved === null) return 'Hold time not recorded';
      return `${formatMeasure(achieved)}${goal ? ` / ${formatMeasure(goal)}` : ''}`;
    }
    const counted = recordedRepCount(set.goodReps) ?? recordedRepCount(set.completedReps);
    if (presentation.perLeg) {
      const left = validNumber(set.perLegReps?.left);
      const right = validNumber(set.perLegReps?.right);
      const achieved = left !== null || right !== null
        ? `${left ?? '—'} left / ${right ?? '—'} right`
        : `${counted ?? '—'} reps`;
      return `${achieved}${presentation.repsPerSet ? ` (Goal: ${presentation.repsPerSet} each)` : ''}`;
    }
    return `${counted ?? '—'}${presentation.repsPerSet ? ` / ${presentation.repsPerSet}` : ''}`;
  };

  return (
    <section className="history-breakdown-card history-session-card">
      <header>
        <h2>Set Breakdown</h2>
        <p id={noteId}>{note}</p>
      </header>
      {presentation.setResults.length ? (
        <div className="history-breakdown-scroll">
          <table className={`set-breakdown-table${showFlaggedReps ? ' history-breakdown-with-flagged-reps' : ''}`} aria-label="Set breakdown" aria-describedby={noteId}>
            <thead>
              <tr>
                <th scope="col">Set</th>
                <th scope="col" className="set-breakdown-table__value">{presentation.isTimeBased ? 'Time (Goal)' : 'Counted Reps / Goal'}</th>
                {showFlaggedReps && <th scope="col" className="set-breakdown-table__value">Attempts not counted</th>}
                <th scope="col" className="set-breakdown-table__value">Accuracy</th>
                {!trackingInterrupted && <th scope="col">Result</th>}
              </tr>
            </thead>
            <tbody>{presentation.setResults.map((set, index) => {
              const setAccuracy = evaluated ? recordedSetAccuracy(set, presentation.isTimeBased) : null;
              const result = !trackingInterrupted ? resultLabel(setAccuracy) : null;
              return (
                <tr key={set.setNum || index}>
                  <td className="set-breakdown-table__set">{set.setNum || index + 1}</td>
                  <td className="set-breakdown-table__value">{setValue(set)}</td>
                  {showFlaggedReps && <td className="set-breakdown-table__value">{flaggedRepCounts[index] ?? 'Not recorded'}</td>}
                  <td className={`set-breakdown-table__value${result ? ` is-${result.tone}` : ''}`}>
                    {setAccuracy === null ? (evaluated ? 'Not recorded' : '—') : `${setAccuracy}%`}
                  </td>
                  {!trackingInterrupted && (
                    <td>{result || !evaluated ? <span className={`set-breakdown-table__result history-breakdown-result history-breakdown-result--${result?.tone || 'neutral'}`}>{result?.label || 'Not evaluated'}</span> : '—'}</td>
                  )}
                </tr>
              );
            })}</tbody>
          </table>
        </div>
      ) : <div className="history-breakdown-empty"><i className="fa-solid fa-layer-group" aria-hidden="true" /><p>No set data was recorded for this session.</p></div>}
    </section>
  );
}

export default function HistorySessionSummaryPage() {
  const { sessionId } = useParams();
  const location = useLocation();
  const [request, setRequest] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const stateHeading = useRef(null);
  const summaryHeading = useRef(null);
  const restoreSummaryFocus = useRef(null);
  const current = request && request.sessionId === sessionId && request.attempt === attempt ? request : null;
  const session = current?.session;
  const coaching = useSessionCoaching(session);

  useEffect(() => {
    const controller = new AbortController();
    getHistorySession(sessionId, controller.signal)
      .then((session) => {
        if (!controller.signal.aborted) setRequest({ sessionId, attempt, session, missing: !session });
      })
      .catch((failure) => {
        if (controller.signal.aborted || failure.code === 'ERR_CANCELED') return;
        const status = failure.response?.status;
        setRequest({
          sessionId,
          attempt,
          missing: status === 404,
          canRetry: status == null || status === 408 || status === 429 || status >= 500,
        });
      });
    return () => controller.abort();
  }, [sessionId, attempt]);

  useLayoutEffect(() => {
    if (session && restoreSummaryFocus.current === sessionId) {
      restoreSummaryFocus.current = null;
      if (document.activeElement === document.body) summaryHeading.current?.focus();
    }
  }, [session, sessionId]);

  const backState = location.state?.history ? { history: location.state.history } : undefined;
  const backTo = location.state?.backTo || '/history';
  const backLabel = location.state?.backLabel || 'Back to History';
  const fromProgress = typeof backTo === 'string' && backTo.split(/[?#]/, 1)[0] === '/progress';
  const navbarProps = fromProgress
    ? { activeItem: 'Progress', activeItemTo: backTo }
    : { activeItem: 'History' };
  const presentation = useMemo(() => session ? sessionPresentation(session) : null, [session]);

  if (!session) {
    const title = current ? 'Session summary unavailable' : 'Loading session summary…';
    const message = current?.missing
      ? 'This completed workout session could not be found.'
      : current ? 'We couldn’t load this workout summary.' : 'Retrieving the saved workout result.';
    return (
      <div className="history-session-page">
        <Navbar {...navbarProps} />
        <main className="history-session-state">
          {current ? (
            <span className="history-session-state__icon" aria-hidden="true"><i className="fa-solid fa-file-circle-xmark" /></span>
          ) : <span className="history-session-spinner" aria-hidden="true" />}
          <h1 ref={stateHeading} tabIndex={-1}>{title}</h1>
          <p role={current ? 'alert' : 'status'}>{message}</p>
          <div className="history-session-state__actions">
            {current?.canRetry && (
              <button type="button" onClick={() => {
                restoreSummaryFocus.current = sessionId;
                stateHeading.current?.focus();
                setAttempt((value) => value + 1);
              }}>Retry</button>
            )}
            <Link to={backTo} state={backState}>{backLabel}</Link>
          </div>
        </main>
      </div>
    );
  }

  const icon = exerciseIcons[session.exercise];
  const planSet = location.state?.planSet;
  const completedAt = formatCompletedAt(session.completedAt);
  const evaluated = hasEvaluatedMovement(session);
  const trackingInterrupted = evaluated && hasTrackingInterruptions(session);
  const overallResult = evaluated ? resultLabel(session.accuracy) : null;
  const accuracyValue = overallResult ? `${overallResult.accuracy}%` : '—';
  const holdTime = recordedHoldTime(session.totalHoldTime);
  const { counted, attempts } = recordedRepTotals(session);
  const metrics = [
    presentation.isTimeBased
      ? { icon: 'fa-stopwatch', value: holdTime === null ? '—' : formatMeasure(holdTime), label: 'Total Hold Time', detail: holdTime === null ? 'Hold time not recorded' : presentation.goal ? `Goal: ${presentation.goal}` : 'Saved hold time' }
      : {
          icon: 'fa-rotate',
          value: formatCountedReps(counted, presentation.repsGoal),
          label: presentation.repsGoal ? 'Counted Reps / Goal' : 'Counted Reps',
          detail: attempts === null ? null : `${attempts} ${attempts === 1 ? 'attempt' : 'attempts'}`,
        },
    { icon: 'fa-clock', value: formatClock(session.duration), label: 'Total Time', detail: 'Session duration' },
    { icon: 'fa-layer-group', value: `${session.setsCompleted} / ${presentation.requiredSets || session.setsCompleted}`, label: 'Sets Completed', detail: `Goal: ${presentation.requiredSets || session.setsCompleted} sets` },
    {
      icon: 'fa-bullseye', value: evaluated ? accuracyValue : null,
      label: trackingInterrupted ? 'Recorded Accuracy' : 'Form Accuracy',
      detail: evaluated && !overallResult ? 'No accuracy data' : null,
      result: trackingInterrupted ? null : overallResult,
    },
  ];

  return (
    <div className="history-session-page">
      <Navbar {...navbarProps} />
      <main className="history-session-main">
        <Link className="history-session-back" to={backTo} state={backState}><i className="fa-solid fa-arrow-left" aria-hidden="true" />{backLabel}</Link>

        <header className="history-session-header">
          <div>
            <h1 ref={summaryHeading} tabIndex={-1}>{planSet ? `${session.exerciseName} · Set ${planSet}` : 'Session Summary'}</h1>
            <p>{planSet && session.planName ? session.planName : 'Here’s a summary of your completed workout session.'}</p>
          </div>
          <section className="history-session-info" aria-label="Session information">
            <div><i className="fa-regular fa-calendar" aria-hidden="true" /><strong>{completedAt.date}{completedAt.time ? ` · ${completedAt.time}` : ''}</strong></div>
            <div><span><img src={icon} alt="" /></span><strong>{session.exerciseName}</strong></div>
          </section>
        </header>

        <section className="history-session-overview">
          <div className="history-session-exercise">
            <span><img src={icon} alt="" /></span>
            <div><h2>{session.exerciseName}</h2><p>{presentation.configurationLabel}</p><small><i className="fa-solid fa-check" aria-hidden="true" />Completed</small></div>
          </div>
          <div className="history-session-metrics">{metrics.map((metric) => <SummaryMetric key={metric.label} {...metric} />)}</div>
          {trackingInterrupted && <p className="history-session-overview__tracking-note">{TRACKING_ACCURACY_NOTE}</p>}
        </section>

        <div className="history-session-middle">
          <SessionCoaching className="history-feedback-card" session={session} {...coaching} />
          <SetBreakdown presentation={presentation} evaluated={evaluated} trackingInterrupted={trackingInterrupted} />
        </div>

        <div className="history-session-actions"><Link to={backTo} state={backState}>{backLabel}</Link></div>
      </main>
    </div>
  );
}
