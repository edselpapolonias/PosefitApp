import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import ProgressPage from './ProgressPage';
import { getProgress } from '../../services/progressService';

jest.mock('../../components/Navbar', () => ({ activeItem }) => <div data-testid="navbar">{activeItem}</div>);
jest.mock('../../services/progressService', () => ({ getProgress: jest.fn() }));
jest.mock('react-router-dom', () => ({
  Link: ({ to, state, children, ...props }) => <a href={to} data-back-to={state?.backTo} {...props}>{children}</a>,
  useSearchParams: () => {
    const [params, setParams] = jest.requireActual('react').useState(() => new URLSearchParams());
    return [params, (next) => setParams(next)];
  },
}), { virtual: true });
jest.mock('react-chartjs-2', () => ({
  Line: ({ 'aria-label': label }) => <canvas role="img" data-testid="line-chart" aria-label={label} />,
  Bar: ({ 'aria-label': label }) => <canvas role="img" data-testid="bar-chart" aria-label={label} />,
  Doughnut: ({ 'aria-label': label, 'aria-describedby': describedBy }) => <canvas role="img" data-testid="doughnut-chart" aria-label={label} aria-describedby={describedBy} />,
}));

function response(range = '30d') {
  return {
    range,
    stats: { averageAccuracy: 91, activeDays: 2, dayCount: range === '7d' ? 7 : 30, sessions: 3, totalDuration: 900, totalReps: 45, consistencyPercentage: 7 },
    comparison: range === 'all' ? null : {
      periodDays: range === '7d' ? 7 : 30,
      averageAccuracy: { delta: 4, direction: 'up', previous: 87 },
      activeDays: { delta: 1, direction: 'up', previous: 1 },
      sessions: { delta: 1, direction: 'up', previous: 2 },
      totalDuration: { delta: 300, direction: 'up', previous: 600 },
      totalReps: { delta: 15, direction: 'up', previous: 30 },
    },
    charts: {
      interval: 'day',
      accuracy: [
        { date: '2026-09-29', label: 'Sep 29', value: 90 },
        { date: '2026-09-30', label: 'Sep 30', value: 91 },
      ],
      workoutTime: [{ date: '2026-09-30', label: 'Sep 30', seconds: 900 }],
    },
    consistency: { activeDays: 2, dayCount: 30, percentage: 7, longestStreak: 2, days: [{ date: '2026-09-30', status: 'completed' }] },
    highlights: {
      bestAccuracy: { sessionId: 'best-session', completedAt: '2026-09-30T10:00:00Z', value: 96, unit: '%' },
      longestWorkout: { sessionId: 'long-session', completedAt: '2026-09-29T10:00:00Z', value: 600, unit: 'seconds' },
      mostReps: { sessionId: 'rep-session', completedAt: '2026-09-28T10:00:00Z', value: 30, unit: 'reps' },
    },
    exercises: ['squat', 'push-up', 'plank', 'lunge', 'leg-raise'].map((exercise) => ({
      exercise,
      name: exercise === 'push-up' ? 'Push-up' : exercise === 'leg-raise' ? 'Leg Raise' : exercise[0].toUpperCase() + exercise.slice(1),
      averageAccuracy: 90,
      totalReps: exercise === 'plank' ? null : 10,
      totalHoldTime: exercise === 'plank' ? 60 : null,
      setsCompleted: 3,
      sessions: 1,
      trend: [{ date: '2026-09-30', value: 90 }],
    })),
    accuracyDistribution: { total: 3, categories: [
      { key: 'good', label: 'Good', count: 2, color: '#28b463' },
      { key: 'fair', label: 'Fair', count: 1, color: '#f5a623' },
      { key: 'needs-work', label: 'Needs Work', count: 0, color: '#ef5b5b' },
    ] },
    banner: { tone: 'positive', title: "You're improving!", message: 'Accuracy improved using real comparison data.' },
  };
}

beforeEach(() => {
  getProgress.mockReset();
  getProgress.mockImplementation((range) => Promise.resolve(response(range)));
});

test('renders persisted progress data, all exercises, and exact highlight links', async () => {
  render(<ProgressPage />);

  expect(await screen.findByRole('heading', { name: 'Progress' })).toBeInTheDocument();
  expect(await screen.findByText('Leg Raise')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Exercise Sessions' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Longest Workout Streak' })).toBeInTheDocument();
  expect(getProgress).toHaveBeenCalledWith('30d', expect.any(AbortSignal));
  expect(screen.getByTestId('navbar')).toHaveTextContent('Progress');
  expect(screen.getByText((content, element) => element.tagName === 'STRONG' && element.textContent === '91%')).toBeInTheDocument();
  expect(screen.queryByText('Sit-up')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'View Best Form Accuracy session summary' })).toHaveAttribute('href', '/history/session/best-session');
  expect(screen.getByRole('link', { name: 'View Longest Workout session summary' })).toHaveAttribute('href', '/history/session/long-session');
  expect(screen.getByRole('link', { name: 'View Most Reps in a Workout session summary' })).toHaveAttribute('href', '/history/session/rep-session');
  expect(screen.getByRole('img', { name: 'Form accuracy over time for 30 days' })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Workout time in minutes for 30 days' })).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Form accuracy distribution for 30 days, 3 scored sessions' })).toHaveAccessibleDescription(expect.stringContaining('Good'));
  const accuracy = screen.getByText('View form accuracy data').closest('details');
  const workoutTime = screen.getByText('View workout time data').closest('details');
  expect(within(accuracy).getByText('91%')).toBeInTheDocument();
  expect(within(workoutTime).getByText('15')).toBeInTheDocument();
});

