import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import SessionSummaryPage from './SessionSummaryPage';
import { fetchSessionCoachFeedback } from '../../services/aiCoachService';
import { saveSessionAndGetComparison } from '../../services/sessionHistoryService';

let mockSession;
let mockWorkoutOutcome;
const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
  useLocation: () => ({ state: { sessionResult: mockSession } }),
  Link: ({ to, children }) => <a href={to}>{children}</a>,
}), { virtual: true });
jest.mock('../../components/Navbar', () => () => null);
jest.mock('../../services/aiCoachService', () => ({ fetchSessionCoachFeedback: jest.fn() }));
jest.mock('../../services/sessionHistoryService', () => ({ saveSessionAndGetComparison: jest.fn() }));
jest.mock('../../services/workoutDaySessionService', () => ({
  recordWorkoutSetResult: () => mockWorkoutOutcome,
  workoutProgress: (session) => session?.exercises || [],
  finishWorkoutDay: jest.fn(),
}));

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear();
  mockNavigate.mockClear();
  saveSessionAndGetComparison.mockReset().mockImplementation(() => new Promise(() => {}));
  fetchSessionCoachFeedback.mockReset().mockResolvedValue(null);
  mockWorkoutOutcome = null;
  mockSession = { id: 'test', exercise: { id: 'squat', name: 'Squat' }, feedback: { feedbackParagraph: 'Session recorded.' },
    formIssues: { 'Not deep enough': 4, 'Uneven leg movement': 2, 'Hold for one second.': 1 } };
});

test('expands Performance Overview after removing the exercise image area', () => {
  mockSession = { ...mockSession, accuracy: 84, correctReps: 8, incorrectReps: 2, status: 'completed' };
  const { container } = render(<SessionSummaryPage />);
  const title = screen.getByRole('heading', { name: 'Squat session summary', level: 1 });
  expect(title.closest('header').nextElementSibling).toBe(screen.getByRole('region', { name: 'Session save' }));
  const overview = screen.getByRole('heading', { name: 'Performance Overview' }).closest('section');
  expect(overview.parentElement).toHaveClass('session-summary__top');
  expect(container.querySelector('.session-summary__exercise-column')).not.toBeInTheDocument();
});

test('shows every issue once even when AI omits it or adds an unknown ID', () => {
  mockSession.feedback.issueFeedback = [{ issueId: 'invented', advice: 'Invented problem' }];
  render(<SessionSummaryPage />);
  const card = screen.getByRole('heading', { name: 'Form Feedback' }).closest('section');
  expect(within(card).getByText('Incomplete Squat Depth')).toBeInTheDocument();
  expect(within(card).getByText('Uneven Leg Movement')).toBeInTheDocument();
  expect(within(card).getByText('Bottom Hold Too Short')).toBeInTheDocument();
  expect(within(card).getByText('4 occurrences')).toBeInTheDocument();
  expect(within(card).queryByText('Invented problem')).not.toBeInTheDocument();
});

test('no issues produces a positive state', () => {
  mockSession.formIssues = [];
  render(<SessionSummaryPage />);
  expect(screen.getByText('Great form! No significant form issues were detected during this session.')).toBeInTheDocument();
});

