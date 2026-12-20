import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import './StartPlanDialog.css';
import { addDays, localDateKey } from '../../pages/workout-plans/details/beginnerActivePlan';

export function earliestMonday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const value = (type) => parts.find((part) => part.type === type).value;
  const day = new Date(`${value('year')}-${value('month')}-${value('day')}T12:00:00`);
  return addDays(day, (8 - day.getDay()) % 7);
}

export const BEGINNER_WORKOUT_DAYS = [
  { label: 'MON', name: 'Monday', offset: 0 },
  { label: 'WED', name: 'Wednesday', offset: 2 },
  { label: 'FRI', name: 'Friday', offset: 4 },
];

function listDays(days) {
  const names = days.map(({ name }) => name);
  return `${names.slice(0, -1).join(', ')}, and ${names.at(-1)}`;
}

// Same native-dialog lifecycle as the exercise demonstration modal.
export default function StartPlanDialog({
  busy,
  error,
  onCancel,
  onConfirm,
  planName = 'Beginner Full Body',
  workoutDays = BEGINNER_WORKOUT_DAYS,
}) {
  const ref = useRef(null);
  const [selectedDate, setSelectedDate] = useState(() => localDateKey(earliestMonday()));
  const [startDateExpired, setStartDateExpired] = useState(false);
  const minimum = earliestMonday();
  const minimumDate = localDateKey(minimum);
  const selected = new Date(`${selectedDate}T12:00:00`);
  const validDate = selected.getDay() === 1 && selectedDate >= minimumDate && !startDateExpired;
  const dateError = selectedDate && !validDate ? 'Choose a Monday on or after the earliest start date.' : '';
  const changeDate = (value) => {
    setSelectedDate(value);
    setStartDateExpired(false);
  };
  const confirm = () => {
    if (busy || !validDate) return;
    if (selectedDate < localDateKey(earliestMonday())) {
      setStartDateExpired(true);
      return;
    }
    onConfirm(selectedDate);
  };
  const titleId = useId();
  const descriptionId = useId();
  const dateId = useId();
  const dateHintId = useId();
  const dateErrorId = useId();
  useEffect(() => {
    const dialog = ref.current;
    const trigger = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.showModal();
    dialog.querySelector('button').focus();
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);
  const cancel = () => { if (!busy) onCancel(); };
  return createPortal(<dialog ref={ref} className="start-plan-dialog" aria-labelledby={titleId} aria-describedby={descriptionId} aria-modal="true"
    onCancel={(event) => { event.preventDefault(); cancel(); }} onClick={(event) => { if (event.target === event.currentTarget) cancel(); }}>
    <div className="start-plan-dialog__content" aria-busy={busy}>
      <button className="start-plan-dialog__close" aria-label="Close confirmation" disabled={busy} onClick={cancel}><i className="fa-solid fa-xmark" aria-hidden="true" /></button>
      <span className="start-plan-dialog__icon"><i className="fa-regular fa-calendar-check" aria-hidden="true" /></span>
      <h2 id={titleId}>Start {planName}?</h2>
      <p id={descriptionId}>You're about to begin this 4-week workout plan. Your progress will be tracked as you complete each scheduled workout.</p>
      <p className="start-plan-dialog__facts">3 Days/Week <span>•</span> 4 Weeks <span>•</span> 12 Workouts</p>
      <section className="start-plan-dialog__dates" aria-labelledby="plan-date-title">
        <h3 id="plan-date-title">Choose Your Start Date</h3>
        <p id={dateHintId}>Choose a Monday on or after {minimum.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}. Workouts are scheduled every {listDays(workoutDays)}.</p>
        <label className="start-plan-dialog__date-label" htmlFor={dateId}>Start date</label>
        <div className="start-plan-dialog__selector">
          <button type="button" aria-label="Earlier Monday" disabled={busy || !validDate || selectedDate <= minimumDate} onClick={() => changeDate(localDateKey(addDays(selected, -7)))}>&lsaquo;</button>
          <input
            id={dateId}
            type="date"
            min={minimumDate}
            step="7"
            value={selectedDate}
            disabled={busy}
            aria-invalid={Boolean(dateError)}
            aria-describedby={dateError ? `${dateHintId} ${dateErrorId}` : dateHintId}
            onChange={(event) => changeDate(event.target.value)}
          />
          <button type="button" aria-label="Later Monday" disabled={busy || !validDate} onClick={() => changeDate(localDateKey(addDays(selected, 7)))}>&rsaquo;</button>
        </div>
        {dateError && <p id={dateErrorId} role="alert" className="start-plan-dialog__error">{dateError}</p>}
        <p>Your first week</p>
        <div aria-live="polite" aria-atomic="true">
          {validDate ? <div className="start-plan-dialog__preview">{workoutDays.map(({ label, offset }) => {
            const date = addDays(selected, offset);
            return <div key={label}><strong>{label}</strong><time dateTime={localDateKey(date)}>{date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}</time></div>;
          })}</div> : <p>Choose a valid start date to see your first week.</p>}
        </div>
      </section>
      {error && <p className="start-plan-dialog__error" role="alert">{error}</p>}
      <div className="start-plan-dialog__buttons"><button disabled={busy} onClick={cancel}>Cancel</button><button disabled={busy || !validDate} onClick={confirm}>{busy ? 'Starting Plan...' : 'Start Plan'}</button></div>
    </div>
  </dialog>, document.body);
}