test('one range selector reloads the synchronized snapshot', async () => {
  render(<ProgressPage />);
  await screen.findByText('Leg Raise');

  fireEvent.click(screen.getByRole('button', { name: '7 Days' }));

  await waitFor(() => expect(getProgress).toHaveBeenLastCalledWith('7d', expect.any(AbortSignal)));
  expect(screen.getByRole('button', { name: '7 Days' })).toHaveAttribute('aria-pressed', 'true');
  expect(await screen.findByText('2 / 7')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Form accuracy over time for 7 days' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'View Best Form Accuracy session summary' })).toHaveAttribute('data-back-to', '/progress?range=7d');
});

test('exercise trends chart scored values and preserve a genuine zero score', async () => {
  const snapshot = response();
  snapshot.exercises[0].trend = [
    { date: '2026-09-27', value: 82 },
    { date: '2026-09-28', value: null },
    { date: '2026-09-29', value: 90 },
  ];
  snapshot.exercises[1].trend = [{ date: '2026-09-29', value: 0 }];
  snapshot.exercises[2].trend = [{ date: '2026-09-29', value: null }];
  getProgress.mockResolvedValue(snapshot);
  render(<ProgressPage />);

  const table = within(await screen.findByRole('table', { name: 'Exercise progress' }));
  expect(table.getByRole('img', { name: 'Squat form accuracy trend: 82, 90 percent' })).toBeInTheDocument();
  expect(table.getByRole('img', { name: 'Push-up form accuracy trend: 0 percent' })).toBeInTheDocument();
  expect(within(table.getByRole('row', { name: /Plank/ })).getByText('No accuracy data')).toBeInTheDocument();
});

test('daily activity exposes the visible calendar dates and statuses for the selected range', async () => {
  const allTime = response('all');
  allTime.consistency.days = Array.from({ length: 45 }, (_, index) => ({
    date: new Date(Date.UTC(2026, 7, index + 1)).toISOString().slice(0, 10),
    status: index === 3 ? 'completed' : index === 4 ? 'partial' : 'missed',
  }));
  getProgress.mockImplementation((range) => Promise.resolve(range === 'all' ? allTime : response(range)));
  render(<ProgressPage />);

  const summary = await screen.findByText('View daily activity');
  expect(summary.closest('details')).not.toHaveAttribute('open');
  fireEvent.click(screen.getByRole('button', { name: 'All Time', exact: true }));
  expect(await screen.findByText('Showing the most recent 42 of 45 days')).toBeInTheDocument();
  fireEvent.click(screen.getByText('View daily activity'));

  const rows = within(screen.getByRole('table', { name: 'Daily activity for the most recent 42 days' }));
  expect(rows.getAllByRole('row')).toHaveLength(43);
  expect(rows.queryByRole('rowheader', { name: 'Aug 3, 2026' })).not.toBeInTheDocument();
  expect(rows.getByRole('row', { name: 'Aug 4, 2026 Completed' })).toBeInTheDocument();
  expect(rows.getByRole('row', { name: 'Aug 5, 2026 Partial' })).toBeInTheDocument();
  expect(rows.getByRole('row', { name: 'Sep 14, 2026 Missed' })).toBeInTheDocument();
});

test('retains focus during Retry and announces Progress recovery', async () => {
  let finishRetry;
  getProgress.mockRejectedValueOnce(new Error('Service unavailable'))
    .mockImplementationOnce(() => new Promise((resolve) => { finishRetry = resolve; }));
  render(<ProgressPage />);

  const retry = await screen.findByRole('button', { name: 'Retry' });
  retry.focus();
  fireEvent.click(retry);
  expect(screen.getByRole('button', { name: 'Retrying…' })).toBe(retry);
  expect(retry).toHaveFocus();
  expect(screen.getByRole('status')).toHaveTextContent('Reloading your progress.');

  await act(async () => finishRetry(response()));

  expect(screen.getByRole('heading', { name: 'Progress', exact: true })).toHaveFocus();
  expect(screen.getByRole('status')).toHaveTextContent('Progress updated.');
});

test('shows one scored period as a dated result even when the score is zero', async () => {
  const snapshot = response();
  snapshot.charts.accuracy = [
    { date: '2026-09-28', label: 'Sep 28', value: null },
    { date: '2026-09-29', label: 'Sep 29', value: 0 },
    { date: '2026-09-30', label: 'Sep 30', value: null },
  ];
  getProgress.mockResolvedValue(snapshot);
  render(<ProgressPage />);

  const heading = await screen.findByRole('heading', { name: 'Avg. Form Accuracy' });
  const card = heading.closest('article');
  expect(card.querySelector('strong')).toHaveTextContent('0%');
  expect(within(card).getByText('Sep 29, 2026')).toBeInTheDocument();
  expect(screen.queryByRole('img', { name: /form accuracy over time/i })).not.toBeInTheDocument();
  expect(screen.getByRole('img', { name: /workout time in minutes/i })).toBeInTheDocument();
});

test('empty ranges offer all-time history and direct new users to the exercise library', async () => {
  getProgress.mockImplementation((range) => {
    const snapshot = response(range);
    return Promise.resolve({ ...snapshot, stats: { ...snapshot.stats, sessions: 0 } });
  });
  render(<ProgressPage />);

  expect(await screen.findByRole('heading', { name: 'No workouts in this range' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Show all time' }));
  expect(screen.getByRole('button', { name: 'All Time', exact: true })).toHaveFocus();

  expect(await screen.findByRole('heading', { name: 'No completed workouts yet' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Browse exercises' })).toHaveAttribute('href', '/exercises');
  expect(screen.queryByRole('img', { name: /Workout time in minutes/ })).not.toBeInTheDocument();
});
