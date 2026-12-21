import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import DashboardPage from './DashboardPage';
import { getDashboard } from '../../services/dashboardService';

jest.mock('../../services/dashboardService');
jest.mock('../../components/Navbar', () => ({ activeItem }) => <nav>{activeItem}</nav>);
jest.mock('react-router-dom', () => ({ Link: ({ to, children, ...props }) => <a href={to} {...props}>{children}</a> }), { virtual: true });

const data = {
  firstName: 'Alex', totalSeconds: 1800, workoutsCompleted: 2,
  averageAccuracy: 91, currentStreak: 2, bestStreak: 4,
  today: '2026-09-07', activePlans: [],
  days: Array.from({ length: 7 }, (_, index) => ({ date: `2026-09-${String(7 + index).padStart(2, '0')}`, seconds: index === 0 ? 1800 : 0, loggedIn: index < 2 })),
};

const planInfo = {
  'beginner-full-body': { name: 'Beginner Full Body', instanceId: 1, workoutId: 'week-1-monday', day: 'Monday' },
  'lower-body-focus': { name: 'Lower Body Focus', instanceId: 2, workoutId: 'lower-body-week-1-tuesday', day: 'Tuesday' },
  'core-upper-body': { name: 'Core & Upper Body', instanceId: 3, workoutId: 'core-upper-week-1-monday', day: 'Monday' },
};

function activePlan(id, date, options = {}) {
  const info = planInfo[id];
  return {
    id,
    name: info.name,
    instanceId: info.instanceId,
    status: 'active',
    activatedAt: `2026-09-01T0${info.instanceId}:00:00Z`,
    completedWorkoutIds: options.completed ? [info.workoutId] : [],
    daySessions: options.inProgress ? [{ workoutId: info.workoutId, status: 'active' }] : [],
    schedule: [{ id: info.workoutId, week: 1, day: info.day, date }],
  };
}

beforeEach(() => jest.clearAllMocks());

test('renders real statistics and a workout-plan empty state without fake exercises', async () => {
  getDashboard.mockResolvedValue(data);
  render(<DashboardPage />);
  expect(await screen.findByRole('heading', { name: /Welcome Back, Alex/ })).toBeInTheDocument();
  expect(within(screen.getByRole('region', { name: 'Total Workout Time' })).getByText('30')).toBeInTheDocument();
  expect(within(screen.getByRole('region', { name: 'Average Accuracy' })).getByText('91')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: /Workout minutes this week: Mon 30, Tue 0/ })).toBeInTheDocument();
  expect(screen.getByText('No recent workouts yet')).toBeInTheDocument();
  expect(screen.getByText('Complete your first workout and it will appear here.')).toBeInTheDocument();
  const planCard = screen.getByRole('complementary', { name: 'Workout plan' });
  expect(screen.getByRole('region', { name: 'Current Login Streak' })).toBeInTheDocument();
  expect(within(planCard).getByRole('heading', { name: 'No Active Plan' })).toBeInTheDocument();
  expect(within(planCard).getByRole('link', { name: /Browse Workout Plans/ })).toHaveAttribute('href', '/workout-plans');
  expect(within(planCard).queryByText(/Squat|Push-up|Plank|Lunge|Leg Raise/)).not.toBeInTheDocument();
  expect(screen.queryByText(/Calories Burned|kcal/)).not.toBeInTheDocument();
});

test('puts a single exercise next to workout plans for a first workout', async () => {
  getDashboard.mockResolvedValue({ ...data, workoutsCompleted: 0, recentWorkouts: [] });
  render(<DashboardPage />);

  const planCard = screen.getByRole('complementary', { name: 'Workout plan' });
  expect(await within(planCard).findByRole('heading', { name: 'Start your first workout' })).toBeInTheDocument();
  expect(within(planCard).getByRole('link', { name: 'Choose an exercise' })).toHaveAttribute('href', '/exercises');
  expect(within(planCard).getByRole('link', { name: 'Browse Workout Plans' })).toHaveAttribute('href', '/workout-plans');
  expect(screen.queryByRole('link', { name: 'Browse exercises' })).not.toBeInTheDocument();
});

