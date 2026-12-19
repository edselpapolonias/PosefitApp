import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Navbar from '../../components/Navbar';
import { fitnessProfileError, getFitnessProfile } from '../../services/fitnessProfileService';
import { fetchActiveWorkoutPlans } from '../../services/workoutPlanService';
import { workoutPlanCatalogParams, workoutPlanLevels, workoutPlans, workoutPlanSortOptions } from './workoutPlansData';
import { getWorkoutPlanSuggestion } from './workoutPlanRecommendation';
import './WorkoutPlansPage.css';

const filters = ['All Plans', ...workoutPlanLevels];

function PlanFacts({ plan }) {
  const facts = [
    { icon: 'fa-calendar-days', value: plan.workoutDays, label: 'Workout Days' },
    { icon: 'fa-clock', value: plan.duration, label: 'Per Workout' },
    { icon: 'fa-arrows-rotate', value: plan.length, label: 'Plan length' },
  ];

  return (
    <div className="plan-facts">
      {facts.map((fact) => (
        <div className="plan-fact" key={fact.label}>
          <i className={`fa-solid ${fact.icon}`} aria-hidden="true" />
          <span><strong>{fact.value}</strong><small>{fact.label}</small></span>
        </div>
      ))}
    </div>
  );
}

function ExerciseList({ exercises }) {
  return (
    <div className="plan-exercises">
      {exercises.map((exercise) => (
        <div className="plan-exercise" key={exercise.id}>
          <img decoding="async" className={exercise.id === 'leg-raise' ? 'leg-raise-icon' : ''} src={exercise.icon} alt="" aria-hidden="true" />
          <span>{exercise.name}</span>
        </div>
      ))}
    </div>
  );
}

