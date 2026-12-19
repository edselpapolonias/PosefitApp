import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import FitnessProfileOnboardingGate, {
  FitnessProfileOnboarding,
  PROFILE_STATUS_RETRY_DELAYS,
} from './FitnessProfileOnboarding';
import { getFitnessProfile, saveFitnessProfile } from '../../services/fitnessProfileService';

jest.mock('../../services/fitnessProfileService', () => ({
  getFitnessProfile: jest.fn(),
  saveFitnessProfile: jest.fn(),
  fitnessProfileError: (_error, fallback) => fallback,
}));

const initialData = {
  user: { age: 21 },
  profile: {
    fitnessLevel: '',
    exerciseExperience: '',
    workoutFocus: '',
    physicalLimitations: '',
    affectedAreas: [],
  },
  shouldOnboard: true,
};

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});

beforeEach(() => {
  localStorage.setItem('user', JSON.stringify({ username: 'new-user' }));
  sessionStorage.clear();
  getFitnessProfile.mockReset();
  saveFitnessProfile.mockReset();
});

test('starts at fitness level and saves the sign-up age without asking for it again', async () => {
  const onComplete = jest.fn();
  saveFitnessProfile.mockResolvedValue({ ...initialData, user: { age: 21 }, shouldOnboard: false });
  render(<FitnessProfileOnboarding initialData={initialData} onComplete={onComplete} />);

  expect(screen.getByRole('dialog')).toHaveAttribute('open');
  expect(screen.getByRole('heading', { name: "What's Your Fitness Level?" })).toHaveFocus();
  expect(screen.getByText('Step 1 of 4')).toBeInTheDocument();
  expect(screen.queryByRole('spinbutton', { name: 'Age' })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();
  const beginner = screen.getByRole('radio', { name: 'Beginner' });
  expect(beginner).toHaveAttribute('type', 'radio');
  expect(beginner.name).toBe(screen.getByRole('radio', { name: 'Intermediate' }).name);
  fireEvent.click(beginner);
  expect(beginner).toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Less than 6 months' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(screen.getByRole('radio', { name: /General fitness \/ Full body/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(screen.getByRole('radio', { name: 'No' }));
  expect(screen.getByText('Step 4 of 4')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Complete Setup' }));

  await waitFor(() => expect(saveFitnessProfile).toHaveBeenCalledWith({
    age: 21,
    fitnessLevel: 'beginner',
    exerciseExperience: 'less_than_6_months',
    workoutFocus: 'full_body',
    physicalLimitations: 'no',
    affectedAreas: [],
  }));
  expect(onComplete).toHaveBeenCalled();
});

test('resumes an older draft deferred at the read-only age step on the first editable question', () => {
  render(<FitnessProfileOnboarding initialData={initialData} draft={{ step: 0, answers: {} }} onComplete={jest.fn()} />);

  expect(screen.getByRole('heading', { name: "What's Your Fitness Level?" })).toHaveFocus();
  expect(screen.getByText('Step 1 of 4')).toBeInTheDocument();
});

test('requires an editable age when it is missing and preserves it when deferring', () => {
  const missingAge = { ...initialData, user: { age: null } };
  const onDefer = jest.fn();
  const setup = render(<FitnessProfileOnboarding initialData={missingAge} onComplete={jest.fn()} onDefer={onDefer} />);

  const age = screen.getByRole('spinbutton', { name: 'Age' });
  const next = screen.getByRole('button', { name: 'Next' });
  expect(age).toHaveValue(null);
  expect(screen.getByText('Step 1 of 5')).toBeInTheDocument();
  expect(next).toBeDisabled();
  fireEvent.change(age, { target: { value: '121' } });
  expect(next).toBeDisabled();
  fireEvent.change(age, { target: { value: '27' } });
  fireEvent.click(next);
  expect(screen.getByText('Step 2 of 5')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Finish later' }));
  const [draft] = onDefer.mock.calls[0];
  setup.unmount();

  render(<FitnessProfileOnboarding initialData={missingAge} draft={draft} onComplete={jest.fn()} />);
  expect(screen.getByRole('heading', { name: "What's Your Fitness Level?" })).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByRole('spinbutton', { name: 'Age' })).toHaveValue(27);
});

test('returns focus to the previously focused element when onboarding closes', () => {
  const { rerender } = render(<button type="button">Dashboard action</button>);
  const dashboardAction = screen.getByRole('button', { name: 'Dashboard action' });
  dashboardAction.focus();

  rerender(<><button type="button">Dashboard action</button><FitnessProfileOnboarding initialData={initialData} onComplete={jest.fn()} /></>);
  const dialog = screen.getByRole('dialog');
  expect(dialog).toContainElement(document.activeElement);
  expect(fireEvent(dialog, new Event('cancel', { cancelable: true }))).toBe(false);

  rerender(<><button type="button">Dashboard action</button></>);
  expect(dashboardAction).toHaveFocus();
});

test('shows an optional fifth step for Yes and allows the disclosure to be skipped', async () => {
  saveFitnessProfile.mockResolvedValue({ ...initialData, shouldOnboard: false });
  render(<FitnessProfileOnboarding initialData={initialData} onComplete={jest.fn()} />);

  fireEvent.click(screen.getByRole('radio', { name: /Intermediate/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(screen.getByRole('radio', { name: '1-2 years' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(screen.getByRole('radio', { name: /Lower body \/ Legs and glutes/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Yes' }));
  expect(screen.getByText('Step 4 of 5')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByRole('heading', { name: 'Which Areas Are Affected?' })).toBeInTheDocument();
  expect(screen.getByText('Step 5 of 5')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Skip this question' }));

  await waitFor(() => expect(saveFitnessProfile).toHaveBeenCalledWith(expect.objectContaining({
    workoutFocus: 'lower_body',
    physicalLimitations: 'yes',
    affectedAreas: [],
  })));
});

test('requires a workout focus before advancing to physical limitations', () => {
  render(<FitnessProfileOnboarding initialData={initialData} onComplete={jest.fn()} />);

  fireEvent.click(screen.getByRole('radio', { name: /Beginner/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Less than 6 months' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));

  expect(screen.getByRole('heading', { name: 'What Would You Like to Focus On?' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
});

test('allows no preference while still completing the required workout-focus step', async () => {
  saveFitnessProfile.mockResolvedValue({ ...initialData, shouldOnboard: false });
  render(<FitnessProfileOnboarding initialData={initialData} onComplete={jest.fn()} />);

  fireEvent.click(screen.getByRole('radio', { name: /Beginner/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Less than 6 months' }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(screen.getByRole('radio', { name: /No preference \/ Prefer not to say/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(screen.getByRole('radio', { name: 'No' }));
  fireEvent.click(screen.getByRole('button', { name: 'Complete Setup' }));

  await waitFor(() => expect(saveFitnessProfile).toHaveBeenCalledWith(expect.objectContaining({
    workoutFocus: 'prefer_not_to_say',
  })));
});

test('keeps answers after a failed save and resumes a deferred draft from the same step', async () => {
  const answeredProfile = {
    ...initialData,
    profile: {
      fitnessLevel: 'beginner',
      exerciseExperience: 'less_than_6_months',
      workoutFocus: 'lower_body',
      physicalLimitations: 'no',
      affectedAreas: [],
    },
  };
  getFitnessProfile.mockResolvedValue(answeredProfile);
  saveFitnessProfile.mockRejectedValueOnce(new Error('Service unavailable'))
    .mockResolvedValueOnce({ ...answeredProfile, shouldOnboard: false });

  const dashboard = render(<FitnessProfileOnboardingGate />);
  await screen.findByRole('dialog');
  for (let step = 0; step < 3; step += 1) {
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  }
  fireEvent.click(screen.getByRole('button', { name: 'Complete Setup' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Please try again');
  expect(screen.getByRole('button', { name: 'Retry save' })).toBeEnabled();
  expect(screen.getByRole('radio', { name: 'No' })).toBeChecked();

  fireEvent.click(screen.getByRole('button', { name: 'Finish later' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Resume setup' })).toHaveFocus();
  dashboard.unmount();

  render(<FitnessProfileOnboardingGate />);
  fireEvent.click(await screen.findByRole('button', { name: 'Resume setup' }));
  expect(screen.getByRole('heading', { name: 'Do You Have Any Physical Limitations?' })).toHaveFocus();
  expect(screen.getByRole('radio', { name: 'No' })).toBeChecked();
  fireEvent.click(screen.getByRole('button', { name: 'Complete Setup' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(saveFitnessProfile).toHaveBeenCalledTimes(2);
  expect(saveFitnessProfile.mock.calls[1]).toEqual(saveFitnessProfile.mock.calls[0]);
  expect(sessionStorage.getItem('posefit-fitness-setup-draft')).toBeNull();
});

test('restores the active question and the selected answer after reloading mid-setup', async () => {
  getFitnessProfile.mockResolvedValue(initialData);
  const firstSession = render(<FitnessProfileOnboardingGate />);
  fireEvent.click(await screen.findByRole('radio', { name: /Beginner/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  fireEvent.click(screen.getByRole('radio', { name: 'Less than 6 months' }));
  firstSession.unmount();

  render(<FitnessProfileOnboardingGate />);
  const experience = await screen.findByRole('radio', { name: 'Less than 6 months' });
  expect(experience).toBeChecked();
  expect(screen.getByText('Step 2 of 4')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Resume setup' })).not.toBeInTheDocument();
  expect(saveFitnessProfile).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'Back' }));
  expect(screen.getByRole('radio', { name: /Beginner/ })).toBeChecked();
});

test('retries temporary profile-status failures before showing onboarding', async () => {
  jest.useFakeTimers();
  getFitnessProfile
    .mockRejectedValueOnce(new Error('temporary failure'))
    .mockRejectedValueOnce(new Error('temporary failure'))
    .mockResolvedValue(initialData);

  render(<FitnessProfileOnboardingGate />);
  expect(screen.getByText('Checking your fitness profile...')).toBeInTheDocument();

  await act(async () => { await Promise.resolve(); });
  await act(async () => {
    jest.advanceTimersByTime(PROFILE_STATUS_RETRY_DELAYS[0]);
    await Promise.resolve();
  });
  await act(async () => {
    jest.advanceTimersByTime(PROFILE_STATUS_RETRY_DELAYS[1]);
    await Promise.resolve();
  });

  expect(getFitnessProfile).toHaveBeenCalledTimes(3);
  expect(screen.getByRole('heading', { name: "What's Your Fitness Level?" })).toBeInTheDocument();
  jest.useRealTimers();
});

test('shows an inline retry while keeping the dashboard action usable', async () => {
  jest.useFakeTimers();
  getFitnessProfile.mockRejectedValue(new Error('service unavailable'));
  const browse = jest.fn();
  render(<><FitnessProfileOnboardingGate /><button type="button" onClick={browse}>Browse workouts</button></>);

  await act(async () => { await Promise.resolve(); });
  await act(async () => {
    jest.advanceTimersByTime(PROFILE_STATUS_RETRY_DELAYS[0]);
    await Promise.resolve();
  });
  await act(async () => {
    jest.advanceTimersByTime(PROFILE_STATUS_RETRY_DELAYS[1]);
    await Promise.resolve();
  });

  expect(screen.getByRole('alert')).toHaveTextContent('Fitness profile unavailable');
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Browse workouts' }));
  expect(browse).toHaveBeenCalledTimes(1);
  getFitnessProfile.mockReset();
  getFitnessProfile.mockResolvedValue({ ...initialData, shouldOnboard: false });
  fireEvent.click(screen.getByRole('button', { name: 'Retry profile check' }));
  await act(async () => { await Promise.resolve(); });

  expect(getFitnessProfile).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  jest.useRealTimers();
});