test('makes each full date and login status available in the streak calendar', async () => {
  getDashboard.mockResolvedValue(data);
  render(<DashboardPage />);

  const streak = within(screen.getByRole('region', { name: 'Login Streak', exact: true }));
  const calendar = await streak.findByRole('list', { name: 'Daily logins this week' });
  const days = within(calendar).getAllByRole('listitem');
  expect(days).toHaveLength(7);
  expect(within(days[0]).getByText('Monday, September 7, logged in')).toBeInTheDocument();
  expect(within(days[1]).getByText('Tuesday, September 8, logged in')).toBeInTheDocument();
  expect(within(days[6]).getByText('Sunday, September 13, no login recorded')).toBeInTheDocument();
});

test('uses a neutral indicator for a missing streak when the rest of the dashboard loads', async () => {
  getDashboard.mockResolvedValue({ ...data, currentStreak: null, bestStreak: null });
  render(<DashboardPage />);

  const unavailable = await screen.findByText('Streak unavailable');
  const result = unavailable.closest('.dashboard-streak__result');
  expect(result).toHaveClass('dashboard-streak__result--neutral');
  expect(result.querySelector('.fa-circle-check')).not.toBeInTheDocument();
  expect(screen.queryByText('Longest streak:', { exact: false })).not.toBeInTheDocument();
});

test('shows at most three real recent sessions with exact summary links and no calories', async () => {
  getDashboard.mockResolvedValue({
    ...data,
    recentWorkouts: [
      {
        id: 'newest-squat', exercise: 'squat', exerciseName: 'Squat', metricType: 'reps',
        completedAt: '2026-09-12T10:32:00Z', duration: 681, setsCompleted: 3,
        accuracy: 94, totalReps: 30, totalHoldTime: null, configuration: { totalSets: 3, repsPerSet: 10 }, analysis: {},
      },
      {
        id: 'timed-plank', exercise: 'plank', exerciseName: 'Plank', metricType: 'time',
        completedAt: '2026-09-11T09:00:00Z', duration: 70, setsCompleted: 3,
        accuracy: null, totalReps: null, totalHoldTime: 60, configuration: { totalSets: 3, holdSecondsPerSet: 20 }, analysis: {},
      },
      {
        id: 'per-leg-lunge', exercise: 'lunge', exerciseName: 'Lunge', metricType: 'reps',
        completedAt: '2026-09-10T09:00:00Z', duration: 95, setsCompleted: 1,
        accuracy: 0, totalReps: 16, totalHoldTime: null, configuration: { totalSets: 1, repsPerSet: 8, perLeg: true }, analysis: { perLegCounts: { left: 8, right: 8 } },
      },
      {
        id: 'fourth-leg-raise', exercise: 'leg-raise', exerciseName: 'Leg Raise', metricType: 'reps',
        completedAt: '2026-09-09T09:00:00Z', duration: 90, setsCompleted: 1,
        accuracy: 90, totalReps: 10, configuration: {}, analysis: {},
      },
    ],
  });
  render(<DashboardPage />);

  expect(await screen.findByText('Squat')).toBeInTheDocument();
  expect(screen.getByText('30 reps')).toBeInTheDocument();
  expect(screen.getByText('11:21')).toBeInTheDocument();
  expect(screen.getByText('01:00 hold')).toBeInTheDocument();
  expect(screen.getByText('8 reps each leg')).toBeInTheDocument();
  expect(screen.getByText('No data')).toBeInTheDocument();
  expect(screen.getByText('0%')).toBeInTheDocument();
  expect(screen.queryByText('Leg Raise')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: /View Squat session summary/ })).toHaveAttribute('href', '/history/session/newest-squat');
  expect(screen.getByRole('link', { name: 'Workout history' })).toHaveAttribute('href', '/history');
  expect(screen.queryByText(/kcal|calories/i)).not.toBeInTheDocument();
});

test('shows every exercise from the plan definition for the workout scheduled on the actual date', async () => {
  getDashboard.mockResolvedValue({ ...data, activePlans: [activePlan('beginner-full-body', data.today)] });
  render(<DashboardPage />);

  await screen.findByRole('heading', { name: "Today's Workout" });
  const card = screen.getByRole('complementary', { name: 'Workout plan' });
  expect(within(card).getByRole('heading', { name: "Today's Workout" })).toBeInTheDocument();
  expect(within(card).getByRole('heading', { name: 'Beginner Full Body' })).toBeInTheDocument();
  const exerciseList = within(card).getByRole('list', { name: 'Workout exercises' });
  const rows = within(exerciseList).getAllByRole('listitem');
  expect(rows).toHaveLength(3);
  [
    ['Squat', '3 sets × 10 reps'],
    ['Push-up', '3 sets × 8 reps'],
    ['Plank', '3 sets × 20 sec'],
  ].forEach(([name, target], index) => {
    expect(within(rows[index]).getByText(name)).toBeInTheDocument();
    expect(within(rows[index]).getByText(target)).toBeInTheDocument();
    expect(rows[index].querySelectorAll('img')).toHaveLength(1);
  });
  expect(within(card).getByRole('link', { name: 'View Workout' })).toHaveAttribute('href', '/workout-plans/beginner-full-body?workout=week-1-monday');
  expect(within(card).queryByRole('button', { name: 'Next workout plan' })).not.toBeInTheDocument();
});