function PlanCard({ plan, isActive, isRecommended, onViewPlan }) {
  return (
    <article className={`workout-plan-card workout-plan-card--${plan.slug}`}>
      <div className="workout-plan-card__image">
        <img decoding="async" loading="lazy" src={plan.image} alt={plan.imageAlt} />
        <div className="workout-plan-card__labels">
          <span className={`workout-plan-card__level workout-plan-card__level--${plan.level.toLowerCase()}`}>{plan.level}</span>
          {isActive ? (
            <span className="workout-plan-card__active"><i className="fa-solid fa-circle-check" aria-hidden="true" />Active plan</span>
          ) : isRecommended && (
            <span className="workout-plan-card__recommended"><i className="fa-solid fa-star" aria-hidden="true" />Recommended for you</span>
          )}
        </div>
      </div>

      <div className="workout-plan-card__body">
        <div className="workout-plan-card__intro">
          <h2>{plan.title}</h2>
          <p>{plan.description}</p>
        </div>
        <PlanFacts plan={plan} />
        <section className="workout-plan-card__exercises" aria-label={`Exercises included in ${plan.title}`}>
          <h3>Exercises Included</h3>
          <ExerciseList exercises={plan.exercises} />
        </section>
        <button className={isActive || isRecommended ? 'plan-details-button plan-details-button--featured' : 'plan-details-button'} type="button" onClick={() => onViewPlan(plan.detailsRoute)}>
          <span>{isActive ? 'View active plan' : 'View Plan Details'}</span>
          <i className="fa-solid fa-arrow-right" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}

function SuggestionPanel({ profileState, suggestion, activePlanIds, onRetry, onViewPlan, onEditProfile }) {
  if (profileState.status === 'loading') {
    return (
      <section className="workout-suggestion workout-suggestion--status" aria-live="polite">
        <span className="workout-suggestion__status-icon is-loading" aria-hidden="true"><i className="fa-solid fa-spinner" /></span>
        <div><h2>Preparing your plan suggestion</h2><p>Checking your fitness level and preferred workout focus.</p></div>
      </section>
    );
  }

  if (profileState.status === 'error') {
    return (
      <section className="workout-suggestion workout-suggestion--status" role="alert">
        <span className="workout-suggestion__status-icon is-error" aria-hidden="true"><i className="fa-solid fa-circle-exclamation" /></span>
        <div className="workout-suggestion__status-copy"><h2>Personalized suggestion unavailable</h2><p>{profileState.message}</p></div>
        <div className="workout-suggestion__status-actions">
          <button type="button" className="is-secondary" onClick={onEditProfile}>Edit fitness profile</button>
          <button type="button" className="is-primary" onClick={onRetry}>Try again</button>
        </div>
      </section>
    );
  }

  if (suggestion?.status === 'opted_out') return null;

  if (!suggestion || suggestion.status !== 'ready') {
    return (
      <section className="workout-suggestion workout-suggestion--status">
        <span className="workout-suggestion__status-icon" aria-hidden="true"><i className="fa-solid fa-user-pen" /></span>
        <div className="workout-suggestion__status-copy">
          <h2>{suggestion?.status === 'unavailable' ? 'Matching plan unavailable' : 'Complete your fitness profile'}</h2>
          <p>{suggestion?.reason || 'Add your fitness level and workout focus to receive a personalized plan suggestion.'}</p>
        </div>
        <div className="workout-suggestion__status-actions">
          <button type="button" className="is-primary" onClick={onEditProfile}>{suggestion?.status === 'unavailable' ? 'Review profile' : 'Complete profile'}</button>
        </div>
      </section>
    );
  }

  const { plan, considerations } = suggestion;
  const hasConsiderations = considerations.items.length > 0 || Boolean(considerations.notice);
  return (
    <section className={`workout-suggestion${hasConsiderations ? ' workout-suggestion--with-considerations' : ''}`} aria-labelledby="workout-suggestion-title">
      <div className="workout-suggestion__main">
        <div className="workout-suggestion__heading">
          <span className="workout-suggestion__icon" aria-hidden="true"><i className="fa-solid fa-bullseye" /></span>
          <div>
            <h2 id="workout-suggestion-title">Suggested plan — {plan.title}</h2>
          </div>
          <span className={`workout-suggestion__level is-${plan.level.toLowerCase()}`}>{plan.level}</span>
        </div>
        <p className="workout-suggestion__reason">{suggestion.reason}</p>
        <div className="workout-suggestion__facts" aria-label="Suggested plan schedule and duration">
          <span><i className="fa-regular fa-calendar" aria-hidden="true" /><strong>{plan.length}</strong><small>Plan length</small></span>
          <span><i className="fa-solid fa-calendar-days" aria-hidden="true" /><strong>{plan.workoutDays}</strong><small>Workout Days</small></span>
          <span><i className="fa-regular fa-clock" aria-hidden="true" /><strong>{plan.duration}</strong><small>Per workout</small></span>
        </div>
        <div className="workout-suggestion__actions">
          <button type="button" className="is-primary" onClick={() => onViewPlan(plan.detailsRoute)}>
            {activePlanIds.has(plan.slug) ? 'View active plan' : 'View plan details'} <i className="fa-solid fa-arrow-right" aria-hidden="true" />
          </button>
          <button type="button" className="is-secondary" onClick={onEditProfile}><i className="fa-solid fa-pen" aria-hidden="true" />Edit fitness profile</button>
        </div>
      </div>

      {hasConsiderations && (
        <aside className="workout-suggestion__considerations" aria-label="Exercise considerations">
          <div className="workout-suggestion__considerations-title">
            <span aria-hidden="true"><i className="fa-solid fa-shield-heart" /></span>
            <div><h3>Exercise considerations</h3><p>Based on your reported affected areas</p></div>
          </div>
          {considerations.items.map((exercise) => (
            <div className="workout-suggestion__consideration" key={exercise.exerciseId}>
              <h4>{exercise.exerciseName} <span>{exercise.items.map((item) => item.label).join(', ')}</span></h4>
              {exercise.items.map((item) => <p key={item.area}>{item.message}</p>)}
            </div>
          ))}
          <p className="workout-suggestion__notice"><i className="fa-solid fa-circle-info" aria-hidden="true" />{considerations.notice}</p>
        </aside>
      )}
    </section>
  );
}

export default function WorkoutPlansPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const catalogParams = workoutPlanCatalogParams(searchParams);
  const activeFilter = workoutPlanLevels.find((level) => level.toLowerCase() === catalogParams.get('level')) || 'All Plans';
  const sortBy = catalogParams.get('sort') || 'recommended';
  const [profileRequest, setProfileRequest] = useState(0);
  const [profileState, setProfileState] = useState({ status: 'loading', data: null, message: '' });
  const [activePlanIds, setActivePlanIds] = useState(() => new Set());

  useEffect(() => {
    const controller = new AbortController();
    fetchActiveWorkoutPlans(controller.signal)
      .then((plans) => {
        if (!controller.signal.aborted) {
          setActivePlanIds(new Set(plans.filter(({ status }) => status === 'active').map(({ id }) => id)));
        }
      })
      .catch(() => {
        // Plan details still checks availability when the catalog can't confirm it.
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    let active = true;
    setProfileState({ status: 'loading', data: null, message: '' });
    getFitnessProfile()
      .then((data) => {
        if (active) setProfileState({ status: 'ready', data, message: '' });
      })
      .catch((error) => {
        if (!active) return;
        setProfileState({
          status: 'error',
          data: null,
          message: fitnessProfileError(error, 'PoseFit could not load your fitness profile. You can still browse every available plan below.'),
        });
      });

    const handleProfileUpdate = (event) => {
      if (!active) return;
      if (event.detail?.profile) setProfileState({ status: 'ready', data: event.detail, message: '' });
      else setProfileRequest((version) => version + 1);
    };
    window.addEventListener('posefit:fitness-profile-updated', handleProfileUpdate);
    return () => {
      active = false;
      window.removeEventListener('posefit:fitness-profile-updated', handleProfileUpdate);
    };
  }, [profileRequest]);

  const suggestion = useMemo(() => (
    profileState.status === 'ready'
      ? getWorkoutPlanSuggestion(profileState.data?.profile, workoutPlans)
      : null
  ), [profileState]);
  const suggestedPlanId = suggestion?.status === 'ready' ? suggestion.plan.slug : '';

  const visiblePlans = useMemo(() => {
    const matchingPlans = activeFilter === 'All Plans'
      ? workoutPlans
      : workoutPlans.filter((plan) => plan.level === activeFilter);
    if (sortBy === 'name') return [...matchingPlans].sort((a, b) => a.title.localeCompare(b.title));
    if (sortBy === 'duration') return [...matchingPlans].sort((a, b) => Number.parseInt(a.duration, 10) - Number.parseInt(b.duration, 10));
    if (!suggestedPlanId) return matchingPlans;
    return [...matchingPlans].sort((a, b) => Number(b.slug === suggestedPlanId) - Number(a.slug === suggestedPlanId));
  }, [activeFilter, sortBy, suggestedPlanId]);

  const changeCatalogParam = (key, value) => {
    const params = new URLSearchParams(searchParams);
    if (value) params.set(key, value);
    else params.delete(key);
    setSearchParams(params, { replace: true, preventScrollReset: true, flushSync: true });
  };

  const viewPlan = (route) => {
    const catalogSearch = catalogParams.toString();
    navigate(catalogSearch ? `${route}?${catalogSearch}` : route);
  };

  return (
    <div className="workout-plans-page">
      <Navbar activeItem="Workout Plans" />

      <main className="workout-plans-page__main">
        <section className="workout-plans-hero" aria-labelledby="workout-plans-title">
          <div className="workout-plans-hero__content">
            <h1 id="workout-plans-title">Choose Your Workout Plan</h1>
            <p className="workout-plans-hero__intro">Compare the exercises, weekly schedule, and time per workout.</p>
          </div>
        </section>

        <SuggestionPanel
          profileState={profileState}
          suggestion={suggestion}
          activePlanIds={activePlanIds}
          onRetry={() => setProfileRequest((version) => version + 1)}
          onViewPlan={viewPlan}
          onEditProfile={() => navigate('/user', { state: { editFitnessProfile: true } })}
        />

        <section className="workout-plan-controls" aria-label="Filter and sort workout plans">
          <div className="workout-plan-filters" role="group" aria-label="Filter plans by level">
            {filters.map((filter) => (
              <button className={activeFilter === filter ? 'is-active' : ''} type="button" aria-pressed={activeFilter === filter} onClick={() => changeCatalogParam('level', filter === 'All Plans' ? '' : filter.toLowerCase())} key={filter}>{filter}</button>
            ))}
          </div>
          <label className="workout-plan-sort">
            <span>Sort by</span>
            <select value={sortBy} onChange={(event) => changeCatalogParam('sort', event.target.value === 'recommended' ? '' : event.target.value)}>
              {workoutPlanSortOptions.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </section>

        {visiblePlans.length ? (
          <section className="workout-plans-grid" aria-label="Workout plans">
            {visiblePlans.map((plan) => (
              <PlanCard
                key={plan.slug}
                plan={plan}
                isActive={activePlanIds.has(plan.slug)}
                isRecommended={plan.slug === suggestedPlanId}
                onViewPlan={viewPlan}
              />
            ))}
          </section>
        ) : (
          <section className="workout-plans-empty" aria-live="polite">
            <i className="fa-regular fa-calendar-xmark" aria-hidden="true" />
            <h2>No workout plans available</h2>
          </section>
        )}

      </main>
    </div>
  );
}
