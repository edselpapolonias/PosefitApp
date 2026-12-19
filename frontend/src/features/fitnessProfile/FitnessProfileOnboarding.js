import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getFitnessProfile, saveFitnessProfile, fitnessProfileError } from '../../services/fitnessProfileService';
import { AffectedAreaPicker, ChoiceCards } from './FitnessProfileControls';
import {
  AFFECTED_AREA_OPTIONS,
  EXERCISE_EXPERIENCE_OPTIONS,
  FITNESS_LEVEL_OPTIONS,
  LIMITATION_OPTIONS,
  WORKOUT_FOCUS_OPTIONS,
} from './fitnessProfileOptions';
import './FitnessProfileOnboarding.css';

export const PROFILE_STATUS_RETRY_DELAYS = [500, 1000];
const SETUP_DRAFT_KEY = 'posefit-fitness-setup-draft';

function draftOwner() {
  return JSON.parse(localStorage.getItem('user'))?.username;
}

function readSetupDraft() {
  try {
    const owner = draftOwner();
    const draft = JSON.parse(sessionStorage.getItem(SETUP_DRAFT_KEY));
    return owner && draft?.owner === owner ? draft : null;
  } catch {
    return null;
  }
}

function storeSetupDraft(draft) {
  try {
    const owner = draftOwner();
    if (draft && owner) sessionStorage.setItem(SETUP_DRAFT_KEY, JSON.stringify({ ...draft, owner }));
    else if (readSetupDraft()) sessionStorage.removeItem(SETUP_DRAFT_KEY);
  } catch {
    // The current dashboard still holds the draft when storage is unavailable.
  }
}

function storeActiveSetupDraft(draft) {
  storeSetupDraft({ ...draft, deferred: false });
}

function updateStoredUserAge(age) {
  try {
    const user = JSON.parse(localStorage.getItem('user')) || {};
    localStorage.setItem('user', JSON.stringify({ ...user, age }));
  } catch {
    // The profile is already saved on the server if local storage is unavailable.
  }
}

function isValidAge(value) {
  const age = Number(value);
  return Number.isInteger(age) && age >= 1 && age <= 120;
}