test.each([
  ['in progress', { inProgress: true }, 'In progress'],
  ['due today', {}, 'Due today'],
])('leads with the workout %s when another same-day workout is completed', async (_status, options, statusLabel) => {
  getDashboard.mockResolvedValue({
    ...data,
    activePlans: [
      activePlan('beginner-full-body', data.today, { completed: true }),
      activePlan('core-upper-body', data.today, options),
    ],
  });
  render(<DashboardPage />);

  const picker = await screen.findByRole('group', { name: "Today's workout plans" });
  const card = screen.getByRole('complementary', { name: 'Workout plan' });
  const [actionable, completed] = within(picker).getAllByRole('button');
  expect(actionable).toHaveAccessibleName(`Core & Upper Body ${statusLabel}`);
  expect(actionable).toHaveAttribute('aria-pressed', 'true');
  expect(completed).toHaveAccessibleName('Beginner Full Body Completed');
  expect(completed).toHaveAttribute('aria-pressed', 'false');
  expect(within(card).getByRole('heading', { name: 'Core & Upper Body' })).toBeInTheDocument();
  expect(within(card).getByText('Leg Raise')).toBeInTheDocument();
  expect(within(card).getByRole('link', { name: 'View Workout' })).toHaveAttribute('href', '/workout-plans/core-upper-body?workout=core-upper-week-1-monday');

  fireEvent.click(completed);
  expect(completed).toHaveAttribute('aria-pressed', 'true');
  expect(actionable).toHaveAttribute('aria-pressed', 'false');
  expect(within(card).getByRole('heading', { name: 'Beginner Full Body' })).toBeInTheDocument();
  expect(within(card).getByRole('link', { name: 'View Workout' })).toHaveAttribute('href', '/workout-plans/beginner-full-body?workout=week-1-monday');
});

test('shows the earlier available workout when a scheduled workout depends on it', async () => {
  const monday = activePlan('beginner-full-body', '2026-09-07');
  getDashboard.mockResolvedValue({
    ...data,
    today: '2026-09-09',
    activePlans: [{
      ...monday,
      startDate: '2026-09-07',
      schedule: [...monday.schedule, { id: 'week-1-wednesday', week: 1, day: 'Wednesday', date: '2026-09-09' }],
    }],
  });
  render(<DashboardPage />);

  await screen.findByRole('heading', { name: 'Next Available Workout' });
  const card = screen.getByRole('complementary', { name: 'Workout plan' });
  expect(within(card).getByText('Week 1 · Monday · Sep 7')).toBeInTheDocument();
  expect(within(card).getByText('Complete this workout before the one scheduled for Wednesday, Sep 9.')).toBeInTheDocument();
  expect(within(card).getByRole('link', { name: 'View Workout' })).toHaveAttribute('href', '/workout-plans/beginner-full-body?workout=week-1-monday');
});

test('automatically selects the plan scheduled on today\'s actual date', async () => {
  getDashboard.mockResolvedValue({
    ...data,
    today: '2026-09-08',
    activePlans: [
      activePlan('beginner-full-body', '2026-09-09'),
      activePlan('lower-body-focus', '2026-09-08'),
    ],
  });
  render(<DashboardPage />);

  await screen.findByRole('heading', { name: 'Lower Body Focus' });
  const card = screen.getByRole('complementary', { name: 'Workout plan' });
  expect(within(card).getByRole('heading', { name: "Today's Workout" })).toBeInTheDocument();
  expect(within(card).getByText('3 sets × 8 reps each leg')).toBeInTheDocument();
  expect(within(card).getByRole('link', { name: 'View Workout' })).toHaveAttribute('href', '/workout-plans/lower-body-focus?workout=lower-body-week-1-tuesday');
  expect(within(card).queryByRole('button', { name: 'Next workout plan' })).not.toBeInTheDocument();
});

