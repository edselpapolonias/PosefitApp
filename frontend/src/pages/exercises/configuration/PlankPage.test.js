import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import PlankPage from './PlankPage';

const mockNavigate = jest.fn();
let mockLocationState;

jest.mock('react-router-dom', () => ({
  useLocation: () => ({ search: '', state: mockLocationState }),
  useNavigate: () => mockNavigate,
}), { virtual: true });

jest.mock('../../../components/Navbar', () => function MockNavbar() {
  return <div data-testid="navbar" />;
});

describe('Plank configuration', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    mockLocationState = undefined;
    sessionStorage.clear();
  });

  test('uses timed Plank presets and submits hold time without a reps value', () => {
    render(<PlankPage />);

    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('3')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('20 sec')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('60 sec')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Reps per Set/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Strength/ }));
    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('4')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('60 sec')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('90 sec')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Increase Hold Time' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Continue to Camera' }));
    const submitted = { sets: 4, hold: 60, rest: 90, preset: 'strength' };
    expect(JSON.parse(sessionStorage.getItem('posefitPlankWorkoutConfig'))).toEqual(submitted);
    expect(mockNavigate).toHaveBeenCalledWith('/exercises/plank/start?sets=4&hold=60&rest=90', {
      state: { workoutConfig: submitted },
    });
  });

  test('reviews the last workout’s hold, sets, and rest before continuing to the camera', () => {
    mockLocationState = { repeatWorkout: { totalSets: 2, holdSecondsPerSet: 40, restSeconds: 45 } };
    render(<PlankPage />);

    expect(screen.getByText('Review your previous workout settings before continuing.')).toBeInTheDocument();
    expect(screen.getByLabelText('Sets: 2')).toBeInTheDocument();
    expect(screen.getByLabelText('Hold Time: 40 sec')).toBeInTheDocument();
    expect(screen.getByLabelText('Rest Time: 45 sec')).toBeInTheDocument();
    expect(mockNavigate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Continue to Camera' }));
    expect(mockNavigate).toHaveBeenCalledWith('/exercises/plank/start?sets=2&hold=40&rest=45', {
      state: { workoutConfig: { sets: 2, hold: 40, rest: 45, preset: 'custom' } },
    });
  });

  test('Custom unlocks timed controls and preserves values across tabs', () => {
    render(<PlankPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Customize' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase Sets' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase Hold Time' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase Rest Time' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Muscles' }));

    expect(screen.getByRole('heading', { name: 'Muscles Worked' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }));
    expect(screen.getByLabelText('Sets: 4')).toBeInTheDocument();
    expect(screen.getByLabelText('Hold Time: 25 sec')).toBeInTheDocument();
    expect(screen.getByLabelText('Rest Time: 75 sec')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Increase Hold Time' })).toBeEnabled();
  });
});