function FitnessProfileOnboarding({ initialData, draft, onComplete, onDefer, onDraftChange }) {
  const dialogRef = useRef(null);
  const headingRef = useRef(null);
  const hasSavedAge = isValidAge(initialData.user?.age);
  const firstStep = hasSavedAge ? 1 : 0;
  const [answers, setAnswers] = useState({
    fitnessLevel: initialData.profile?.fitnessLevel || '',
    exerciseExperience: initialData.profile?.exerciseExperience || '',
    workoutFocus: initialData.profile?.workoutFocus || '',
    physicalLimitations: initialData.profile?.physicalLimitations || '',
    affectedAreas: initialData.profile?.affectedAreas || [],
    ...draft?.answers,
    age: hasSavedAge ? initialData.user.age : (draft?.answers?.age ?? ''),
  });
  const [step, setStep] = useState(() => {
    // Keep the stored step indices so existing drafts can still resume.
    if (!isValidAge(answers.age)) return firstStep;
    return Math.max(firstStep, draft?.step ?? firstStep);
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const lastStep = answers.physicalLimitations === 'yes' ? 5 : 4;
  const totalSteps = lastStep - firstStep + 1;
  const stepNumber = step - firstStep + 1;
  const finalStep = step === lastStep;
  const currentDraft = useMemo(() => {
    const draftAnswers = { ...answers };
    if (hasSavedAge) delete draftAnswers.age;
    return { step, answers: draftAnswers };
  }, [answers, hasSavedAge, step]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);

  useLayoutEffect(() => {
    headingRef.current.focus();
  }, [step]);

  useLayoutEffect(() => {
    onDraftChange?.(currentDraft);
  }, [currentDraft, onDraftChange]);

  const canContinue = useMemo(() => {
    if (step === 0) return isValidAge(answers.age);
    if (step === 1) return Boolean(answers.fitnessLevel);
    if (step === 2) return Boolean(answers.exerciseExperience);
    if (step === 3) return Boolean(answers.workoutFocus);
    if (step === 4) return Boolean(answers.physicalLimitations);
    return true;
  }, [answers, step]);

  const setAnswer = (key, value) => {
    setError('');
    setAnswers((current) => ({
      ...current,
      [key]: value,
      ...(key === 'physicalLimitations' && value !== 'yes' ? { affectedAreas: [] } : {}),
    }));
  };

  const completeSetup = async (affectedAreas = answers.affectedAreas) => {
    setSaving(true);
    setError('');
    try {
      const saved = await saveFitnessProfile({ ...answers, age: Number(answers.age), affectedAreas });
      updateStoredUserAge(saved.user?.age);
      onComplete(saved);
    } catch (saveError) {
      setError(fitnessProfileError(saveError, 'We could not save your fitness profile. Please try again.'));
    } finally {
      setSaving(false);
    }
  };

  const defer = () => {
    if (saving || !onDefer) return;
    onDefer(currentDraft);
  };

  const next = () => {
    if (!canContinue || saving) return;
    if (finalStep) {
      completeSetup(step === 4 ? [] : answers.affectedAreas);
      return;
    }
    setError('');
    setStep((current) => Math.min(current + 1, lastStep));
  };

  const back = () => {
    if (saving) return;
    setError('');
    setStep((current) => Math.max(firstStep, current - 1));
  };

  const steps = [
    {
      title: 'Tell Us Your Age',
      description: 'Enter your age in years, from 1 to 120.',
      content: (
        <div className="fitness-onboarding__age">
          <label htmlFor="fitness-onboarding-age">Age</label>
          <input
            id="fitness-onboarding-age"
            type="number"
            min="1"
            max="120"
            step="1"
            value={answers.age}
            onChange={(event) => setAnswer('age', event.target.value)}
          />
        </div>
      ),
    },
    {
      title: "What's Your Fitness Level?",
      description: 'Select the option that best describes your current exercise experience.',
      content: (
        <ChoiceCards
          label="Fitness level"
          options={FITNESS_LEVEL_OPTIONS}
          value={answers.fitnessLevel}
          onChange={(value) => setAnswer('fitnessLevel', value)}
        />
      ),
    },
    {
      title: 'How Long Have You Been Exercising?',
      description: 'Tell us how long you have regularly participated in exercise activities.',
      content: (
        <ChoiceCards
          label="Exercise experience"
          options={EXERCISE_EXPERIENCE_OPTIONS}
          value={answers.exerciseExperience}
          onChange={(value) => setAnswer('exerciseExperience', value)}
        />
      ),
    },
    {
      title: 'What Would You Like to Focus On?',
      description: 'Choose the training focus you would most like PoseFit to consider when suggesting an available plan.',
      content: (
        <ChoiceCards
          label="Workout focus"
          options={WORKOUT_FOCUS_OPTIONS}
          value={answers.workoutFocus}
          onChange={(value) => setAnswer('workoutFocus', value)}
        />
      ),
    },
    {
      title: 'Do You Have Any Physical Limitations?',
      description: 'Sharing this optional information helps PoseFit display relevant exercise considerations.',
      content: (
        <ChoiceCards
          compact
          label="Physical limitations"
          options={LIMITATION_OPTIONS}
          value={answers.physicalLimitations}
          onChange={(value) => setAnswer('physicalLimitations', value)}
        />
      ),
    },
    {
      title: 'Which Areas Are Affected?',
      description: 'Select any areas that may affect exercise. You may select more than one or skip this question.',
      content: (
        <AffectedAreaPicker
          options={AFFECTED_AREA_OPTIONS}
          value={answers.affectedAreas}
          onChange={(value) => setAnswer('affectedAreas', value)}
        />
      ),
    },
  ];
  const currentStep = steps[step];

  return (
    <dialog
      ref={dialogRef}
      className="fitness-onboarding__modal"
      aria-labelledby="fitness-onboarding-title"
      aria-describedby="fitness-onboarding-description"
      onCancel={(event) => { event.preventDefault(); defer(); }}
    >
      <header className="fitness-onboarding__header">
        <div>
          <span>Fitness Profile Setup</span>
          <strong>Step {stepNumber} of {totalSteps}</strong>
        </div>
        <div className="fitness-onboarding__progress" aria-hidden="true">
          <span style={{ width: `${(stepNumber / totalSteps) * 100}%` }} />
        </div>
      </header>

      <div className="fitness-onboarding__body">
        <div className="fitness-onboarding__heading">
          <span aria-hidden="true"><i className="fa-solid fa-user-check" /></span>
          <div>
            <h1 id="fitness-onboarding-title" ref={headingRef} tabIndex={-1}>{currentStep.title}</h1>
            <p id="fitness-onboarding-description">{currentStep.description}</p>
          </div>
        </div>
        {currentStep.content}
        {error && <p className="fitness-onboarding__error" role="alert">{error}</p>}
      </div>

      <footer className="fitness-onboarding__actions">
        {onDefer && <button type="button" className="is-skip fitness-onboarding__defer" onClick={defer} disabled={saving}>Finish later</button>}
        <div>
          {step > firstStep && <button type="button" className="is-secondary" onClick={back} disabled={saving}>Back</button>}
          {step === 5 && (
            <button type="button" className="is-skip" onClick={() => {
              setAnswer('affectedAreas', []);
              completeSetup([]);
            }} disabled={saving}>
              Skip this question
            </button>
          )}
          <button
            type="button"
            className="is-primary"
            onClick={next}
            disabled={!canContinue || saving}
          >
            {saving ? 'Saving...' : finalStep ? (error ? 'Retry save' : 'Complete Setup') : 'Next'}
          </button>
        </div>
      </footer>
    </dialog>
  );
}

export default function FitnessProfileOnboardingGate() {
  const [requestVersion, setRequestVersion] = useState(0);
  const [gateState, setGateState] = useState({ status: 'idle', profileData: null, message: '' });
  const [draft, setDraft] = useState(readSetupDraft);
  const [deferred, setDeferred] = useState(() => Boolean(draft && draft.deferred !== false));
  const resumeButton = useRef(null);
  const focusResume = useRef(false);

  useLayoutEffect(() => {
    if (deferred && focusResume.current && resumeButton.current) {
      resumeButton.current.focus();
      focusResume.current = false;
    }
  }, [deferred]);

  useEffect(() => {
    let active = true;
    let retryTimer;
    if (!localStorage.getItem('user')) return undefined;

    setGateState({ status: 'loading', profileData: null, message: '' });
    const loadProfileStatus = (attempt = 0) => {
      getFitnessProfile()
        .then((data) => {
          if (!active) return;
          setGateState({
            status: data.shouldOnboard ? 'onboarding' : 'complete',
            profileData: data,
            message: '',
          });
          if (!data.shouldOnboard) storeSetupDraft(null);
        })
        .catch((requestError) => {
          if (!active) return;
          if (attempt < PROFILE_STATUS_RETRY_DELAYS.length) {
            retryTimer = window.setTimeout(
              () => loadProfileStatus(attempt + 1),
              PROFILE_STATUS_RETRY_DELAYS[attempt],
            );
            return;
          }
          setGateState({
            status: 'error',
            profileData: null,
            message: fitnessProfileError(
              requestError,
              'Check your connection and try again to load your profile.',
            ),
          });
        });
    };
    loadProfileStatus();

    return () => {
      active = false;
      window.clearTimeout(retryTimer);
    };
  }, [requestVersion]);

  const checkingProfile = gateState.status === 'loading';
  if (checkingProfile && requestVersion === 0) {
    return <p className="fitness-profile-notice__checking" role="status">Checking your fitness profile...</p>;
  }

  if (checkingProfile || gateState.status === 'error') {
    return (
      <section className="fitness-profile-notice">
        <div role={checkingProfile ? 'status' : 'alert'}>
          <h2>{checkingProfile ? 'Checking your fitness profile...' : 'Fitness profile unavailable'}</h2>
          <p>{checkingProfile ? 'You can keep using your dashboard while we check.' : gateState.message}</p>
        </div>
        <button type="button" aria-disabled={checkingProfile} onClick={() => {
          if (!checkingProfile) setRequestVersion((version) => version + 1);
        }}>
          {checkingProfile ? 'Checking…' : 'Retry profile check'}
        </button>
      </section>
    );
  }

  if (gateState.status !== 'onboarding' || !gateState.profileData) return null;
  if (deferred) {
    return (
      <section className="fitness-profile-notice" aria-labelledby="fitness-setup-paused">
        <div>
          <h2 id="fitness-setup-paused">Fitness profile setup paused</h2>
          <p>You can continue where you left off or browse your dashboard now.</p>
        </div>
        <button ref={resumeButton} type="button" onClick={() => setDeferred(false)}>Resume setup</button>
      </section>
    );
  }
  return (
    <FitnessProfileOnboarding
      initialData={gateState.profileData}
      draft={draft}
      onDraftChange={storeActiveSetupDraft}
      onDefer={(currentDraft) => {
        storeSetupDraft({ ...currentDraft, deferred: true });
        focusResume.current = true;
        setDraft(currentDraft);
        setDeferred(true);
      }}
      onComplete={() => {
        storeSetupDraft(null);
        setGateState({ status: 'complete', profileData: null, message: '' });
      }}
    />
  );
}

export { FitnessProfileOnboarding };
