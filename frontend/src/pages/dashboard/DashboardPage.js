import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../../components/Navbar';
import FitnessProfileOnboardingGate from '../../features/fitnessProfile/FitnessProfileOnboarding';
import { getDashboard } from '../../services/dashboardService';
import { workoutPlans } from '../workout-plans/workoutPlansData';
import { beginnerScheduleByWeek } from '../workout-plans/details/beginnerFullBodyData';
import { lowerBodyScheduleByWeek } from '../workout-plans/details/lowerBodyFocusData';
import { coreUpperScheduleByWeek } from '../workout-plans/details/coreUpperBodyData';
import { activePlanProgress, activePlanSchedule, localDateKey } from '../workout-plans/details/beginnerActivePlan';
import { readWorkoutDaySession, workoutDaySessionId } from '../../services/workoutDaySessionService';
import { formatTime } from '../../utils/formatters';
import squatIcon from '../../images/icon-squat.png';
import pushUpIcon from '../../images/icon-push-up.png';
import plankIcon from '../../images/icon-plank.png';
import lungeIcon from '../../images/icon-lunge.png';
import legRaiseIcon from '../../images/icon-leg-raise.png';
import './DashboardPage.css';

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const planSchedules = {
  'beginner-full-body': beginnerScheduleByWeek,
  'lower-body-focus': lowerBodyScheduleByWeek,
  'core-upper-body': coreUpperScheduleByWeek,
};
const planRoutes = Object.fromEntries(workoutPlans.map((plan) => [plan.slug, plan.detailsRoute]));
const recentWorkoutIcons = {
  squat: squatIcon,
  'push-up': pushUpIcon,
  plank: plankIcon,
  lunge: lungeIcon,
  'leg-raise': legRaiseIcon,
};
const formatNumber = (value) => new Intl.NumberFormat('en', { maximumFractionDigits: 1 }).format(value);
const dateLabel = (date) => new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T12:00:00Z`));
const streakDateFormatter = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });

function workoutStatus(plan, workout) {
  if ((plan.completedWorkoutIds || []).includes(workout.id)) return 'completed';
  const serverSession = (plan.daySessions || []).find((session) => session.workoutId === workout.id);
  const localSession = readWorkoutDaySession(workoutDaySessionId(plan, workout));
  return serverSession?.status === 'active' || localSession?.status === 'active' ? 'in_progress' : 'available';
}

const todayWorkoutPriority = { in_progress: 0, available: 1, completed: 2 };
const todayWorkoutLabels = { in_progress: 'In progress', available: 'Due today', completed: 'Completed' };

function getWorkoutPreview({ plan, workout, nextWorkout, status }) {
  const prerequisite = status !== 'completed' && nextWorkout && nextWorkout.id !== workout.id ? nextWorkout : null;
  return {
    prerequisite,
    workout: prerequisite || workout,
    status: prerequisite ? workoutStatus(plan, prerequisite) : status,
  };
}

export function dashboardWorkoutSelection(activePlans = [], today) {
  const plans = activePlans.filter((plan) => plan?.status === 'active' && planSchedules[plan.id]);
  if (!plans.length) return { mode: 'empty', items: [], plans: [] };

  const scheduled = plans.flatMap((plan, planOrder) => {
    const weeks = activePlanSchedule(plan, planSchedules[plan.id]);
    const { nextId } = activePlanProgress(plan, weeks);
    const scheduledDates = new Map((plan.schedule || []).map(({ id, date }) => [id, date]));
    const workouts = weeks.flatMap(({ workouts }) => workouts.map((workout) => ({
      ...workout,
      scheduledDate: scheduledDates.get(workout.id) || localDateKey(workout.date),
    })));
    const nextWorkout = workouts.find(({ id }) => id === nextId);

    return workouts.filter(({ id }) => scheduledDates.has(id)).map((workout) => ({
      plan,
      planOrder,
      route: planRoutes[plan.id],
      workout,
      nextWorkout,
      status: workoutStatus(plan, workout),
    }));
  });

  const todayItems = scheduled
    .filter(({ workout }) => workout.scheduledDate === today)
    .sort((left, right) => todayWorkoutPriority[getWorkoutPreview(left).status] - todayWorkoutPriority[getWorkoutPreview(right).status]);
  if (todayItems.length) return { mode: 'today', items: todayItems, plans };

  const upcoming = scheduled
    .filter(({ workout, status }) => workout.scheduledDate > today && status !== 'completed')
    .sort((left, right) => left.workout.scheduledDate.localeCompare(right.workout.scheduledDate) || left.planOrder - right.planOrder);
  if (upcoming.length) return { mode: 'upcoming', items: [upcoming[0]], plans };
  const overdue = scheduled.find(({ workout, nextWorkout }) => workout.id === nextWorkout?.id && workout.scheduledDate < today);
  return overdue ? { mode: 'overdue', items: [overdue], plans } : { mode: 'rest', items: [], plans };
}

function SummaryCard({ title, value, unit, icon, tone, note }) {
  return <section className={`dashboard-stat dashboard-stat--${tone}`} aria-label={title}>
    <span className="dashboard-stat__icon"><i className={`fa-solid ${icon}`} aria-hidden="true" /></span>
    <div><h2>{title}</h2><p className="dashboard-stat__value">{value}<span>{unit}</span></p><small>{note}</small></div>
  </section>;
}

function WorkoutTime({ data, error }) {
  const minutes = data?.days.map((day) => day.seconds / 60) || [];
  const ceiling = Math.max(60, Math.ceil(Math.max(0, ...minutes) / 15) * 15);
  return <section className="dashboard-panel dashboard-time" aria-labelledby="workout-time-title" aria-busy={!data && !error}>
    <header><h2 id="workout-time-title">Workout Time (Minutes)</h2><span className="dashboard-period">This Week</span></header>
    {data ? <>
      <div className="dashboard-chart" role="img" aria-label={`Workout minutes this week: ${data.days.map((day, index) => `${DAY_NAMES[index]} ${formatNumber(day.seconds / 60)}`).join(', ')}`}>
        <div className="dashboard-chart__axis" aria-hidden="true">{[4, 3, 2, 1, 0].map((tick) => <span key={tick}>{formatNumber(ceiling * tick / 4)}</span>)}</div>
        <div className="dashboard-chart__plot" aria-hidden="true">
          <div className="dashboard-chart__lines">{[0, 1, 2, 3, 4].map((line) => <span key={line} />)}</div>
          <div className="dashboard-chart__columns">{data.days.map((day, index) => <div className="dashboard-chart__column" key={day.date}>
            <div className="dashboard-chart__bar-space"><div className="dashboard-chart__bar" style={{ height: `${minutes[index] / ceiling * 100}%` }}><b>{formatNumber(minutes[index])}</b></div></div>
            <span>{dateLabel(day.date)}<small>{DAY_NAMES[index]}</small></span>
          </div>)}</div>
        </div>
      </div>
      <p className="dashboard-insight"><i className="fa-regular fa-clock" aria-hidden="true" /><span>{data.workoutsCompleted ? <>Daily average this week <strong>{formatNumber(data.totalSeconds / 60 / 7)} min</strong></> : 'No workout time recorded this week.'}</span></p>
    </> : <div className="dashboard-loading-area">{error ? 'Workout time unavailable.' : 'Loading workout time…'}</div>}
  </section>;
}

function LoginStreak({ data, error }) {
  return <section className="dashboard-panel dashboard-streak" aria-labelledby="login-streak-title">
    <header><h2 id="login-streak-title">Login Streak</h2><span className="dashboard-period">This Week</span></header>
    {/* eslint-disable-next-line jsx-a11y/no-redundant-roles -- Keep list semantics when list markers are removed. */}
    <ul className="dashboard-streak__calendar" role="list" aria-label="Daily logins this week" aria-hidden={!data}>
      {DAY_NAMES.map((weekday, index) => {
        const day = data?.days[index];
        return (
          <li key={weekday} aria-hidden={!day}>
            <span aria-hidden="true">{weekday}</span>
            <span className={`dashboard-streak__day${day?.loggedIn ? ' is-logged-in' : ''}`} aria-hidden="true">
              {day?.loggedIn ? <i className="fa-solid fa-check" /> : day?.date.slice(-2)}
            </span>
            {day && (
              <span className="sr-only">
                {`${streakDateFormatter.format(new Date(`${day.date}T12:00:00Z`))}, ${day.loggedIn ? 'logged in' : 'no login recorded'}`}
              </span>
            )}
          </li>
        );
      })}
    </ul>
    <div className="dashboard-streak__result"><i className="fa-regular fa-circle-check" aria-hidden="true" /><div><strong>{data ? `${data.currentStreak} consecutive login ${data.currentStreak === 1 ? 'day' : 'days'}` : error ? 'Streak unavailable' : 'Loading streak…'}</strong>{data && <p>{`Longest streak: ${data.bestStreak} ${data.bestStreak === 1 ? 'day' : 'days'}`}</p>}</div></div>
  </section>;
}

function savedNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function completedAtLabel(value) {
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

function formResult(value) {
  const accuracy = savedNumber(value);
  if (accuracy === null) return null;
  if (accuracy >= 80) return { accuracy, label: 'Good', tone: 'good' };
  if (accuracy >= 60) return { accuracy, label: 'Fair', tone: 'fair' };
  return { accuracy, label: 'Needs Work', tone: 'needs-work' };
}

function workoutResult(session) {
  const configuration = session.configuration || {};
  const perLeg = Boolean(configuration.perLeg);
  if (session.metricType === 'time') {
    const totalHoldTime = savedNumber(session.totalHoldTime);
    if (totalHoldTime !== null) return `${formatTime(Math.max(0, Math.round(totalHoldTime)))} hold`;
    const holdPerSet = savedNumber(configuration.holdSecondsPerSet ?? configuration.holdTime ?? configuration.targetHoldTime);
    return holdPerSet === null ? 'No hold data' : `${formatTime(Math.max(0, Math.round(holdPerSet)))} per set`;
  }

  if (perLeg) {
    const left = savedNumber(session.analysis?.perLegCounts?.left);
    const right = savedNumber(session.analysis?.perLegCounts?.right);
    if (left !== null && right !== null && left === right) return `${left} reps each leg`;
    if (left !== null || right !== null) return `${left ?? '—'} left · ${right ?? '—'} right`;
    const repsPerSet = savedNumber(configuration.repsPerSet ?? configuration.targetReps ?? configuration.reps);
    if (repsPerSet !== null) return `${repsPerSet} reps each leg`;
  }

  const totalReps = savedNumber(session.totalReps);
  if (totalReps !== null) return `${totalReps} reps`;
  const repsPerSet = savedNumber(configuration.repsPerSet ?? configuration.targetReps ?? configuration.reps);
  return repsPerSet === null ? 'No rep data' : `${repsPerSet} reps per set`;
}

function RecentWorkoutRow({ session }) {
  const completedAt = completedAtLabel(session.completedAt);
  const result = formResult(session.accuracy);
  const sets = savedNumber(session.setsCompleted);
  const duration = savedNumber(session.duration);
  const summaryLabel = `View ${session.exerciseName} session summary from ${completedAt.date}${completedAt.time ? ` at ${completedAt.time}` : ''}`;
  return <article className="dashboard-recent__row">
    <div className="dashboard-recent__exercise">
      <span><img src={recentWorkoutIcons[session.exercise]} alt="" /></span>
      <div><strong>{session.exerciseName}</strong><p>{completedAt.date}{completedAt.time && <> <b aria-hidden="true">·</b> {completedAt.time}</>}</p></div>
    </div>
    <div className="dashboard-recent__details">
      <div><strong>{sets === null ? '—' : `${sets} ${sets === 1 ? 'set' : 'sets'}`}</strong><span>{workoutResult(session)}</span></div>
      <div className="dashboard-recent__duration"><strong>{duration === null ? '—' : formatTime(Math.max(0, Math.round(duration)))}</strong><span><i className="fa-regular fa-clock" aria-hidden="true" />Duration</span></div>
      <div className={`dashboard-recent__score${result ? ` dashboard-recent__score--${result.tone}` : ''}`}><strong>{result ? `${result.accuracy}%` : '—'}</strong><span>{result ? result.label : 'No data'}</span></div>
    </div>
    <Link className="dashboard-recent__arrow" to={`/history/session/${encodeURIComponent(session.id)}`} aria-label={summaryLabel}>
      <i className="fa-solid fa-chevron-right" aria-hidden="true" />
    </Link>
  </article>;
}

function RecentWorkouts({ sessions, loading, error }) {
  const recent = (Array.isArray(sessions) ? sessions : [])
    .filter((session) => recentWorkoutIcons[session.exercise])
    .slice(0, 3);
  return <section className="dashboard-panel dashboard-recent" aria-labelledby="recent-workouts-title" aria-busy={loading}>
    <header><h2 id="recent-workouts-title">Recent Workouts</h2><Link to="/history">Workout history</Link></header>
    {loading ? <div className="dashboard-recent__skeleton" aria-label="Loading recent workouts">{[0, 1, 2].map((row) => <span key={row} />)}</div>
      : error ? <div className="dashboard-recent__empty dashboard-recent__empty--error"><i className="fa-solid fa-triangle-exclamation" aria-hidden="true" /><strong>Recent workouts unavailable</strong><p>Please try again when your connection is available.</p></div>
        : recent.length ? <div className="dashboard-recent__list">{recent.map((session) => <RecentWorkoutRow session={session} key={session.id} />)}</div>
          : <div className="dashboard-recent__empty"><i className="fa-solid fa-dumbbell" aria-hidden="true" /><strong>No recent workouts yet</strong><p>Complete your first workout and it will appear here.</p></div>}
  </section>;
}

function PlanPreview({ selection, error, firstWorkout }) {
  const signature = selection?.items.map(({ plan, workout, status }) => `${plan.instanceId}-${workout.id}-${status}`).join('|') || selection?.mode;
  const [workoutSelection, setWorkoutSelection] = useState(null);
  const selectedIndex = workoutSelection && workoutSelection.signature === signature ? workoutSelection.index : 0;
  const item = selection?.items[selectedIndex];
  const hasMultipleWorkouts = selection?.items.length > 1;

  let card;
  if (!selection) {
    card = <section className="dashboard-panel dashboard-next dashboard-plan-state">
      <header><h2>Workout Plan</h2></header>
      <div className="dashboard-plan-empty"><span><i className={`fa-solid ${error ? 'fa-triangle-exclamation' : 'fa-spinner'}`} aria-hidden="true" /></span><h3>{error ? 'Workout plans unavailable' : 'Loading your workout plan...'}</h3><p>{error ? 'Please retry when your dashboard connection is available.' : 'Checking your active schedule.'}</p></div>
    </section>;
  } else if (selection.mode === 'empty') {
    card = <section className="dashboard-panel dashboard-next dashboard-plan-state">
      <header><h2>{firstWorkout ? 'Start your first workout' : 'Workout Plan'}</h2></header>
      <div className="dashboard-plan-empty">
        <span aria-hidden="true"><i className={firstWorkout ? 'fa-solid fa-person-running' : 'fa-regular fa-calendar'} /></span>
        {firstWorkout ? (
          <>
            <p>Try one exercise or choose a routine with scheduled workouts.</p>
            <div className="dashboard-plan-empty__actions">
              <Link className="dashboard-start" to="/exercises">Choose an exercise</Link>
              <Link className="dashboard-start dashboard-start--secondary" to="/workout-plans">Browse Workout Plans</Link>
            </div>
          </>
        ) : (
          <>
            <h3>No Active Plan</h3>
            <p>Choose a plan to add workouts to your schedule.</p>
            <Link className="dashboard-start" to="/workout-plans"><i className="fa-solid fa-compass" aria-hidden="true" />Browse Workout Plans</Link>
          </>
        )}
      </div>
    </section>;
  } else if (selection.mode === 'rest') {
    const plan = selection.plans[0];
    card = <section className="dashboard-panel dashboard-next dashboard-plan-state">
      <header><h2>Workout Plan</h2></header>
      <div className="dashboard-plan-empty"><span><i className="fa-solid fa-mug-hot" aria-hidden="true" /></span><span className="dashboard-preview-label">Rest Day</span><h3>{plan.name}</h3><p>No workout is scheduled for today, and this plan has no remaining future workout dates.</p><Link className="dashboard-start" to={planRoutes[plan.id]}><i className="fa-solid fa-calendar-days" aria-hidden="true" />View Active Plan</Link></div>
    </section>;
  } else {
    const { prerequisite, workout, status } = getWorkoutPreview(item);
    const completed = status === 'completed';
    const inProgress = status === 'in_progress';
    const isOverdue = Boolean(prerequisite) || selection.mode === 'overdue';
    const isToday = selection.mode === 'today' && !prerequisite;
    const heading = isOverdue ? 'Next Available Workout' : isToday ? "Today's Workout" : 'Up Next';
    const statusLabel = completed ? 'Completed' : inProgress ? 'In Progress' : isOverdue ? 'Earlier Workout Due' : 'Rest Day · Up Next';
    const workoutSearch = new URLSearchParams({ workout: workout.id }).toString();
    card = <section className="dashboard-panel dashboard-next">
      <header><h2>{heading}</h2></header>
      {hasMultipleWorkouts && (
        <div className="dashboard-plan-picker" role="group" aria-label="Today's workout plans">
          {selection.items.map((candidate, index) => {
            const preview = getWorkoutPreview(candidate);
            const label = preview.prerequisite && preview.status === 'available' ? 'Earlier workout due' : todayWorkoutLabels[preview.status];
            return (
              <button
                key={candidate.plan.instanceId || candidate.plan.id}
                type="button"
                aria-pressed={index === selectedIndex}
                onClick={() => setWorkoutSelection({ signature, index })}
              >
                <span>{candidate.plan.name}</span>
                <small data-status={preview.status}>{label}</small>
              </button>
            );
          })}
        </div>
      )}
      {!hasMultipleWorkouts && (!isToday || completed || inProgress) && <span className={`dashboard-preview-label dashboard-preview-label--${completed ? 'completed' : inProgress ? 'progress' : 'upcoming'}`}>{statusLabel}</span>}
      <h3>{item.plan.name}</h3>
      <p className="dashboard-next__day">Week {workout.week} · {workout.day} · {dateLabel(workout.scheduledDate)}</p>
      {prerequisite && <p className="dashboard-next__reason">Complete this workout before the one scheduled for {item.workout.day}, {dateLabel(item.workout.scheduledDate)}.</p>}
      <div className="dashboard-next__estimate"><i className="fa-regular fa-clock" aria-hidden="true" /><span>Est. {workout.estimate}</span></div>
      <Link className="dashboard-start" to={`${item.route}?${workoutSearch}`}>View Workout<i className="fa-solid fa-arrow-right" aria-hidden="true" /></Link>
      <ul className="dashboard-next__exercises" aria-label="Workout exercises">
        {workout.exercises.map((exercise) => (
          <li key={exercise.exerciseId}>
            <img decoding="async" src={exercise.icon} alt="" />
            <div><strong>{exercise.name}</strong><p>{exercise.prescription}</p></div>
          </li>
        ))}
      </ul>
    </section>;
  }

  return <aside className="dashboard-sidebar" aria-label="Workout plan">{card}</aside>;
}

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const [recovered, setRecovered] = useState(false);
  const retryButtonRef = useRef(null);
  const headingRef = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    let inFlight = false;
    const refresh = (manualRetry = false) => {
      if (inFlight) return;
      inFlight = true;
      getDashboard(controller.signal).then((result) => {
        if (controller.signal.aborted) return;
        if (retryButtonRef.current === document.activeElement) headingRef.current?.focus();
        setData(result);
        setError('');
        if (manualRetry) setRecovered(true);
      }).catch(() => {
        if (!controller.signal.aborted) {
          setData(null);
          setError('We couldn’t load your dashboard. Please try again.');
          setRecovered(false);
        }
      }).finally(() => {
        inFlight = false;
        if (manualRetry && !controller.signal.aborted) setRetrying(false);
      });
    };
    const autoRefresh = () => refresh();
    refresh(attempt > 0);
    const refreshTimer = window.setInterval(autoRefresh, 60000);
    window.addEventListener('focus', autoRefresh);
    return () => { controller.abort(); window.clearInterval(refreshTimer); window.removeEventListener('focus', autoRefresh); };
  }, [attempt]);

  const selection = data ? dashboardWorkoutSelection(data.activePlans, data.today) : null;
  const firstWorkout = selection?.mode === 'empty' && data.workoutsCompleted === 0 && !data.recentWorkouts?.length;
  const pending = error ? 'Unavailable' : 'Loading…';
  return <div className="dashboard-page">
    <Navbar activeItem="Dashboard" />
    <main className="dashboard-main">
      <section className="dashboard-welcome" aria-labelledby="dashboard-page-title">
        <div className="dashboard-welcome__content">
          <h1 id="dashboard-page-title" ref={headingRef} tabIndex={-1}>Welcome Back{data?.firstName ? `, ${data.firstName}` : ''}</h1>
          <p className="dashboard-welcome__intro">This week’s activity and your workout schedule.</p>
        </div>
      </section>
      <div className="dashboard-layout">
        <PlanPreview selection={selection} error={error} firstWorkout={firstWorkout} />
        <div className="dashboard-primary">
          <FitnessProfileOnboardingGate />
          {error && (
            <div className="dashboard-error">
              <span role="alert">{error}</span>
              <button ref={retryButtonRef} type="button" aria-disabled={retrying} onClick={() => {
                if (retrying) return;
                setRetrying(true);
                setAttempt((value) => value + 1);
              }}>{retrying ? 'Retrying…' : 'Retry'}</button>
            </div>
          )}
          <p className={recovered ? 'dashboard-recovered' : 'sr-only'} role="status">
            {retrying ? 'Reloading the dashboard.' : recovered ? 'Dashboard updated.' : ''}
          </p>
          <div className="dashboard-stats" aria-busy={!data && !error}>
            <SummaryCard title="Total Workout Time" icon="fa-clock" tone="orange" value={data ? formatNumber(data.totalSeconds / 60) : '—'} unit={data ? 'min' : ''} note={data ? 'This week · Mon–Sun' : pending} />
            <SummaryCard title="Workouts Completed" icon="fa-circle-check" tone="green" value={data ? data.workoutsCompleted : '—'} unit={data ? 'sessions' : ''} note={data ? 'Completed this week' : pending} />
            <SummaryCard title="Current Login Streak" icon="fa-calendar-days" tone="blue" value={data ? data.currentStreak : '—'} unit={data ? 'days' : ''} note={data ? 'Consecutive login days' : pending} />
            <SummaryCard title="Average Accuracy" icon="fa-bullseye" tone="purple" value={data?.averageAccuracy != null ? formatNumber(data.averageAccuracy) : '—'} unit={data?.averageAccuracy != null ? '%' : ''} note={data ? (data.averageAccuracy == null ? 'No accuracy data this week' : 'This week · Excludes plank') : pending} />
          </div>
          <div className="dashboard-analytics"><WorkoutTime data={data} error={!retrying && error} /><LoginStreak data={data} error={error} /></div>
          <RecentWorkouts sessions={data?.recentWorkouts} loading={!data && !error} error={error} />
        </div>
        {!firstWorkout && <section className="dashboard-help"><div><h2>Train on your own</h2><p>Set up a single exercise outside your plan.</p><Link to="/exercises">Browse exercises <i className="fa-solid fa-arrow-right" aria-hidden="true" /></Link></div></section>}
      </div>
    </main>
  </div>;
}
