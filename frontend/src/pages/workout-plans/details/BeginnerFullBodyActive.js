import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import Navbar from '../../../components/Navbar';
import { BackToWorkoutPlans, PlanWeekTabs } from '../../../components/workout-plans/PlanDetailsShared';
import pushUpPhoto from '../../../images/exercise-card-push-up.png';
import { beginnerScheduleByWeek } from './beginnerFullBodyData';
import { activePlanSchedule, activePlanProgress, addDays, localDateKey } from './beginnerActivePlan';
import {
  readWorkoutDaySession,
  startOrResumeWorkoutDay,
  workoutDaySessionId,
  workoutStepNavigation,
} from '../../../services/workoutDaySessionService';
import './BeginnerFullBodyActive.css';

const shortDate = (date) => date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const fullDate = (date) => date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
const dayNames = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const Icon = ({ name }) => <i className={`fa-solid ${name}`} aria-hidden="true" />;

function EndPlanDialog({ title, triggerRef, ending, error, onCancel, onConfirm }) {
  const dialogRef = useRef(null);
  const keepPlanRef = useRef(null);
  const titleId = useId();
  const descriptionId = useId();
  const [submitted, setSubmitted] = useState(false);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const trigger = triggerRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    keepPlanRef.current.focus();
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if (trigger?.isConnected) trigger.focus();
    };
  }, [triggerRef]);

  const confirm = () => {
    setSubmitted(true);
    onConfirm();
  };

  return (
    <dialog
      ref={dialogRef}
      className="beginner-active__end-dialog"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => {
        event.preventDefault();
        if (!ending) onCancel();
      }}
    >
      <h2 id={titleId}>End {title}?</h2>
      <p id={descriptionId}>This will remove the plan from your active schedule. Completed workouts will stay in History.</p>
      {submitted && error && <p className="beginner-active__end-error" role="alert">{error}</p>}
      <div className="beginner-active__end-buttons">
        <button type="button" ref={keepPlanRef} disabled={ending} onClick={onCancel}>Keep Plan</button>
        <button type="button" disabled={ending} onClick={confirm}>{ending ? 'Ending Plan…' : 'End Plan'}</button>
      </div>
    </dialog>
  );
}

