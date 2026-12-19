import React, { useRef } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Navbar from '../../components/Navbar';
import squatPhoto from '../../images/exercise-card-squat.png';
import pushUpPhoto from '../../images/exercise-card-push-up.png';
import plankPhoto from '../../images/exercise-card-plank.png';
import lungePhoto from '../../images/exercise-card-lunge.png';
import legRaisePhoto from '../../images/exercise-leg-raise.png';
import squatAnatomy from '../../images/anatomy-squat.png';
import pushUpAnatomy from '../../images/anatomy-push-up.png';
import plankAnatomy from '../../images/anatomy-plank.png';
import lungeAnatomy from '../../images/anatomy-lunge.png';
import legRaiseAnatomy from '../../images/anatomy-leg-raise.png';
import './ExerciseSelectionPage.css';

const exercises = [
  {
    id: 'squat', name: 'Squat', category: 'Lower Body', tone: 'orange', anatomy: squatAnatomy,
    description: 'A lower-body exercise with both feet planted.',
    muscles: ['Quadriceps', 'Hamstrings', 'Glutes'], image: squatPhoto, route: '/exercises/squat',
  },
  {
    id: 'push-up', name: 'Push-up', category: 'Upper Body', tone: 'blue', anatomy: pushUpAnatomy,
    description: 'An upper-body press using your body weight.',
    muscles: ['Chest', 'Shoulders', 'Triceps'], image: pushUpPhoto, route: '/exercises/push-up',
  },
  {
    id: 'plank', name: 'Plank', category: 'Core', tone: 'purple', anatomy: plankAnatomy,
    description: 'A timed hold with your body in a straight line.',
    muscles: ['Core', 'Shoulders', 'Lower Back'], image: plankPhoto, route: '/exercises/plank',
  },
  {
    id: 'lunge', name: 'Lunge', category: 'Lower Body', tone: 'orange', anatomy: lungeAnatomy,
    description: 'A split-stance exercise with reps counted for each leg.',
    muscles: ['Quadriceps', 'Hamstrings', 'Glutes'], image: lungePhoto, route: '/exercises/lunge',
  },
  {
    id: 'leg-raise', name: 'Leg Raise', category: 'Core', tone: 'purple', anatomy: legRaiseAnatomy,
    description: 'A floor exercise that works the core as you lift your legs.',
    muscles: ['Abs', 'Hip Flexors'], image: legRaisePhoto, route: '/exercises/leg-raise',
  },
];

const filters = [
  { key: '', label: `All Exercises (${exercises.length})` },
  { key: 'lower-body', label: 'Lower Body' },
  { key: 'upper-body', label: 'Upper Body' },
  { key: 'core', label: 'Core' },
];

export default function ExerciseSelectionPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const searchRef = useRef(null);
  const activeFilter = filters.find((filter) => filter.key === searchParams.get('category')) || filters[0];
  const searchTerm = searchParams.get('q') || '';
  const query = searchTerm.trim();
  const normalizedSearch = query.toLowerCase();
  const visibleExercises = exercises.filter((exercise) => (
    (!activeFilter.key || exercise.category === activeFilter.label) &&
    [exercise.name, ...exercise.muscles].some((term) => term.toLowerCase().includes(normalizedSearch))
  ));
  const resultCount = visibleExercises.length;
  const resultLabel = resultCount === 1 ? 'exercise' : 'exercises';
  const categoryContext = activeFilter.key ? ` in ${activeFilter.label}` : '';
  const queryContext = query ? ` for “${query}”` : '';

  const updateFilter = (key, value) => {
    const params = new URLSearchParams(searchParams);
    if (value) params.set(key, value);
    else params.delete(key);
    setSearchParams(params, { replace: true, preventScrollReset: true, flushSync: true });
  };

  const clearFilters = () => {
    const params = new URLSearchParams(searchParams);
    params.delete('category');
    params.delete('q');
    setSearchParams(params, { replace: true, preventScrollReset: true, flushSync: true });
    searchRef.current?.focus();
  };

  return (
    <div className="exercise-page">
      <Navbar activeItem="Exercises" />

      <main className="exercise-page__main">
        <section className="exercise-hero" aria-labelledby="exercise-page-title">
          <div className="exercise-hero__copy">
            <h1 id="exercise-page-title">Exercise library</h1>
            <p className="exercise-hero__intro">Choose an exercise and set your reps or hold time before opening the camera.</p>
          </div>
        </section>

        <section className="exercise-toolbar" aria-label="Exercise filters and search">
          <div className="exercise-toolbar__filters">
            {filters.map((filter) => (
              <button
                key={filter.key}
                type="button"
                className={`exercise-filter${activeFilter === filter ? ' exercise-filter--active' : ''}`}
                aria-pressed={activeFilter === filter}
                onClick={() => updateFilter('category', filter.key)}
              >
                {filter.label}
              </button>
            ))}
          </div>
          <label className="exercise-search">
            <i className="fa-solid fa-magnifying-glass" aria-hidden="true" />
            <span className="sr-only">Search exercises by name or muscle</span>
            <input ref={searchRef} type="search" value={searchTerm} onChange={(event) => updateFilter('q', event.target.value)} placeholder="Search by exercise or muscle" />
          </label>
        </section>

        <div className={resultCount ? 'sr-only' : 'exercise-page__empty'}>
          <p role="status" aria-atomic="true">
            {resultCount
              ? `${resultCount} ${resultLabel} found${categoryContext}${queryContext}.`
              : 'No exercises match these filters.'}
          </p>
          {resultCount === 0 && (
            <button className="exercise-page__clear-filters" type="button" onClick={clearFilters}>Clear filters</button>
          )}
        </div>
        {resultCount > 0 && (
          <section className="exercise-grid" aria-label="Available exercises">
            {visibleExercises.map((exercise) => (
              <article className={`exercise-card exercise-card--${exercise.tone} exercise-card--${exercise.id}`} key={exercise.id}>
                <div className="exercise-card__photo">
                  <img decoding="async" loading="lazy" className="exercise-card__photo-image" src={exercise.image} alt={`${exercise.name} exercise demonstration`} />
                  <img decoding="async" loading="lazy" className="exercise-card__anatomy" src={exercise.anatomy} alt={`${exercise.name} primary muscle areas`} />
                </div>
                <div className="exercise-card__content">
                  <h2>{exercise.name}</h2>
                  <span className="exercise-card__category">{exercise.category}</span>
                  <p>{exercise.description}</p>
                  <dl className="exercise-card__muscles">
                    <dt>Primary muscles</dt>
                    <dd>{exercise.muscles.join(', ')}</dd>
                  </dl>
                  <Link className="exercise-card__start" to={{ pathname: exercise.route, search: searchParams.toString() }}>
                    Set up {exercise.name}
                    <i className="fa-solid fa-arrow-right" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </section>
        )}
      </main>
    </div>
  );
}
