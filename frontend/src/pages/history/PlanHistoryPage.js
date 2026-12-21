import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Navbar from '../../components/Navbar';
import useRequestRetry from '../../hooks/useRequestRetry';
import { getPlanHistory } from '../../services/historyService';
import { clearPendingPlanSummary, pendingPlanSummaries } from '../../services/pendingPlanSummaries';
import { sessionCoachingOwner } from '../../services/sessionCoachingService';
import { saveSessionAndGetComparison } from '../../services/sessionHistoryService';
import {
  hydrateWorkoutDaySession,
  startOrResumeWorkoutDay,
  workoutStepNavigation,
} from '../../services/workoutDaySessionService';
import { beginnerScheduleByWeek } from '../workout-plans/details/beginnerFullBodyData';
import { lowerBodyScheduleByWeek } from '../workout-plans/details/lowerBodyFocusData';
import { coreUpperScheduleByWeek } from '../workout-plans/details/coreUpperBodyData';
import squatIcon from '../../images/icon-squat.png';
import pushUpIcon from '../../images/icon-push-up.png';
import plankIcon from '../../images/icon-plank.png';
import lungeIcon from '../../images/icon-lunge.png';
import legRaiseIcon from '../../images/icon-leg-raise.png';
import './HistoryPage.css';
import './PlanHistoryPage.css';

const schedules = {
  'beginner-full-body': beginnerScheduleByWeek,
  'lower-body-focus': lowerBodyScheduleByWeek,
  'core-upper-body': coreUpperScheduleByWeek,
};

const exerciseIcons = {
  squat: squatIcon,
  'push-up': pushUpIcon,
  plank: plankIcon,
  lunge: lungeIcon,
  'leg-raise': legRaiseIcon,
};

function dateValue(value) {
  if (!value) return null;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatDate(value, includeYear = true) {
  const date = dateValue(value);
  if (!date) return 'Date unavailable';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short', day: 'numeric', ...(includeYear ? { year: 'numeric' } : {}),
  }).format(date);
}

function definitionWorkout(planId, workoutId) {
  return Object.values(schedules[planId] || {}).flat().find((workout) => workout.id === workoutId);
}

function fallbackWorkout(scheduleItem, session) {
  return {
    ...scheduleItem,
    label: `DAY ${(scheduleItem.week - 1) * 3 + 1}`,
    exercises: (session?.exercises || []).map((exercise) => ({
      exerciseId: exercise.exerciseId,
      name: exercise.name,
      type: exercise.metricType === 'time' ? 'duration' : 'reps',
      sets: exercise.setsRequired,
      reps: exercise.repsPerSet,
      holdTime: exercise.durationPerSet,
      restTime: exercise.restSeconds,
      perLeg: exercise.perLeg,
    })),
  };
}

function buildWeeks(plan) {
  const sessionsByWorkout = Object.fromEntries((plan.daySessions || []).map((session) => [session.workoutId, session]));
  const completedIds = new Set(plan.completedWorkoutIds || []);
  const firstIncomplete = (plan.schedule || []).find((workout) => !completedIds.has(workout.id));
  const today = new Date();
  today.setHours(23, 59, 59, 999);

  return Array.from({ length: plan.durationWeeks || 4 }, (_, index) => {
    const week = index + 1;
    return {
      week,
      workouts: (plan.schedule || []).filter((item) => item.week === week).map((item) => {
        const session = sessionsByWorkout[item.id];
        const definition = definitionWorkout(plan.id, item.id);
        const workout = {
          ...(definition || fallbackWorkout(item, session)),
          ...item,
          date: item.date,
          scheduledDate: item.date,
        };
        let status = 'upcoming';
        if (completedIds.has(item.id) || session?.status === 'completed') status = 'completed';
        else if (session?.status === 'active') status = 'in-progress';
        else if (
          plan.status === 'active'
          && firstIncomplete?.id === item.id
          && dateValue(item.date)
          && dateValue(item.date) <= today
        ) status = 'available';
        return { ...workout, session, status };
      }),
    };
  });
}

function displayExercises(workout) {
  if (workout.session?.exercises?.length) return workout.session.exercises;
  return (workout.exercises || []).map((exercise) => ({
    exerciseId: exercise.exerciseId,
    name: exercise.name,
    metricType: exercise.type === 'duration' ? 'time' : 'reps',
    setsRequired: exercise.sets,
    repsPerSet: exercise.reps,
    durationPerSet: exercise.holdTime,
    perLeg: exercise.perLeg,
    completedSets: 0,
    results: [],
  }));
}

