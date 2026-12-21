import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import PushUpPage from './PushUpPage';

const mockNavigate = jest.fn();

jest.mock('react-router-dom', () => ({
  useLocation: () => ({ search: '' }),
  useNavigate: () => mockNavigate,
}), { virtual: true });

jest.mock('../../../components/Navbar', () => function MockNavbar() {
  return <div data-testid="navbar" />;
});

describe('Push-up configuration', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    sessionStorage.clear();
  });

  test('uses Push-up preset values and submits locked presets to the camera page', () => {
    render(<PushUpPage />);

    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('3')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('8')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('60 sec')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Intermediate/ }));
    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('4')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('10')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Increase Reps per Set' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Continue to Camera' }));
    const submitted = { sets: 4, reps: 10, rest: 60, preset: 'intermediate' };
    expect(JSON.parse(sessionStorage.getItem('posefitPushUpWorkoutConfig'))).toEqual(submitted);
    expect(mockNavigate).toHaveBeenCalledWith('/exercises/push-up/start?sets=4&reps=10&rest=60', {
      state: { workoutConfig: submitted },
    });
  });

  test('keeps Custom values while switching between Overview and Muscles', () => {
    render(<PushUpPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Customize' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase Reps per Set' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase Rest Time' }));
    const demonstration = screen.getByRole('button', { name: 'Watch Demonstration' });
    fireEvent.click(screen.getByRole('tab', { name: 'Muscles' }));

    expect(screen.getByRole('heading', { name: 'Muscles Worked' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Watch Demonstration' })).toBe(demonstration);
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }));
    fireEvent.click(screen.getByRole('button', { name: /Intermediate/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Restore Custom' }));
    expect(screen.getByLabelText('Reps per Set: 9')).toBeInTheDocument();
    expect(screen.getByLabelText('Rest Time: 75 sec')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Increase Sets' })).toBeEnabled();
  });
});
