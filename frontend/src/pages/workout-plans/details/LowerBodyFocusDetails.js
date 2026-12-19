import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../../../components/Navbar';
import lungePhoto from '../../../images/exercise-card-lunge.png';
import {
  lowerBodyExercises,
  lowerBodyFocusPlan,
  lowerBodyProgression,
  lowerBodyScheduleByWeek,
  lowerBodyWorkoutDays,
} from './lowerBodyFocusData';
import { BackToWorkoutPlans, PlanFact, PlanStartAction, PlanWeekTabs, WorkoutDayCard } from '../../../components/workout-plans/PlanDetailsShared';
import useWorkoutPlanAvailability from '../../../hooks/useWorkoutPlanAvailability';
import StartPlanDialog from '../../../components/workout-plans/StartPlanDialog';
import { ActiveWorkoutPlan } from './BeginnerFullBodyActive';
import { endWorkoutPlan, startLowerBodyPlan } from '../../../services/workoutPlanService';
import './BeginnerFullBodyDetails.css';
import './LowerBodyFocusDetails.css';

const planFacts = [
  { icon: 'fa-calendar-days', value: lowerBodyScheduleByWeek[1].map(({ day }) => day.slice(0, 3)).join(', '), label: 'Workout Days' },
  { icon: 'fa-clock', value: '30\u201340 min', label: 'Per Workout' },
  { icon: 'fa-arrows-rotate', value: '4 Weeks', label: 'Duration' },
  { icon: 'fa-chart-simple', value: 'Intermediate', label: 'Fitness Level' },
];

export default function LowerBodyFocusDetails() {
  const { status: planStatus, activePlan, setActivePlan, retry } = useWorkoutPlanAvailability(lowerBodyFocusPlan.id);
  const scheduleRef = useRef(null);
  const [activeWeek, setActiveWeek] = useState(1);
  const activeSchedule = lowerBodyScheduleByWeek[activeWeek];
  const activeProgression = lowerBodyProgression[activeWeek - 1];
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ending, setEnding] = useState(false);
  const submittingRef = useRef(false);

  const preparePlan = () => {
    setError('');
    setConfirming(true);
  };

  const confirmPlan = async (startDate) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setBusy(true);
    setError('');
    try {
      const plan = await startLowerBodyPlan(startDate);
      if (!plan?.instanceId || plan.id !== lowerBodyFocusPlan.id) throw new Error('Unable to start the plan. Please try again.');
      setActivePlan(plan);
      setConfirming(false);
    } catch (failure) {
      setError(failure.response?.data?.error || (failure.message?.startsWith('You already') ? failure.message : 'Unable to start the plan. Please try again.'));
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };

  const endPlan = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setEnding(true);
    setError('');
    try {
      await endWorkoutPlan(activePlan);
      setActivePlan(null);
      setActiveWeek(1);
    } catch {
      setError('Unable to end the plan. Please try again.');
    } finally {
      submittingRef.current = false;
      setEnding(false);
    }
  };

  if (activePlan) return <ActiveWorkoutPlan
    plan={activePlan}
    onEndPlan={endPlan}
    ending={ending}
    error={error}
    scheduleByWeek={lowerBodyScheduleByWeek}
    title="Lower Body Focus"
    heroPhoto={lungePhoto}
    heroAlt="Athlete demonstrating a forward lunge"
    description="Train your legs and glutes with squats and lunges, plus core work. No equipment needed."
    facts={['3 Days/Week', '30–40 min', '4 Weeks', lowerBodyFocusPlan.level]}
  />;

  return (
    <div className="beginner-detail-page beginner-full-body-detail-page lower-body-detail-page">
      <Navbar activeItem="Workout Plans" />
      {confirming && <StartPlanDialog
        busy={busy}
        error={error}
        onCancel={() => setConfirming(false)}
        onConfirm={confirmPlan}
        planName="Lower Body Focus"
        workoutDays={lowerBodyWorkoutDays}
      />}

      <main className="beginner-detail-page__main">
        <BackToWorkoutPlans className="beginner-detail-page__back" />

        <div className="beginner-detail-layout__primary">
          <section className="beginner-plan-overview" aria-labelledby="lower-body-plan-title">
            <div className="beginner-plan-overview__content">
              <h1 id="lower-body-plan-title">Lower Body Focus</h1>
              <p>Train your legs and glutes with squats and lunges, plus core work. No equipment needed.</p>
              <div className="beginner-plan-overview__facts">
                {planFacts.map((fact) => <PlanFact fact={fact} key={fact.label} />)}
              </div>
              <PlanStartAction status={planStatus} onStart={preparePlan} onRetry={retry} />
            </div>
            <div className="beginner-plan-overview__image">
              <img src={lungePhoto} alt="Athlete demonstrating a forward lunge" />
            </div>
          </section>

          <section className="beginner-schedule" ref={scheduleRef} aria-labelledby="lower-body-schedule-title">
            <header className="beginner-schedule__header">
              <div>
                <h2 id="lower-body-schedule-title">Weekly Schedule (4 Weeks)</h2>
                <p><strong>Week {activeWeek}: {activeProgression.title}.</strong> {activeProgression.text}</p>
              </div>
              <PlanWeekTabs
                className="beginner-week-tabs"
                panelId="lower-body-week-panel"
                selectedWeek={activeWeek}
                weekCount={lowerBodyProgression.length}
                onSelect={setActiveWeek}
              />
            </header>
            <div
              className="beginner-schedule__grid"
              id="lower-body-week-panel"
              key={`lower-body-week-${activeWeek}-panel`}
              role="tabpanel"
              aria-labelledby={`lower-body-week-panel-tab-${activeWeek}`}
              tabIndex={0}
              aria-live="polite"
              data-week={activeWeek}
            >
              {activeSchedule.map((workout) => <WorkoutDayCard workout={workout} key={workout.id} />)}
            </div>
          </section>

          <section className="beginner-exercises-panel" aria-labelledby="lower-body-exercises-title">
            <header className="beginner-section-heading">
              <h2 id="lower-body-exercises-title">Exercises in This Plan</h2>
              <Link to="/exercises">Browse exercises <i className="fa-solid fa-arrow-right" aria-hidden="true" /></Link>
            </header>
            <div className="beginner-exercises-panel__list lower-body-exercises-list">
              {lowerBodyExercises.map((exercise) => (
                <div className="beginner-exercise-summary" key={exercise.id}>
                  <img className={exercise.id === 'leg-raise' ? 'leg-raise-icon' : ''} src={exercise.icon} alt="" aria-hidden="true" />
                  <strong>{exercise.name}</strong>
                  <small>{exercise.focus}</small>
                </div>
              ))}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
