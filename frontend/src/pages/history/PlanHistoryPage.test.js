import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import PlanHistoryPage from './PlanHistoryPage';
import { getPlanHistory } from '../../services/historyService';
import { pendingPlanSummaries, stagePlanSummary } from '../../services/pendingPlanSummaries';
import { saveSessionAndGetComparison } from '../../services/sessionHistoryService';

const mockNavigate = jest.fn();

jest.mock('react-router-dom', () => ({
  useParams: () => ({ planInstanceId: '41' }),
  useNavigate: () => mockNavigate,
  Link: ({ to, children, state, ...props }) => <a href={to} {...props}>{children}</a>,
}), { virtual: true });
jest.mock('../../components/Navbar', () => ({ activeItem }) => <div data-testid="navbar">{activeItem}</div>);
jest.mock('../../services/historyService', () => ({ getPlanHistory: jest.fn() }));
jest.mock('../../services/sessionHistoryService', () => ({ saveSessionAndGetComparison: jest.fn() }));
jest.mock('axios', () => ({ post: jest.fn(() => Promise.resolve({ data: {} })), get: jest.fn() }));

const partialPlan = {
  id: 'beginner-full-body',
  instanceId: 41,
  name: 'Beginner Full Body',
  status: 'active',
  startDate: '2026-09-14',
  completedAt: null,
  durationWeeks: 4,
  totalWorkouts: 12,
  completedWorkouts: 0,
  percentage: 0,
  activeWeek: 1,
  completedWorkoutIds: [],
  schedule: [{ id: 'week-1-monday', week: 1, day: 'Monday', date: '2026-09-14' }],
  daySessions: [{
    id: 'plan-41-week-1-monday',
    planInstanceId: 41,
    workoutId: 'week-1-monday',
    week: 1,
    workoutDay: 'Monday',
    scheduledDate: '2026-09-14',
    currentExerciseIndex: 1,
    status: 'active',
    startedAt: '2026-09-14T08:00:00Z',
    updatedAt: '2026-09-14T09:00:00Z',
    exercises: [
      {
        exerciseId: 'squat', name: 'Squat', metricType: 'reps', setsRequired: 3,
        repsPerSet: 10, restSeconds: 60, completedSets: 2,
        results: [{ setNumber: 1 }, { setNumber: 2 }],
      },
      {
        exerciseId: 'push-up', name: 'Push-up', metricType: 'reps', setsRequired: 3,
        repsPerSet: 8, restSeconds: 60, completedSets: 1,
        results: [{ setNumber: 1 }],
      },
      {
        exerciseId: 'plank', name: 'Plank', metricType: 'time', setsRequired: 3,
        durationPerSet: 20, restSeconds: 60, completedSets: 1,
        results: [{ setNumber: 1 }],
      },
    ],
  }],
};

beforeEach(() => {
  localStorage.clear();
  mockNavigate.mockReset();
  getPlanHistory.mockReset();
  getPlanHistory.mockResolvedValue(partialPlan);
  saveSessionAndGetComparison.mockReset();
});

test('renders persisted partial set progress and continues at the exact next circuit step', async () => {
  render(<PlanHistoryPage />);

  expect(await screen.findByRole('heading', { name: 'Beginner Full Body' })).toBeInTheDocument();
  expect(screen.getByTestId('navbar')).toHaveTextContent('History');
  expect(screen.getByText('2 / 3 sets completed')).toBeInTheDocument();
  expect(screen.getAllByText('1 / 3 sets completed')).toHaveLength(2);
  expect(screen.getByText('4 / 9 prescribed sets completed')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: /Continue Workout/ }));

  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith(
    expect.objectContaining({ pathname: '/exercises/push-up/start' }),
    expect.objectContaining({
      state: expect.objectContaining({
        workoutContext: expect.objectContaining({
          planInstanceId: 41,
          workoutId: 'week-1-monday',
          currentExercise: 'push-up',
          currentSet: 2,
          currentRound: 2,
        }),
      }),
    }),
  ));
});

