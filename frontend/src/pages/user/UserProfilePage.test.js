import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useBlocker, useLocation } from 'react-router-dom';
import UserProfilePage from './UserProfilePage';
import { getFitnessProfile, saveFitnessProfile } from '../../services/fitnessProfileService';

jest.mock('../../components/Navbar', () => () => <div data-testid="navbar" />);
jest.mock('react-router-dom', () => ({ useBlocker: jest.fn(), useLocation: jest.fn() }), { virtual: true });
jest.mock('../../services/fitnessProfileService', () => ({
  getFitnessProfile: jest.fn(),
  saveFitnessProfile: jest.fn(),
  fitnessProfileError: (_error, fallback) => fallback,
}));

const profileData = {
  user: {
    username: 'pose-user',
    firstName: 'Pose',
    lastName: 'User',
    email: '',
    age: 28,
  },
  profile: {
    fitnessLevel: 'intermediate',
    exerciseExperience: '1_to_2_years',
    workoutFocus: 'lower_body',
    physicalLimitations: 'yes',
    affectedAreas: ['knee'],
    onboardingCompleted: true,
  },
  shouldOnboard: false,
};

beforeEach(() => {
  useBlocker.mockReset().mockReturnValue({ state: 'unblocked' });
  useLocation.mockReset().mockReturnValue({ state: null });
  getFitnessProfile.mockReset().mockResolvedValue(profileData);
  saveFitnessProfile.mockReset();
});

test('retries a failed profile load in place', async () => {
  getFitnessProfile.mockRejectedValueOnce(new Error('Unavailable'));
  render(<UserProfilePage />);

  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load your profile');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(screen.getByRole('status')).toHaveTextContent('Loading your profile');
  expect(await screen.findByRole('region', { name: 'Profile overview' })).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(getFitnessProfile).toHaveBeenCalledTimes(2);
});

test('opens the prefilled editor and focuses its heading after retrying a direct edit', async () => {
  useLocation.mockReturnValue({ state: { editFitnessProfile: true } });
  getFitnessProfile.mockRejectedValueOnce(new Error('Unavailable'));
  render(<UserProfilePage />);

  fireEvent.click(await screen.findByRole('button', { name: 'Retry' }));
  expect(await screen.findByRole('heading', { name: 'Edit Profile' })).toHaveFocus();
  expect(screen.getByRole('spinbutton', { name: 'Age' })).toHaveValue(28);
  expect(useBlocker).toHaveBeenLastCalledWith(false);

  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.getByRole('region', { name: 'Profile overview' })).toBeInTheDocument();
});

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});

test('displays profile information and clears old areas when limitations change to No', async () => {
  saveFitnessProfile.mockImplementation(async (payload) => ({
    ...profileData,
    user: { ...profileData.user, age: payload.age },
    profile: {
      ...profileData.profile,
      workoutFocus: payload.workoutFocus,
      physicalLimitations: payload.physicalLimitations,
      affectedAreas: payload.affectedAreas,
    },
  }));
  render(<UserProfilePage />);

  expect((await screen.findAllByText('Pose User')).length).toBeGreaterThan(0);
  expect(screen.getByRole('region', { name: 'Profile overview' })).toBeInTheDocument();
  expect(screen.getByText('Personalized')).toBeInTheDocument();
  expect(screen.getByText('Knee')).toBeInTheDocument();
  expect(screen.getByText('Lower body / Legs and glutes')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Edit Profile/ }));
  fireEvent.click(screen.getByRole('radio', { name: /Core and upper body/ }));
  fireEvent.click(screen.getByRole('radio', { name: 'No' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

  await waitFor(() => expect(saveFitnessProfile).toHaveBeenCalledWith(expect.objectContaining({
    workoutFocus: 'core_upper_body',
    physicalLimitations: 'no',
    affectedAreas: [],
  })));
  expect(await screen.findByText(/Profile Updated Successfully/)).toBeInTheDocument();
  expect(screen.getByText('Core and upper body')).toBeInTheDocument();
  expect(useBlocker).toHaveBeenLastCalledWith(false);
});

test('warns only when the draft differs and keeps it when Cancel is reconsidered', async () => {
  render(<UserProfilePage />);
  fireEvent.click(await screen.findByRole('button', { name: 'Edit Profile' }));
  const age = screen.getByRole('spinbutton', { name: 'Age' });
  expect(useBlocker).toHaveBeenLastCalledWith(false);

  fireEvent.change(age, { target: { value: '29' } });
  expect(useBlocker).toHaveBeenLastCalledWith(true);
  expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(false);
  fireEvent.change(age, { target: { value: '28' } });
  expect(useBlocker).toHaveBeenLastCalledWith(false);
  expect(window.dispatchEvent(new Event('beforeunload', { cancelable: true }))).toBe(true);

  fireEvent.change(age, { target: { value: '29' } });
  const cancel = screen.getByRole('button', { name: 'Cancel' });
  fireEvent.click(cancel);
  const dialog = screen.getByRole('dialog', { name: 'Discard profile changes?' });
  const keep = within(dialog).getByRole('button', { name: 'Keep editing' });
  expect(keep).toHaveFocus();
  fireEvent.click(keep);
  expect(age).toHaveValue(29);

  fireEvent.click(cancel);
  fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
  expect(screen.getByRole('region', { name: 'Profile overview' })).toBeInTheDocument();
  expect(saveFitnessProfile).not.toHaveBeenCalled();
});

test('a blocked route change can be kept or confirmed without saving', async () => {
  const { rerender } = render(<UserProfilePage />);
  fireEvent.click(await screen.findByRole('button', { name: 'Edit Profile' }));
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Age' }), { target: { value: '29' } });

  const reset = jest.fn();
  const proceed = jest.fn();
  useBlocker.mockReturnValue({ state: 'blocked', reset, proceed });
  rerender(<UserProfilePage />);
  fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
  expect(reset).toHaveBeenCalledTimes(1);
  expect(proceed).not.toHaveBeenCalled();

  useBlocker.mockReturnValue({ state: 'unblocked' });
  rerender(<UserProfilePage />);
  useBlocker.mockReturnValue({ state: 'blocked', reset, proceed });
  rerender(<UserProfilePage />);
  fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }));
  expect(proceed).toHaveBeenCalledTimes(1);
  expect(saveFitnessProfile).not.toHaveBeenCalled();
});
