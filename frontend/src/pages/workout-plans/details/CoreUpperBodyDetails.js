import React, { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../../../components/Navbar';
import pushUpPhoto from '../../../images/exercise-card-push-up.png';
import {
  coreUpperBodyPlan,
  coreUpperExercises,
  coreUpperProgression,
  coreUpperScheduleByWeek,
  coreUpperWorkoutDays,
} from './coreUpperBodyData';
import { BackToWorkoutPlans, PlanFact, PlanStartAction, PlanWeekTabs, WorkoutDayCard } from '../../../components/workout-plans/PlanDetailsShared';
import useWorkoutPlanAvailability from '../../../hooks/useWorkoutPlanAvailability';
import StartPlanDialog from '../../../components/workout-plans/StartPlanDialog';
import { ActiveWorkoutPlan } from './BeginnerFullBodyActive';
import { endWorkoutPlan, startCoreUpperPlan } from '../../../services/workoutPlanService';
import './BeginnerFullBodyDetails.css';
import './CoreUpperBodyDetails.css';

const planFacts = [
  { icon: 'fa-calendar-days', value: coreUpperScheduleByWeek[1].map(({ day }) => day.slice(0, 3)).join(', '), label: 'Workout Days' },
  { icon: 'fa-clock', value: '25\u201340 min', label: 'Per Workout' },
  { icon: 'fa-arrows-rotate', value: '4 Weeks', label: 'Duration' },
  { icon: 'fa-chart-simple', value: 'Intermediate', label: 'Fitness Level' },
];

export default function CoreUpperBodyDetails() {
  const { status: planStatus, activePlan, setActivePlan, retry } = useWorkoutPlanAvailability(coreUpperBodyPlan.id);
  const scheduleRef = useRef(null);
  const [activeWeek, setActiveWeek] = useState(1);
  const activeSchedule = coreUpperScheduleByWeek[activeWeek];
  const activeProgression = coreUpperProgression[activeWeek - 1];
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
      const plan = await startCoreUpperPlan(startDate);
      if (!plan?.instanceId || plan.id !== coreUpperBodyPlan.id) throw new Error('Unable to start the plan. Please try again.');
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
    scheduleByWeek={coreUpperScheduleByWeek}
    title="Core & Upper Body"
    heroPhoto={pushUpPhoto}
    heroAlt="Athlete demonstrating a push-up"
    description="Train your chest, arms, and core with push-ups, planks, and leg raises. No equipment needed."
    facts={['3 Days/Week', '25–40 min', '4 Weeks', coreUpperBodyPlan.level]}
  />;

  return (
    <div className="beginner-detail-page beginner-full-body-detail-page core-upper-detail-page">
      <Navbar activeItem="Workout Plans" />
      {confirming && <StartPlanDialog
        busy={busy}
        error={error}
        onCancel={() => setConfirming(false)}
        onConfirm={confirmPlan}
        planName="Core & Upper Body"
        workoutDays={coreUpperWorkoutDays}
      />}

      <main className="beginner-detail-page__main">
        <BackToWorkoutPlans className="beginner-detail-page__back" />

        <div className="beginner-detail-layout__primary">
          <section className="beginner-plan-overview" aria-labelledby="core-upper-plan-title">
            <div className="beginner-plan-overview__content">
              <h1 id="core-upper-plan-title">Core &amp; Upper Body</h1>
              <p>Train your chest, arms, and core with push-ups, planks, and leg raises. No equipment needed.</p>
              <div className="beginner-plan-overview__facts">
                {planFacts.map((fact) => <PlanFact fact={fact} key={fact.label} />)}
              </div>
              <PlanStartAction status={planStatus} onStart={preparePlan} onRetry={retry} />
            </div>
            <div className="beginner-plan-overview__image">
              <img src={pushUpPhoto} alt="Athlete demonstrating a push-up" />
            </div>
          </section>

          <section className="beginner-schedule" ref={scheduleRef} aria-labelledby="core-upper-schedule-title">
            <header className="beginner-schedule__header">
              <div>
                <h2 id="core-upper-schedule-title">Weekly Schedule (4 Weeks)</h2>
                <p><strong>Week {activeWeek}: {activeProgression.title}.</strong> {activeProgression.text}</p>
              </div>
              <PlanWeekTabs
                className="beginner-week-tabs"
                panelId="core-upper-week-panel"
                selectedWeek={activeWeek}
                weekCount={coreUpperProgression.length}
                onSelect={setActiveWeek}
              />
            </header>
            <div
              className="beginner-schedule__grid"
              id="core-upper-week-panel"
              key={`core-upper-week-${activeWeek}-panel`}
              role="tabpanel"
              aria-labelledby={`core-upper-week-panel-tab-${activeWeek}`}
              tabIndex={0}
              aria-live="polite"
              data-week={activeWeek}
            >
              {activeSchedule.map((workout) => <WorkoutDayCard workout={workout} key={workout.id} />)}
            </div>
          </section>

          <section className="beginner-exercises-panel" aria-labelledby="core-upper-exercises-title">
            <header className="beginner-section-heading">
              <h2 id="core-upper-exercises-title">Exercises in This Plan</h2>
              <Link to="/exercises">Browse exercises <i className="fa-solid fa-arrow-right" aria-hidden="true" /></Link>
            </header>
            <div className="beginner-exercises-panel__list core-upper-exercises-list">
              {coreUpperExercises.map((exercise) => (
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