function averageAccuracy(results) {
  const scores = results
    .map(({ accuracy }) => {
      if (typeof accuracy !== 'number' && (typeof accuracy !== 'string' || !accuracy.trim())) return NaN;
      return Number(accuracy);
    })
    .filter((accuracy) => Number.isFinite(accuracy) && accuracy >= 0 && accuracy <= 100);
  return scores.length
    ? { value: Math.round(scores.reduce((total, score) => total + score, 0) / scores.length), count: scores.length }
    : null;
}

function ExerciseProgress({ exercise, dayCompleted, instanceId, scheduledDate, savedSummaryIds, recovery }) {
  const completed = Number(exercise.completedSets) || 0;
  const required = Number(exercise.setsRequired) || 0;
  const exerciseCompleted = required > 0 && completed >= required;
  const results = exercise.results || [];
  const accuracy = averageAccuracy(results);
  return (
    <div className={`plan-history-exercise${exerciseCompleted ? ' is-complete' : ''}`}>
      <span className="plan-history-exercise__icon"><img src={exerciseIcons[exercise.exerciseId]} alt="" /></span>
      <div className="plan-history-exercise__copy">
        <strong>{exercise.name}</strong>
        <span>{completed} / {required} sets completed</span>
      </div>
      {exerciseCompleted && <span className="plan-history-exercise__complete"><i className="fa-solid fa-circle-check" aria-hidden="true" /> Completed</span>}
      {dayCompleted && completed > 0 && (
        <div className="plan-history-exercise__summaries">
          <p className="plan-history-exercise__accuracy">
            {accuracy
              ? <><strong>{accuracy.value}%</strong> across {accuracy.count} scored {accuracy.count === 1 ? 'set' : 'sets'}</>
              : 'Form accuracy not recorded'}
          </p>
          {results.length ? (
            <ul aria-label={`${exercise.name} set summaries`}>
              {results.map((result, index) => {
                const { sessionResultId } = result;
                const setNumber = result.setNumber || index + 1;
                const date = dateValue(result.completedAt) || dateValue(scheduledDate);
                const setLabel = `Set ${setNumber} for ${exercise.name}${date ? ` on ${formatDate(date)}` : ''}`;
                const saving = recovery.state.resultId === sessionResultId && recovery.state.status === 'saving';
                return (
                  <li key={sessionResultId || setNumber}>
                    {savedSummaryIds.includes(sessionResultId) ? (
                      <Link
                        ref={recovery.state.resultId === sessionResultId && recovery.state.status === 'saved' ? recovery.linkRef : undefined}
                        className="plan-history-exercise__summary"
                        aria-label={`View ${setLabel}`}
                        to={`/history/session/${encodeURIComponent(sessionResultId)}`}
                        state={{
                          history: { tab: 'plans' },
                          backTo: `/history/plan/${instanceId}`,
                          backLabel: 'Back to Plan History',
                          planSet: setNumber,
                        }}
                      >View Set {setNumber}</Link>
                    ) : recovery.pending.has(sessionResultId) ? (
                      <button
                        className="plan-history-exercise__summary"
                        type="button"
                        aria-label={`${saving ? 'Saving' : 'Retry saving'} ${setLabel}`}
                        aria-disabled={recovery.state.status === 'saving'}
                        onClick={() => recovery.retry(sessionResultId)}
                      >{saving ? `Saving Set ${setNumber}…` : `Retry saving Set ${setNumber}`}</button>
                    ) : <span>Set {setNumber} summary unavailable</span>}
                    {recovery.state.resultId === sessionResultId && recovery.state.status === 'error' && (
                      <p role="alert">Couldn’t confirm the save. Try again.</p>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : <span>Set summaries unavailable</span>}
        </div>
      )}
    </div>
  );
}

function WorkoutDayCard({ workout, plan, onStart, recovery }) {
  const exercises = displayExercises(workout);
  const completedSets = exercises.reduce((sum, exercise) => sum + (Number(exercise.completedSets) || 0), 0);
  const requiredSets = exercises.reduce((sum, exercise) => sum + (Number(exercise.setsRequired) || 0), 0);
  const dayCompleted = workout.status === 'completed';
  const statusLabel = {
    completed: 'COMPLETED',
    'in-progress': 'IN PROGRESS',
    available: 'AVAILABLE',
    upcoming: 'UPCOMING',
  }[workout.status];

  return (
    <article className={`plan-history-day plan-history-day--${workout.status}`}>
      <header>
        <div><span>Week {workout.week}</span><h3>{workout.day}, {formatDate(workout.date, false)}</h3></div>
        <strong>{statusLabel}{dayCompleted && <i className="fa-solid fa-check" aria-hidden="true" />}</strong>
      </header>
      <div className="plan-history-day__exercises">
        {exercises.map((exercise) => (
          <ExerciseProgress
            key={exercise.exerciseId}
            exercise={exercise}
            dayCompleted={dayCompleted}
            instanceId={plan.instanceId}
            scheduledDate={workout.date}
            savedSummaryIds={workout.session?.savedSummaryIds || []}
            recovery={recovery}
          />
        ))}
      </div>
      {(workout.status === 'in-progress' || dayCompleted) && (
        <div className="plan-history-day__total">
          <span>Workout Progress</span><strong>{completedSets} / {requiredSets} prescribed sets completed</strong>
        </div>
      )}
      {plan.status === 'active' && (workout.status === 'in-progress' || workout.status === 'available') && (
        <button className="plan-history-day__action" type="button" onClick={() => onStart(workout)}>
          <i className={`fa-solid ${workout.status === 'in-progress' ? 'fa-rotate-right' : 'fa-play'}`} aria-hidden="true" />
          {workout.status === 'in-progress' ? 'Continue Workout' : 'Start Workout'}
        </button>
      )}
    </article>
  );
}

export default function PlanHistoryPage() {
  const { planInstanceId } = useParams();
  const navigate = useNavigate();
  const [request, setRequest] = useState(null);
  const [summarySave, setSummarySave] = useState(null);
  const summarySaveRequest = useRef(null);
  const savedSummaryLink = useRef(null);
  const mainRef = useRef(null);
  const headingRef = useRef(null);
  const { attempt, status, retry, finishRetry, resetRetry, buttonRef } = useRequestRetry(mainRef);
  const current = request?.planInstanceId === planInstanceId ? request : null;
  const loading = current?.attempt !== attempt;
  const retrying = loading && Boolean(current) && status === 'retrying';
  const plan = loading ? null : current?.plan;
  const owner = sessionCoachingOwner();
  const pending = new Map(pendingPlanSummaries(owner, planInstanceId).map((result) => [result.id, result]));
  const saveState = summarySave?.planInstanceId === planInstanceId ? summarySave : {};

  useEffect(() => () => {
    summarySaveRequest.current?.abort();
    summarySaveRequest.current = null;
  }, [planInstanceId]);

  useEffect(() => {
    resetRetry();
  }, [planInstanceId, resetRetry]);

  useEffect(() => {
    const controller = new AbortController();
    getPlanHistory(planInstanceId, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        finishRetry(Boolean(result));
        setRequest({ planInstanceId, attempt, plan: result, missing: !result });
      })
      .catch((failure) => {
        if (controller.signal.aborted || failure.code === 'ERR_CANCELED') return;
        const responseStatus = failure.response?.status;
        finishRetry(false);
        setRequest({
          planInstanceId,
          attempt,
          missing: responseStatus === 404,
          canRetry: responseStatus == null || responseStatus === 408 || responseStatus === 429 || responseStatus >= 500,
        });
      });
    return () => controller.abort();
  }, [planInstanceId, attempt, finishRetry]);

  useLayoutEffect(() => {
    if (plan && status === 'recovered' && document.activeElement === mainRef.current) {
      headingRef.current?.focus();
    }
  }, [plan, status]);

  useLayoutEffect(() => {
    if (summarySave?.planInstanceId === planInstanceId && summarySave.restoreFocus) {
      savedSummaryLink.current?.focus();
    }
  }, [summarySave, planInstanceId]);

  const weeks = useMemo(() => plan ? buildWeeks(plan) : [], [plan]);

  const retrySummarySave = async (resultId) => {
    const result = pending.get(resultId);
    if (!result || summarySaveRequest.current || sessionCoachingOwner() !== owner) return;
    const controller = new AbortController();
    summarySaveRequest.current = controller;
    const trigger = document.activeElement;
    setSummarySave({ planInstanceId, resultId, status: 'saving' });
    try {
      await saveSessionAndGetComparison(result);
      if (controller.signal.aborted || sessionCoachingOwner() !== owner) return;
      const refreshed = await getPlanHistory(planInstanceId, controller.signal);
      if (controller.signal.aborted || sessionCoachingOwner() !== owner) return;
      if (!refreshed?.daySessions?.some((day) => day.savedSummaryIds?.includes(resultId))) {
        throw new Error('The set summary is still unavailable.');
      }
      clearPendingPlanSummary(owner, resultId);
      const restoreFocus = document.activeElement === trigger;
      setRequest({ planInstanceId, attempt, plan: refreshed });
      setSummarySave({ planInstanceId, resultId, status: 'saved', restoreFocus });
    } catch {
      if (!controller.signal.aborted) setSummarySave({ planInstanceId, resultId, status: 'error' });
    } finally {
      if (summarySaveRequest.current === controller) summarySaveRequest.current = null;
    }
  };

  const beginWorkout = (workout) => {
    const returnRoute = `/history/plan/${plan.instanceId}`;
    const session = workout.session
      ? hydrateWorkoutDaySession(plan, workout, workout.session, returnRoute)
      : startOrResumeWorkoutDay(plan, workout, returnRoute);
    const destination = workoutStepNavigation(session);
    if (!destination) return;
    navigate(
      { pathname: destination.pathname, search: destination.search },
      { state: destination.state },
    );
  };

  const completed = plan?.status === 'completed';
  return (
    <div className="history-page plan-history-page">
      <Navbar activeItem="History" />
      <p className="sr-only" role="status">
        {saveState.status === 'saved' ? 'Set summary saved.' : retrying ? 'Reloading plan history.' : plan && status === 'recovered' ? 'Plan history updated.' : ''}
      </p>
      <main ref={mainRef} tabIndex={-1} className={plan ? 'plan-history-main' : 'plan-history-state'}>
        {!plan ? (
          <>
            {loading ? <span className="history-session-spinner" aria-hidden="true" /> : <i className="fa-solid fa-file-circle-xmark" aria-hidden="true" />}
            <h1>{loading ? 'Loading plan history…' : 'Plan history unavailable'}</h1>
            {!loading && (
              <p role="alert">
                {current?.missing ? 'This workout plan could not be found.' : 'We couldn’t load this workout plan’s history.'}
              </p>
            )}
            {(!loading || retrying) && (
              <div className="plan-history-state__actions">
                {current?.canRetry && (
                  <button ref={buttonRef} type="button" aria-disabled={retrying} onClick={retry}>
                    {retrying ? 'Retrying…' : 'Retry'}
                  </button>
                )}
                <Link to="/history" state={{ history: { tab: 'plans' } }}>Back to By Plan</Link>
              </div>
            )}
          </>
        ) : (
          <>
            <Link className="plan-history-back" to="/history" state={{ history: { tab: 'plans' } }}>
              <i className="fa-solid fa-arrow-left" aria-hidden="true" /> Back to By Plan
            </Link>

            <header className="plan-history-header">
              <div className="plan-history-header__title">
                <span>Workout Plan History</span>
                <div><h1 ref={headingRef} tabIndex={-1}>{plan.name}</h1><strong className={`history-plan-status history-plan-status--${plan.status}`}>{completed ? 'COMPLETED' : plan.status === 'ended' ? 'ENDED' : 'IN PROGRESS'}</strong></div>
                <p>Started {formatDate(plan.startDate)}{completed ? ` · Completed ${formatDate(plan.completedAt)}` : ''}</p>
              </div>
              <section className="plan-history-header__progress" aria-label="Plan progress">
                <div><span>{completed ? `${plan.durationWeeks} Weeks` : `Week ${plan.activeWeek} of ${plan.durationWeeks}`}</span><strong>{plan.percentage}% Complete</strong></div>
                <progress value={plan.completedWorkouts} max={plan.totalWorkouts} />
                <p>{plan.completedWorkouts} / {plan.totalWorkouts} Workouts Completed</p>
              </section>
            </header>

            <div className="plan-history-weeks">
              {weeks.map((week) => (
                <section className="plan-history-week" key={week.week}>
                  <header><span>WEEK {week.week}</span><i /></header>
                  <div>{week.workouts.map((workout) => (
                    <WorkoutDayCard
                      key={workout.id}
                      workout={workout}
                      plan={plan}
                      onStart={beginWorkout}
                      recovery={{ pending, state: saveState, linkRef: savedSummaryLink, retry: retrySummarySave }}
                    />
                  ))}</div>
                </section>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
