import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { workoutPlanCatalogParams } from '../../pages/workout-plans/workoutPlansData';

export function BackToWorkoutPlans({ className }) {
  const navigate = useNavigate();
  const { search } = useLocation();
  const catalogSearch = workoutPlanCatalogParams(search).toString();
  const route = catalogSearch ? `/workout-plans?${catalogSearch}` : '/workout-plans';

  return <button className={className} type="button" onClick={() => navigate(route)}>
    <i className="fa-solid fa-arrow-left" aria-hidden="true" />Back to Workout Plans
  </button>;
}

export function PlanStartAction({ status, onStart, onRetry }) {
  if (status === 'inactive') {
    return <button className="beginner-start-button" type="button" onClick={onStart}>
      <i className="fa-solid fa-play" aria-hidden="true" />Start This Plan
    </button>;
  }

  return (
    <div className="beginner-plan-availability">
      {status === 'loading' ? (
        <p role="status">Checking plan status…</p>
      ) : (
        <>
          <p role="alert">We couldn’t check your plan status. Check your connection and try again.</p>
          <button className="beginner-start-button" type="button" onClick={onRetry}>Retry loading plan</button>
        </>
      )}
    </div>
  );
}

export function PlanFact({ fact }) {
  return (
    <div className="beginner-detail-fact">
      <i className={`fa-solid ${fact.icon}`} aria-hidden="true" />
      <span>
        <strong>{fact.value}</strong>
        <small>{fact.label}</small>
      </span>
    </div>
  );
}

export function PlanWeekTabs({ className, panelId, selectedWeek, weekCount, onSelect, renderLabel }) {
  const handleKeyDown = (event) => {
    const destinations = {
      ArrowLeft: selectedWeek === 1 ? weekCount : selectedWeek - 1,
      ArrowRight: selectedWeek === weekCount ? 1 : selectedWeek + 1,
      Home: 1,
      End: weekCount,
    };
    const week = destinations[event.key];
    if (!Number.isInteger(week)) return;
    event.preventDefault();
    onSelect(week);
    event.currentTarget.querySelectorAll('[role="tab"]')[week - 1]?.focus();
  };

  return (
    <div className={className} role="tablist" aria-label="Choose workout week" onKeyDown={handleKeyDown}>
      {Array.from({ length: weekCount }, (_, index) => {
        const week = index + 1;
        const selected = week === selectedWeek;
        return (
          <button
            className={selected ? 'is-active' : ''}
            id={`${panelId}-tab-${week}`}
            key={week}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={panelId}
            tabIndex={selected ? 0 : -1}
            onClick={() => onSelect(week)}
          >{renderLabel ? renderLabel(week) : `Week ${week}`}</button>
        );
      })}
    </div>
  );
}

export function WorkoutDayCard({ workout }) {
  return (
    <article className="beginner-day-card">
      <span className="beginner-day-card__label">{workout.label}</span>
      <h3>{workout.day}</h3>
      {workout.focus && <p className="beginner-day-card__focus">{workout.focus}</p>}
      <div className="beginner-day-card__exercises">
        {workout.exercises.map((exercise) => (
          <div className="beginner-day-exercise" key={exercise.id}>
            <img className={exercise.id === 'leg-raise' ? 'leg-raise-icon' : ''} src={exercise.icon} alt="" aria-hidden="true" />
            <span>
              <strong>{exercise.name}</strong>
              <small>{exercise.prescription}</small>
            </span>
          </div>
        ))}
      </div>
      <div className="beginner-day-card__estimate">
        <i className="fa-regular fa-clock" aria-hidden="true" />
        <span>Est. Time: {workout.estimate}</span>
      </div>
    </article>
  );
}
