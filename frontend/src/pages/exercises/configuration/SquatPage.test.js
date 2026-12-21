import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import SquatPage from './SquatPage';

const mockNavigate = jest.fn();

jest.mock('react-router-dom', () => ({
  useLocation: () => ({ search: '' }),
  useNavigate: () => mockNavigate,
}), { virtual: true });

jest.mock('../../../components/Navbar', () => function MockNavbar() {
  return <div data-testid="navbar" />;
});

describe('Squat workout presets', () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    sessionStorage.clear();
  });

  test('predefined presets show their values without editing controls', () => {
    render(<SquatPage />);

    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('3')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('10')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('60 sec')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Decrease Sets' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Increase Rest Time' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Strength/ }));

    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('4')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('8')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('90 sec')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Strength/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: /Beginner/ })).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByRole('button', { name: 'Continue to Camera' }));
    expect(mockNavigate).toHaveBeenCalledWith('/exercises/squat/start?sets=4&reps=8&rest=90', {
      state: { workoutConfig: { sets: 4, reps: 8, rest: 90, preset: 'strength' } },
    });
  });

  test('Custom unlocks editing and Continue to Camera submits the edited values', () => {
    render(<SquatPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Customize' }));
    expect(screen.getByRole('heading', { name: 'Custom settings' })).toHaveFocus();
    expect(screen.getByLabelText('Sets: 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Increase Sets' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Increase Sets' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase Reps per Set' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase Rest Time' }));

    fireEvent.click(screen.getByRole('tab', { name: 'Muscles' }));
    expect(screen.getByRole('heading', { name: 'Muscles Worked' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Overview' }));
    expect(screen.getByLabelText('Sets: 4')).toBeInTheDocument();
    expect(screen.getByLabelText('Reps per Set: 11')).toBeInTheDocument();
    expect(screen.getByLabelText('Rest Time: 75 sec')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Continue to Camera' }));

    const submitted = { sets: 4, reps: 11, rest: 75, preset: 'custom' };
    expect(JSON.parse(sessionStorage.getItem('posefitSquatWorkoutConfig'))).toEqual(submitted);
    expect(mockNavigate).toHaveBeenCalledWith('/exercises/squat/start?sets=4&reps=11&rest=75', {
      state: { workoutConfig: submitted },
    });
  });

  test('switching back to a predefined preset applies its values and hides the steppers', () => {
    render(<SquatPage />);

    fireEvent.click(screen.getByRole('button', { name: 'Customize' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase Sets' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase Reps per Set' }));
    fireEvent.click(screen.getByRole('button', { name: /Endurance/ }));

    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('3')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('15')).toBeInTheDocument();
    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('45 sec')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Increase Reps per Set' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Restore Custom' }));
    expect(screen.getByRole('heading', { name: 'Custom settings' })).toHaveFocus();
    expect(screen.getByLabelText('Sets: 4')).toBeInTheDocument();
    expect(screen.getByLabelText('Reps per Set: 11')).toBeInTheDocument();
    expect(screen.getByLabelText('Rest Time: 60 sec')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Continue to Camera' }));
    expect(mockNavigate).toHaveBeenCalledWith('/exercises/squat/start?sets=4&reps=11&rest=60', {
      state: { workoutConfig: { sets: 4, reps: 11, rest: 60, preset: 'custom' } },
    });
  });

  test('returns from the camera with the selected preset and edited settings', () => {
    const { unmount } = render(<SquatPage />);
    fireEvent.click(screen.getByRole('button', { name: /Strength/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Customize' }));
    fireEvent.click(screen.getByRole('button', { name: 'Increase Sets' }));
    fireEvent.click(screen.getByRole('button', { name: 'Continue to Camera' }));
    unmount();

    render(<SquatPage />);
    expect(screen.getByRole('heading', { name: 'Custom settings' })).toBeInTheDocument();
    expect(screen.getByLabelText('Sets: 5')).toBeInTheDocument();
    expect(screen.getByLabelText('Reps per Set: 8')).toBeInTheDocument();
    expect(screen.getByLabelText('Rest Time: 90 sec')).toBeInTheDocument();
  });

  test('lets keyboard users tab from the selected Muscles tab into its panel', () => {
    render(<SquatPage />);
    expect(screen.getByRole('complementary', { name: 'Tip', exact: true })).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'About this Exercise' })).toBeInTheDocument();
    const overview = screen.getByRole('tab', { name: 'Overview' });
    const muscles = screen.getByRole('tab', { name: 'Muscles' });
    overview.focus();
    fireEvent.keyDown(overview, { key: 'ArrowRight' });

    expect(muscles).toHaveFocus();
    expect(muscles).toHaveAttribute('aria-selected', 'true');
    userEvent.tab();
    const panel = screen.getByRole('tabpanel', { name: 'Muscles' });
    expect(panel).toHaveFocus();
    expect(within(panel).getByRole('heading', { name: 'Muscles Worked' })).toBeInTheDocument();
    expect(screen.getByRole('complementary', { name: 'Muscles Worked' })).toContainElement(panel);
  });

  test('keeps the demonstration in workout setup and ahead of Continue to Camera when changing tabs', () => {
    render(<SquatPage />);
    const workout = screen.getByRole('region', { name: 'Set Your Workout' });
    const demo = within(workout).getByRole('button', { name: 'Watch Demonstration' });
    const start = within(workout).getByRole('button', { name: 'Continue to Camera' });

    expect(demo.compareDocumentPosition(start) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Muscles' }));
    expect(screen.getByRole('button', { name: 'Watch Demonstration' })).toBe(demo);
  });

  test('the compact preset picker updates the same settings used to start the workout', () => {
    render(<SquatPage />);

    const workout = screen.getByRole('region', { name: 'Set Your Workout' });
    const startButton = screen.getByRole('button', { name: 'Continue to Camera' });
    expect(workout).toContainElement(startButton);
    fireEvent.change(screen.getByRole('combobox', { name: 'Workout preset' }), { target: { value: 'strength' } });
    expect(within(screen.getByRole('group', { name: 'Preset settings' })).getByText('8')).toBeInTheDocument();

    fireEvent.click(startButton);
    expect(mockNavigate).toHaveBeenCalledWith('/exercises/squat/start?sets=4&reps=8&rest=90', {
      state: { workoutConfig: { sets: 4, reps: 8, rest: 90, preset: 'strength' } },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Customize' }));
    expect(screen.getByLabelText('Sets: 4')).toBeInTheDocument();
    expect(screen.getByLabelText('Reps per Set: 8')).toBeInTheDocument();
    expect(screen.getByLabelText('Rest Time: 90 sec')).toBeInTheDocument();
  });
});