test('does not treat a future start as today just because the weekday matches', async () => {
  getDashboard.mockResolvedValue({
    ...data,
    today: '2026-09-07',
    activePlans: [activePlan('beginner-full-body', '2026-09-14')],
  });
  render(<DashboardPage />);

  await screen.findByRole('heading', { name: 'Up Next' });
  const card = screen.getByRole('complementary', { name: 'Workout plan' });
  expect(within(card).queryByRole('heading', { name: "Today's Workout" })).not.toBeInTheDocument();
  expect(within(card).getByText('Week 1 · Monday · Sep 14')).toBeInTheDocument();
  expect(within(card).getByRole('link', { name: 'View Workout' })).toHaveAttribute('href', '/workout-plans/beginner-full-body?workout=week-1-monday');
});

test('chooses the nearest future workout when no active plan is scheduled today', async () => {
  getDashboard.mockResolvedValue({
    ...data,
    today: '2026-09-06',
    activePlans: [
      activePlan('lower-body-focus', '2026-09-08'),
      activePlan('beginner-full-body', '2026-09-07'),
    ],
  });
  render(<DashboardPage />);

  await screen.findByRole('heading', { name: 'Up Next' });
  const card = screen.getByRole('complementary', { name: 'Workout plan' });
  expect(within(card).getByRole('heading', { name: 'Up Next' })).toBeInTheDocument();
  expect(within(card).getByRole('heading', { name: 'Beginner Full Body' })).toBeInTheDocument();
  expect(within(card).getByText('Rest Day · Up Next')).toBeInTheDocument();
  expect(within(card).getByRole('link', { name: 'View Workout' })).toHaveAttribute('href', '/workout-plans/beginner-full-body?workout=week-1-monday');
});

test('shows loading placeholders and distinguishes missing accuracy from recorded zero', async () => {
  let resolve;
  getDashboard.mockReturnValue(new Promise((done) => { resolve = done; }));
  render(<DashboardPage />);
  expect(screen.getAllByText('Loading…')).toHaveLength(4);
  expect(screen.queryByText('0')).not.toBeInTheDocument();
  resolve({ ...data, totalSeconds: 0, workoutsCompleted: 0, averageAccuracy: null });
  expect(await screen.findByText('No accuracy data this week')).toBeInTheDocument();
  const accuracy = screen.getByRole('region', { name: 'Average Accuracy' });
  expect(within(accuracy).getByText('—')).toBeInTheDocument();
  getDashboard.mockResolvedValue({ ...data, averageAccuracy: 0 });
  fireEvent(window, new Event('focus'));
  await waitFor(() => expect(within(accuracy).getByText('0')).toBeInTheDocument());
});

test('handles backend errors and retries without fabricated zero metrics', async () => {
  let finishRetry;
  getDashboard.mockRejectedValueOnce(new Error('offline'))
    .mockImplementationOnce(() => new Promise((resolve) => { finishRetry = resolve; }));
  render(<DashboardPage />);
  expect(await screen.findByRole('alert')).toHaveTextContent('couldn’t load');
  expect(screen.getAllByRole('alert')).toHaveLength(1);
  expect(screen.queryByRole('region', { name: 'Workout Time (Minutes)' })).not.toBeInTheDocument();
  expect(screen.queryByText('Recent workouts unavailable')).not.toBeInTheDocument();
  expect(screen.queryByRole('list', { name: 'Daily logins this week' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Browse exercises' })).toHaveAttribute('href', '/exercises');
  const retry = screen.getByRole('button', { name: 'Retry' });
  retry.focus();
  fireEvent.click(retry);
  expect(retry).toHaveFocus();
  expect(retry).toHaveAttribute('aria-disabled', 'true');
  expect(screen.getByRole('status')).toHaveTextContent('Reloading the dashboard.');
  fireEvent.click(retry);
  finishRetry(data);
  expect(await screen.findByRole('heading', { name: /Welcome Back, Alex/ })).toHaveFocus();
  expect(screen.getByRole('img', { name: /Workout minutes this week/ })).toBeInTheDocument();
  expect(screen.getByText('Dashboard updated.')).toHaveAttribute('role', 'status');
  expect(getDashboard).toHaveBeenCalledTimes(2);
});
