import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../../../components/Navbar';
import pushUpPhoto from '../../../images/exercise-card-push-up.png';
import {
  beginnerExercises,
  beginnerScheduleByWeek,
  planProgression,
} from './beginnerFullBodyData';
import { BackToWorkoutPlans, PlanFact, PlanStartAction, PlanWeekTabs, WorkoutDayCard } from '../../../components/workout-plans/PlanDetailsShared';
import useWorkoutPlanAvailability from '../../../hooks/useWorkoutPlanAvailability';
import './BeginnerFullBodyDetails.css';
import BeginnerFullBodyActive from './BeginnerFullBodyActive';
import StartPlanDialog from '../../../components/workout-plans/StartPlanDialog';
import { startBeginnerPlan, endWorkoutPlan } from '../../../services/workoutPlanService';

const planFacts = [
  { icon: 'fa-calendar-days', value: beginnerScheduleByWeek[1].map(({ day }) => day.slice(0, 3)).join(', '), label: 'Workout Days' },
  { icon: 'fa-clock', value: '30–45 min', label: 'Per Workout' },
  { icon: 'fa-arrows-rotate', value: '4 Weeks', label: 'Duration' },
  { icon: 'fa-chart-simple', value: 'Beginner', label: 'Fitness Level' },
];

export default function BeginnerFullBodyDetails() {
  const { status: planStatus, activePlan, setActivePlan, retry } = useWorkoutPlanAvailability('beginner-full-body');
  const scheduleRef = useRef(null);
  const [activeWeek, setActiveWeek] = useState(1);
  const activeSchedule = beginnerScheduleByWeek[activeWeek];
  const activeProgression = planProgression[activeWeek - 1];

  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [ending, setEnding] = useState(false);
  const submittingRef = useRef(false);

  const preparePlan = () => { setError(''); setConfirming(true); };
  const confirmPlan = async (startDate) => {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setBusy(true); setError('');
    try {
      const plan = await startBeginnerPlan(startDate);
      if (!plan?.instanceId || plan.id !== 'beginner-full-body') throw new Error('Unable to start the plan. Please try again.');
      setActivePlan(plan);
      setConfirming(false);
    } catch (failure) {
      setError(failure.response?.data?.error || (failure.message?.startsWith('You already') ? failure.message : 'Unable to start the plan. Please try again.'));
    } finally { submittingRef.current = false; setBusy(false); }
  };
  const endPlan = async () => {
    if (submittingRef.current) return;
    submittingRef.current = true; setEnding(true); setError('');
    try {
      await endWorkoutPlan(activePlan);
      setActivePlan(null); setActiveWeek(1);
    } catch { setError('Unable to end the plan. Please try again.'); }
    finally { submittingRef.current = false; setEnding(false); }
  };

  if (activePlan) return <BeginnerFullBodyActive plan={activePlan} onEndPlan={endPlan} ending={ending} error={error} />;

  return (
    <div className="beginner-detail-page beginner-full-body-detail-page">
      <Navbar activeItem="Workout Plans" />
      {confirming && <StartPlanDialog busy={busy} error={error} onCancel={() => setConfirming(false)} onConfirm={confirmPlan} />}

      <main className="beginner-detail-page__main">
        <BackToWorkoutPlans className="beginner-detail-page__back" />

        <div className="beginner-detail-layout__primary">
          <section className="beginner-plan-overview" aria-labelledby="beginner-plan-title">
            <div className="beginner-plan-overview__content">
              <h1 id="beginner-plan-title">Beginner Full Body</h1>
              <p>Train your full body with five bodyweight exercises, including squats, push-ups, and planks. No equipment needed.</p>
              <div className="beginner-plan-overview__facts">
                {planFacts.map((fact) => <PlanFact fact={fact} key={fact.label} />)}
              </div>
              <PlanStartAction status={planStatus} onStart={preparePlan} onRetry={retry} />
            </div>
            <div className="beginner-plan-overview__image">
              <img src={pushUpPhoto} alt="Athlete demonstrating a push-up" />
            </div>
          </section>

          <section className="beginner-schedule" ref={scheduleRef} aria-labelledby="beginner-schedule-title">
            <header className="beginner-schedule__header">
              <div>
                <h2 id="beginner-schedule-title">Weekly Schedule (4 Weeks)</h2>
                <p><strong>Week {activeWeek}: {activeProgression.title}.</strong> {activeProgression.text}</p>
              </div>
              <PlanWeekTabs
                className="beginner-week-tabs"
                panelId="beginner-week-panel"
                selectedWeek={activeWeek}
                weekCount={planProgression.length}
                onSelect={setActiveWeek}
              />
            </header>
            <div
              className="beginner-schedule__grid"
              id="beginner-week-panel"
              key={`beginner-week-${activeWeek}-panel`}
              role="tabpanel"
              aria-labelledby={`beginner-week-panel-tab-${activeWeek}`}
              tabIndex={0}
              aria-live="polite"
              data-week={activeWeek}
            >
              {activeSchedule.map((workout) => <WorkoutDayCard workout={workout} key={workout.id} />)}
            </div>
          </section>

          <section className="beginner-exercises-panel" aria-labelledby="beginner-exercises-title">
            <header className="beginner-section-heading">
              <h2 id="beginner-exercises-title">Exercises in This Plan</h2>
              <Link to="/exercises">Browse exercises <i className="fa-solid fa-arrow-right" aria-hidden="true" /></Link>
            </header>
            <div className="beginner-exercises-panel__list">
              {beginnerExercises.map((exercise) => (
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
