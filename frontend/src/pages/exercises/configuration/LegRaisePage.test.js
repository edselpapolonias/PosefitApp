import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import LegRaisePage from './LegRaisePage';

const mockNavigate = jest.fn();

jest.mock('react-router-dom', () => ({
  useLocation: () => ({ search: '' }),
  useNavigate: () => mockNavigate,
}), { virtual: true });

jest.mock('../../../components/Navbar', () => function MockNavbar() {
  return <div data-testid="navbar" />;
});

describe('Leg Raise configuration', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    sessionStorage.clear();
  });

  test('applies Leg Raise presets and submits locked repetition values to the camera page', () => {
    render(<LegRaisePage />);

    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('3')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('10')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('60 sec')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Strength/ }));
    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('4')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('15')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('90 sec')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Increase Reps per Set' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Continue to Camera' }));
    const submitted = { sets: 4, reps: 15, rest: 90, preset: 'strength' };
    expect(JSON.parse(sessionStorage.getItem('posefitLegRaiseWorkoutConfig'))).toEqual(submitted);
    expect(mockNavigate).toHaveBeenCalledWith('/exercises/leg-raise/start?sets=4&reps=15&rest=90', {
      state: { workoutConfig: submitted },
    });
  });

  test('Custom values remain editable and persist while switching information tabs', () => {
    render(<LegRaisePage />);

    fireEvent.click(screen.getByRole('button', { name: 'Customize' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase Sets' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase Reps per Set' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase Rest Time' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Muscles' }));

    expect(screen.getByRole('heading', { name: 'Muscles Worked' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }));
    expect(screen.getByLabelText('Sets: 4')).toBeInTheDocument();
    expect(screen.getByLabelText('Reps per Set: 11')).toBeInTheDocument();
    expect(screen.getByLabelText('Rest Time: 75 sec')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Increase Reps per Set' })).toBeEnabled();
  });
});