test('retries the same plan after a temporary failure and keeps focus through recovery', async () => {
  let rejectRetry;
  let finishRetry;
  getPlanHistory.mockRejectedValueOnce({ response: { status: 503 } })
    .mockImplementationOnce(() => new Promise((resolve, reject) => { rejectRetry = reject; }))
    .mockImplementationOnce(() => new Promise((resolve) => { finishRetry = resolve; }));
  render(<PlanHistoryPage />);

  const retry = await screen.findByRole('button', { name: 'Retry' });
  retry.focus();
  fireEvent.click(retry);
  expect(screen.getByRole('button', { name: 'Retrying…' })).toBe(retry);
  expect(retry).toHaveFocus();
  expect(retry).toHaveAttribute('aria-disabled', 'true');
  fireEvent.click(retry);
  expect(getPlanHistory).toHaveBeenCalledTimes(2);

  await act(async () => rejectRetry({ response: { status: 503 } }));
  expect(screen.getByRole('button', { name: 'Retry' })).toBe(retry);
  expect(retry).toHaveFocus();
  fireEvent.click(retry);
  await act(async () => finishRetry(partialPlan));

  expect(screen.getByRole('heading', { name: 'Beginner Full Body' })).toHaveFocus();
  expect(screen.getByRole('status')).toHaveTextContent('Plan history updated.');
  expect(getPlanHistory).toHaveBeenLastCalledWith('41', expect.any(AbortSignal));
  expect(mockNavigate).not.toHaveBeenCalled();
});

test('gives users a way back when the plan does not exist', async () => {
  getPlanHistory.mockRejectedValueOnce({ response: { status: 404 } });
  render(<PlanHistoryPage />);

  expect(await screen.findByRole('alert')).toHaveTextContent('This workout plan could not be found.');
  expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Back to By Plan' })).toHaveAttribute('href', '/history');
});

test('averages scored sets and offers individual links only for confirmed summaries', async () => {
  const day = {
    ...partialPlan.daySessions[0],
    status: 'completed',
    savedSummaryIds: ['squat-1'],
    exercises: [{
      ...partialPlan.daySessions[0].exercises[0],
      completedSets: 3,
      results: [
        { setNumber: 1, sessionResultId: 'squat-1', accuracy: 80 },
        { setNumber: 2, sessionResultId: 'squat-2', accuracy: null },
        { setNumber: 3, sessionResultId: 'squat-3', accuracy: 100 },
      ],
    }],
  };
  const plan = { ...partialPlan, daySessions: [day] };
  const result = {
    id: 'squat-3', status: 'completed',
    workoutContext: { planInstanceId: 41, workoutSessionId: day.id },
  };
  localStorage.setItem('user', JSON.stringify({ id: 1 }));
  stagePlanSummary('1', result);
  getPlanHistory.mockResolvedValueOnce(plan).mockResolvedValueOnce({
    ...plan, daySessions: [{ ...day, savedSummaryIds: ['squat-1', 'squat-3'] }],
  });
  saveSessionAndGetComparison
    .mockRejectedValueOnce(new Error('Save unavailable'))
    .mockResolvedValueOnce({ sessionId: 'squat-3' });
  render(<PlanHistoryPage />);

  expect(await screen.findByText(/across 2 scored sets/)).toHaveTextContent('90% across 2 scored sets');
  expect(screen.getByRole('link', { name: /View Set 1 for Squat/ })).toHaveAttribute('href', '/history/session/squat-1');
  expect(screen.getByText('Set 2 summary unavailable')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: /View Set 3/ })).not.toBeInTheDocument();
  const retry = screen.getByRole('button', { name: /Retry saving Set 3 for Squat/ });
  fireEvent.click(retry);
  expect(await screen.findByRole('alert')).toHaveTextContent('Couldn’t confirm the save.');
  expect(pendingPlanSummaries('1', 41)).toEqual([result]);
  fireEvent.click(retry);

  expect(await screen.findByRole('link', { name: /View Set 3 for Squat/ })).toHaveAttribute('href', '/history/session/squat-3');
  expect(saveSessionAndGetComparison).toHaveBeenLastCalledWith(result);
  expect(pendingPlanSummaries('1', 41)).toEqual([]);
});