export function ActiveWorkoutPlan({
  plan,
  onEndPlan,
  scheduleByWeek,
  title,
  heroPhoto,
  heroAlt,
  description,
  facts = [],
  ending = false,
  error = '',
}) {
  const navigate = useNavigate();
  const { search, key: locationKey } = useLocation();
  const linkedWorkoutId = new URLSearchParams(search).get('workout');
  const linkedWorkoutRef = useRef(null);
  const endPlanTriggerRef = useRef(null);
  const [confirmingEnd, setConfirmingEnd] = useState(false);
  const weeks = activePlanSchedule(plan, scheduleByWeek);
  const today = new Date();
  const todayKey = localDateKey(today);
  const firstWorkoutDate = weeks[0].workouts[0].date;
  const scheduled = todayKey < localDateKey(firstWorkoutDate);
  const currentWeek = Math.max(1, Math.min(weeks.length, weeks.filter((week) => localDateKey(week.start) <= todayKey).length));
  const linkedWeek = weeks.find(({ workouts }) => workouts.some(({ id }) => id === linkedWorkoutId))?.week;
  const defaultWeek = Math.max(1, Math.min(weeks.length, Number(plan.activeWeek) || currentWeek));
  const [weekSelection, setWeekSelection] = useState(null);
  const selectedWeek = weekSelection && weekSelection.locationKey === locationKey
    ? weekSelection.week
    : linkedWeek || defaultWeek;
  const selectWeek = (week) => setWeekSelection({ locationKey, week });
  const selected = weeks[selectedWeek - 1];
  const progress = activePlanProgress(plan, weeks);
  const nextWorkout = weeks.flatMap(({ workouts }) => workouts).find(({ id }) => id === progress.nextId);
  const nextWorkoutParams = new URLSearchParams(search);
  if (nextWorkout) nextWorkoutParams.set('workout', nextWorkout.id);
  const selectedWorkoutDates = new Set(selected.workouts.map((workout) => localDateKey(workout.date)));

  useEffect(() => {
    const row = linkedWorkoutRef.current;
    if (!row) return;
    row.focus({ preventScroll: true });
    row.scrollIntoView?.({ block: 'start' });
  }, [linkedWorkoutId, linkedWeek, locationKey]);

  const startWorkout = (workout) => {
    const session = startOrResumeWorkoutDay(plan, workout);
    const destination = workoutStepNavigation(session);
    if (!destination) return;
    navigate(
      { pathname: destination.pathname, search: destination.search },
      { state: destination.state },
    );
  };

  return <div className="beginner-active">
    <Navbar activeItem="Workout Plans" />
    <main className="beginner-active__main">
      <section className="beginner-active__hero" aria-labelledby="active-plan-title">
        <div className="beginner-active__photo"><img src={heroPhoto} alt={heroAlt} /></div>
        <div className="beginner-active__intro">
          <BackToWorkoutPlans className="beginner-active__back" />
          <div className="beginner-active__title"><h1 id="active-plan-title">{title}</h1><span>&#9679;&nbsp; {progress.percent === 100 ? 'Completed Plan' : 'Active Plan'}</span></div>
          <p className="beginner-active__week">{scheduled ? `Starts ${firstWorkoutDate.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}` : `Week ${currentWeek} of ${weeks.length}`} <span>&bull;</span> {progress.percent}% Complete</p>
          <div className="beginner-active__hero-progress"><progress value={progress.completed} max={progress.total} aria-label="Overall plan progress" /><span>{progress.completed} / {progress.total} workouts</span></div>
          {nextWorkout && (
            <Link className="beginner-active__next" to={{ search: `?${nextWorkoutParams}` }}>
              <span>
                <strong>Next workout</strong>
                <time dateTime={localDateKey(nextWorkout.date)}>{nextWorkout.day}, {fullDate(nextWorkout.date)}</time>
              </span>
              <Icon name="fa-arrow-right" />
            </Link>
          )}
          <p className="beginner-active__description">{description}</p>
          <div className="beginner-active__facts" aria-label="Plan details">{facts.map((fact) => <span key={fact}>{fact}</span>)}</div>
        </div>
      </section>

      <div className="beginner-active__layout">
        <div className="beginner-active__schedule">
          <PlanWeekTabs
            className="beginner-active__tabs"
            panelId="active-week-panel"
            selectedWeek={selectedWeek}
            weekCount={weeks.length}
            onSelect={selectWeek}
            renderLabel={(week) => {
              const { start, end } = weeks[week - 1];
              return <><strong>Week {week}</strong><span>{shortDate(start)} &ndash; {shortDate(end)}</span></>;
            }}
          />
          <section className="beginner-active__card beginner-active__workouts" id="active-week-panel" role="tabpanel" aria-labelledby={`active-week-panel-tab-${selectedWeek}`} data-week={selectedWeek} tabIndex={0}>
            <header className="beginner-active__workouts-heading">
              <h2>Week {selectedWeek} workouts</h2>
              <Link to="/exercises">Browse exercises <Icon name="fa-arrow-right" /></Link>
            </header>
            {selected.workouts.map((workout) => {
              const completed = progress.completedIds.has(workout.id);
              const ready = workout.id === progress.nextId;
              const inProgress = readWorkoutDaySession(workoutDaySessionId(plan, workout))?.status === 'active'
                || plan.daySessions?.some((session) => session.workoutId === workout.id && session.status === 'active');
              const scheduledLater = ready && todayKey < localDateKey(workout.date);
              const scheduledDateId = scheduledLater ? `scheduled-date-${workout.id}` : undefined;
              const startLabel = scheduledLater ? 'Train early' : 'Start Workout';
              const linked = workout.id === linkedWorkoutId;
              return <article className={`beginner-active__workout${ready ? ' is-ready' : ''}`} key={workout.id} aria-label={`${workout.label}, ${workout.day}`} ref={linked ? linkedWorkoutRef : undefined} tabIndex={linked ? -1 : undefined}>
                <div className="beginner-active__day"><span>{workout.label.replace('DAY', 'Day')}</span><h3>{workout.day}</h3><time dateTime={localDateKey(workout.date)}>{fullDate(workout.date)}</time></div>
                <div className="beginner-active__exercises">{workout.exercises.map((exercise) => <div key={exercise.exerciseId}><img src={exercise.icon} alt="" /><strong>{exercise.name}</strong><span>{exercise.prescription}</span></div>)}</div>
                <div className="beginner-active__workout-action">
                  <div>
                    {scheduledLater && <p id={scheduledDateId} className="beginner-active__scheduled-date">Scheduled for {shortDate(workout.date)}</p>}
                    <button type="button" className={ready ? 'is-ready' : ''} aria-describedby={scheduledDateId} disabled={!ready} onClick={() => ready && startWorkout(workout)}><Icon name={completed ? 'fa-check' : ready ? 'fa-play' : 'fa-lock'} />{completed ? 'Completed' : ready ? inProgress ? 'Resume Workout' : startLabel : 'Upcoming'}</button>
                  </div>
                  <p className="beginner-active__workout-estimate"><Icon name="fa-clock" />Est. time: {workout.estimate}</p>
                </div>
              </article>;
            })}
          </section>
        </div>

        <section className="beginner-active__card beginner-active__calendar">
          <header><h2>Weekly Calendar</h2><div><button onClick={() => selectWeek(currentWeek)}>Today</button><button aria-label="Previous week" disabled={selectedWeek === 1} onClick={() => selectWeek(selectedWeek - 1)}><Icon name="fa-chevron-left" /></button><button aria-label="Next week" disabled={selectedWeek === weeks.length} onClick={() => selectWeek(selectedWeek + 1)}><Icon name="fa-chevron-right" /></button></div></header>
          <div className="beginner-active__calendar-days">{dayNames.map((day, index) => {
            const date = addDays(selected.start, index);
            const isToday = localDateKey(date) === todayKey;
            const training = selectedWorkoutDates.has(localDateKey(date));
            return <div key={day} className={`${training ? 'is-workout' : ''} ${isToday ? 'is-today' : ''}`}><small>{day}</small><time dateTime={localDateKey(date)} aria-current={isToday ? 'date' : undefined} aria-label={`${fullDate(date)}, ${training ? 'Workout day' : 'Rest day'}${isToday ? ', Today' : ''}`}>{date.getDate()}</time><span aria-hidden="true" /></div>;
          })}</div>
          <div className="beginner-active__legend"><span><b />Workout day</span><span><b />Rest day</span><span><b />Today</span></div>
        </section>

        <section className="beginner-active__card beginner-active__progress"><header><h2>Plan Progress</h2><strong>{progress.percent}%</strong></header><progress value={progress.completed} max={progress.total} aria-label="Completed workouts" /><p>{progress.completed} of {progress.total} workouts completed</p><div>{[[progress.weeksCompleted, 'Weeks Completed'], [progress.completed, 'Workouts Completed'], [progress.remaining, 'Remaining Workouts']].map(([value, label]) => <div key={label}><strong>{value}</strong><span>{label}</span></div>)}</div></section>

        <section className="beginner-active__card beginner-active__actions">
          <h2>Plan Actions</h2>
          <div><button type="button" ref={endPlanTriggerRef} onClick={() => setConfirmingEnd(true)}><Icon name="fa-xmark" />End Plan</button></div>
        </section>
      </div>
      {confirmingEnd && <EndPlanDialog title={title} triggerRef={endPlanTriggerRef} ending={ending} error={error} onCancel={() => setConfirmingEnd(false)} onConfirm={onEndPlan} />}
    </main>
  </div>;
}

export default function BeginnerFullBodyActive(props) {
  return <ActiveWorkoutPlan
    {...props}
    scheduleByWeek={beginnerScheduleByWeek}
    title="Beginner Full Body"
    heroPhoto={pushUpPhoto}
    heroAlt="Athlete demonstrating a push-up"
    description="Train your full body with five bodyweight exercises, including squats, push-ups, and planks. No equipment needed."
    facts={['3 Days/Week', '30–45 min', '4 Weeks', 'Beginner']}
  />;
}