test('a completed plan set explains when it reaches History and navigates to the next exercise', async () => {
  saveSessionAndGetComparison.mockResolvedValue({ sessionId: 'test', comparison: null });
  mockSession = {
    ...mockSession,
    status: 'completed',
    metricType: 'reps',
    correctReps: 10,
    incorrectReps: 0,
    totalReps: 10,
    setsCompleted: 1,
    setResults: [{ setNum: 1, goodReps: 10 }],
    config: { repsPerSet: 10, totalSets: 1 },
    workoutContext: {
      source: 'workout-plan', workoutSessionId: 'day-1', planName: 'Beginner Full Body',
      detailsRoute: '/workout-plans/beginner-full-body', week: 1, workoutLabel: 'DAY 1',
      currentExercise: 'squat', currentExerciseIndex: 0, currentSet: 1, totalSets: 3, currentRound: 1,
    },
  };
  mockWorkoutOutcome = {
    complete: false,
    session: { currentExerciseIndex: 1, exercises: [
      { exerciseId: 'squat', name: 'Squat', completedSets: 1, setsRequired: 3 },
      { exerciseId: 'push-up', name: 'Push-up', completedSets: 0, setsRequired: 3 },
    ] },
    next: {
      pathname: '/exercises/push-up/start', search: '?workoutSession=day-1',
      state: { workoutConfig: { sets: 1, reps: 8 } },
      workoutContext: { currentExercise: 'push-up', currentExerciseIndex: 1, target: { metricType: 'reps', reps: 8 } },
    },
  };
  render(<SessionSummaryPage />);
  expect(await screen.findByText('Plan sets appear in History after you finish the workout.')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Squat set complete', level: 1 })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'View in History' })).not.toBeInTheDocument();
  const next = screen.getByRole('button', { name: /Next Exercise: Push-up/ });
  expect(screen.getByText('Squat · Set 1 of 3 · Round 1')).toBeInTheDocument();
  fireEvent.click(next);
  expect(mockNavigate).toHaveBeenCalledWith(
    { pathname: '/exercises/push-up/start', search: '?workoutSession=day-1' },
    { state: mockWorkoutOutcome.next.state },
  );
});

test('reports an unconfirmed save and retries the same session without requiring a comparison', async () => {
  mockSession.status = 'completed';
  let rejectInitial;
  saveSessionAndGetComparison
    .mockImplementationOnce(() => new Promise((_, reject) => { rejectInitial = reject; }))
    .mockResolvedValueOnce({ sessionId: 'test', comparison: null });

  render(<SessionSummaryPage />);
  const notice = screen.getByRole('region', { name: 'Session save' });
  expect(within(notice).getByRole('status')).toHaveTextContent('Saving session');
  expect(within(notice).queryByRole('link', { name: 'View in History' })).not.toBeInTheDocument();
  await act(async () => rejectInitial(new Error('offline')));
  expect(within(notice).getByRole('status')).toHaveTextContent('Save couldn’t be confirmed');
  expect(screen.getByRole('heading', { name: 'Performance Overview' })).toBeInTheDocument();
  fireEvent.click(within(notice).getByRole('button', { name: 'Retry save' }));

  const history = await within(notice).findByRole('link', { name: 'View in History' });
  expect(history).toHaveAttribute('href', '/history/session/test');
  expect(within(notice).getByRole('status')).toHaveTextContent('Saved to History');
  expect(saveSessionAndGetComparison).toHaveBeenCalledTimes(2);
  expect(saveSessionAndGetComparison.mock.calls[0][0]).toEqual(saveSessionAndGetComparison.mock.calls[1][0]);
});

test('does not claim a partial session will appear in History', async () => {
  saveSessionAndGetComparison.mockResolvedValue({ sessionId: 'test', comparison: null });
  render(<SessionSummaryPage />);
  expect(screen.getByRole('heading', { name: 'Squat session ended', level: 1 })).toBeInTheDocument();
  expect(await screen.findByText('Partial session saved')).toBeInTheDocument();
  expect(screen.getByText('History lists completed sessions.')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'View in History' })).not.toBeInTheDocument();
});

test('keeps the confirmed History status if a late feedback update fails', async () => {
  mockSession.status = 'completed';
  mockSession.feedback = null;
  const feedback = { feedbackParagraph: 'Keep your remaining reps steady.' };
  fetchSessionCoachFeedback.mockResolvedValue(feedback);
  let confirmInitial;
  saveSessionAndGetComparison
    .mockImplementationOnce(() => new Promise((resolve) => { confirmInitial = resolve; }))
    .mockRejectedValueOnce(new Error('feedback update timed out'));

  render(<SessionSummaryPage />);
  expect(await screen.findByText(feedback.feedbackParagraph)).toBeInTheDocument();
  expect(saveSessionAndGetComparison).toHaveBeenCalledTimes(1);
  await act(async () => confirmInitial({ sessionId: 'test', comparison: null }));
  await waitFor(() => expect(saveSessionAndGetComparison).toHaveBeenCalledTimes(2));
  expect(saveSessionAndGetComparison).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'test', feedback }));
  expect(screen.getByRole('status')).toHaveTextContent('Saved to History');
  expect(screen.queryByRole('button', { name: 'Retry save' })).not.toBeInTheDocument();
});

test('shows an each-leg Lunge target and both recorded leg counts', () => {
  mockSession = {
    ...mockSession,
    exercise: { id: 'lunge', name: 'Lunge' },
    status: 'completed',
    metricType: 'reps',
    correctReps: 16,
    incorrectReps: 0,
    totalReps: 16,
    setsCompleted: 1,
    setResults: [{ setNum: 1, goodReps: 16, perLegReps: { left: 8, right: 8 } }],
    config: { repsPerSet: 8, totalSets: 1, perLeg: true },
    analysis: { perLegCounts: { left: 8, right: 8 } },
    workoutContext: {
      source: 'workout-plan', workoutSessionId: 'lower-day-1', planName: 'Lower Body Focus',
      detailsRoute: '/workout-plans/lower-body-focus', week: 1, workoutLabel: 'DAY 1',
      currentExercise: 'lunge', currentExerciseIndex: 1, currentSet: 1, totalSets: 3,
      currentRound: 1, target: { metricType: 'reps', reps: 8, perLeg: true },
    },
  };

  render(<SessionSummaryPage />);

  expect(screen.getByText('Goal: 8 reps each leg')).toBeInTheDocument();
  expect(screen.getByText('8 left / 8 right (Goal: 8 each)')).toBeInTheDocument();
});
