import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import SessionSummaryPage from './SessionSummaryPage';
import HistorySessionSummaryPage from '../history/HistorySessionSummaryPage';
import { fetchSessionCoachFeedback } from '../../services/aiCoachService';
import { getHistorySession } from '../../services/historyService';
import { pendingPlanSummaries } from '../../services/pendingPlanSummaries';
import { saveSessionAndGetComparison } from '../../services/sessionHistoryService';
import { finishWorkoutDay, recordWorkoutSetResult } from '../../services/workoutDaySessionService';

let mockSession;
let mockWorkoutOutcome;
const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
  useParams: () => ({ sessionId: mockSession.id }),
  useLocation: () => ({ state: { sessionResult: mockSession } }),
  Link: ({ to, children }) => <a href={to}>{children}</a>,
}), { virtual: true });
jest.mock('../../components/Navbar', () => () => null);
jest.mock('../../services/aiCoachService', () => ({ fetchSessionCoachFeedback: jest.fn() }));
jest.mock('../../services/historyService', () => ({ getHistorySession: jest.fn() }));
jest.mock('../../services/sessionHistoryService', () => ({ saveSessionAndGetComparison: jest.fn() }));
jest.mock('../../services/workoutDaySessionService', () => ({
  recordWorkoutSetResult: jest.fn(),
  workoutProgress: (session) => session?.exercises || [],
  finishWorkoutDay: jest.fn(),
}));

beforeEach(() => {
  sessionStorage.clear(); localStorage.clear();
  mockNavigate.mockClear();
  recordWorkoutSetResult.mockReset().mockImplementation(() => mockWorkoutOutcome);
  finishWorkoutDay.mockReset();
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

test.each([
  ['when no flags were recorded', []],
  ['when only an unidentified flag was recorded', [{ label: 'Unmapped observation', count: 1 }]],
])('shows the result before generic feedback %s and offers a review of the previous settings', (_label, formIssues) => {
  mockSession = {
    ...mockSession, status: 'completed', correctReps: 8, incorrectReps: 2,
    formIssues, config: { totalSets: 4, repsPerSet: 8, restSeconds: 90 },
    setResults: [{ setNum: 1, goodReps: 8, badReps: 2 }],
  };
  render(<SessionSummaryPage />);
  const overview = screen.getByRole('heading', { name: 'Performance Overview' });
  const feedback = screen.getByRole('region', { name: 'Session Feedback' });
  expect(overview.compareDocumentPosition(feedback) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(within(overview.closest('section')).getByRole('link', { name: 'Repeat Workout' })).toHaveAttribute('href', '/exercises/squat');
  const breakdown = screen.getByRole('table', { name: 'Set breakdown' });
  expect(within(breakdown).getByRole('columnheader', { name: 'Attempts not counted' })).toBeInTheDocument();
  expect(breakdown).toHaveAccessibleDescription(/Uncounted attempts can lower accuracy/);
});

test('shows every issue once even when AI omits it or adds an unknown ID', () => {
  mockSession = { ...mockSession, correctReps: 8, incorrectReps: 5 };
  mockSession.feedback.issueFeedback = [{ issueId: 'invented', advice: 'Invented problem' }];
  render(<SessionSummaryPage />);
  const card = screen.getByRole('region', { name: 'Session Feedback' });
  expect(screen.getByRole('region', { name: 'Session save' }).nextElementSibling).toBe(card);
  const sectionHeadings = screen.getAllByRole('heading', { level: 2 });
  expect(sectionHeadings.map((heading) => heading.textContent)).toEqual([
    'Session Feedback', 'Performance Overview', 'Set Breakdown', 'Progress Comparison',
  ]);
  const evidence = within(card).getByText('Incomplete Squat Depth');
  expect(within(card).getByRole('heading', { name: 'Next-session focus' })).toBeInTheDocument();
  expect(evidence.nextElementSibling).toHaveTextContent('4 form flags');
  expect(within(card).getByRole('button', { name: 'Watch Squat demonstration' })).toHaveAttribute('aria-haspopup', 'dialog');
  fireEvent.click(within(card).getByText('More form notes'));
  expect(within(card).queryByText('Uneven Leg Movement')).not.toBeInTheDocument();
  expect(within(card).getByText('Bottom Hold Too Short').nextElementSibling).toHaveTextContent('1 form flag');
  expect(within(card).queryByText(/flags this issue fewer times/)).not.toBeInTheDocument();
  expect(within(card).queryByText('Session recorded.')).not.toBeInTheDocument();
  expect(within(card).queryByText('Invented problem')).not.toBeInTheDocument();
});

test('confirms no flags only when movement and form checks were recorded', () => {
  mockSession = { ...mockSession, status: 'completed', correctReps: 8, formIssues: [] };
  render(<SessionSummaryPage />);
  expect(screen.getByRole('heading', { name: 'No form issues flagged' })).toBeInTheDocument();
  expect(JSON.parse(sessionStorage.getItem('posefitLatestSessionResult')).analysis.formIssuesRecorded).toBe(true);
});

test('shows camera-only events as setup guidance and explains the recorded score', async () => {
  mockSession = {
    ...mockSession, exercise: { id: 'leg-raise', name: 'Leg Raise' }, feedback: null,
    status: 'completed', correctReps: 10, incorrectReps: 2,
    setResults: [{ setNum: 1, goodReps: 10, badReps: 2 }],
    formIssues: { 'Required landmarks were lost during the Leg Raise': 2, 'Camera Orientation Changed': 1 },
  };
  saveSessionAndGetComparison.mockResolvedValue({
    sessionId: 'test', comparison: {
      hasPrevious: true, current: { accuracy: 83 }, previous: { accuracy: 100 },
      message: 'Your form accuracy decreased.',
    },
  });
  render(<SessionSummaryPage />);

  const card = screen.getByRole('region', { name: 'Session Feedback' });
  expect(within(card).getByRole('heading', { name: 'Camera setup' })).toBeInTheDocument();
  expect(within(card).getByText('Body Moved Out of View')).toBeInTheDocument();
  expect(within(card).getByText(/head and feet stay in the frame/)).toBeInTheDocument();
  expect(within(card).getByText(/preview shows your body from the side/)).toBeInTheDocument();
  expect(within(card).queryByText('Next-session focus')).not.toBeInTheDocument();
  expect(fetchSessionCoachFeedback).not.toHaveBeenCalled();
  expect(await screen.findByText('Saved to History')).toBeInTheDocument();
  expect(screen.getAllByText('Recorded Accuracy')).toHaveLength(2);
  expect(screen.getByText('12 attempts')).toBeInTheDocument();
  expect(screen.getByRole('table', { name: 'Set breakdown' })).toHaveAccessibleDescription(/Camera tracking interrupted some attempts/);
  expect(screen.getByRole('columnheader', { name: 'Attempts not counted' })).toBeInTheDocument();
  expect(screen.queryByRole('columnheader', { name: 'Invalid' })).not.toBeInTheDocument();
  expect(screen.queryByText('Good')).not.toBeInTheDocument();
  expect(screen.queryByText('Your form accuracy decreased.')).not.toBeInTheDocument();
});

test.each(['network error', 'detector fallback'])('keeps the recorded cue while coaching loads and on %s for an ended session', async (failure) => {
  mockSession = { ...mockSession, status: 'ended', feedback: null };
  let resolveFeedback;
  let rejectFeedback;
  fetchSessionCoachFeedback.mockImplementation(() => new Promise((resolve, reject) => {
    resolveFeedback = resolve;
    rejectFeedback = reject;
  }));
  render(<SessionSummaryPage />);

  const card = screen.getByRole('region', { name: 'Session Feedback' });
  const liveStatus = within(card).getByRole('status');
  const cue = within(card).getByText(/Watch where the demonstrator stops lowering/);
  expect(liveStatus).toHaveTextContent('Checking for additional coaching');
  await act(async () => {
    if (failure === 'network error') rejectFeedback(new Error('offline'));
    else resolveFeedback({ feedbackParagraph: 'Built-in coaching', source: 'detector_fallback' });
  });
  expect(within(card).getByRole('status')).toBe(liveStatus);
  expect(liveStatus).toHaveTextContent('Additional coaching is unavailable. Your recorded cue is above.');
  expect(cue).toBeVisible();
  expect(screen.getByRole('heading', { name: 'Squat session ended', level: 1 })).toBeInTheDocument();
});

test('retries coaching for a saved fallback and saves the generated replacement', async () => {
  mockSession = {
    ...mockSession,
    status: 'completed',
    correctReps: 8,
    formIssues: { 'Not deep enough': 2 },
    feedback: { source: 'detector_fallback', feedbackParagraph: 'Previously recorded cue.' },
  };
  const generated = { source: 'gemini', feedbackParagraph: 'Coaching is available again.' };
  fetchSessionCoachFeedback.mockResolvedValue(generated);
  saveSessionAndGetComparison.mockResolvedValue({ sessionId: 'test', comparison: null });

  render(<SessionSummaryPage />);

  await waitFor(() => expect(saveSessionAndGetComparison).toHaveBeenCalledWith(
    expect.objectContaining({ feedback: generated }),
  ));
  expect(fetchSessionCoachFeedback).toHaveBeenCalledTimes(1);
  expect(screen.queryByText(/Additional coaching is unavailable/)).not.toBeInTheDocument();
});

test('refreshes legacy Gemini coaching on request and shows the takeaway above the form notes', async () => {
  mockSession = {
    ...mockSession,
    status: 'completed',
    correctReps: 6,
    feedback: { source: 'gemini', feedbackParagraph: 'Previous recap.' },
  };
  const takeaway = 'Both sets reached the goal, but each needed six attempts to count three reps. Pick one bottom position and repeat it.';
  const generated = {
    source: 'gemini', model: 'gemini-3.5-flash-lite', coachingVersion: 3, feedbackParagraph: takeaway,
  };
  fetchSessionCoachFeedback.mockResolvedValue(generated);
  saveSessionAndGetComparison.mockResolvedValue({ sessionId: 'test', comparison: null });

  render(<SessionSummaryPage />);
  const refresh = await screen.findByRole('button', { name: 'Refresh Gemini coaching' });
  expect(fetchSessionCoachFeedback).not.toHaveBeenCalled();
  fireEvent.click(refresh);
  expect(fetchSessionCoachFeedback).toHaveBeenCalledWith(expect.objectContaining({ id: 'test' }), { refresh: true });
  expect(await screen.findByText(takeaway)).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Refresh Gemini coaching' })).not.toBeInTheDocument();
  await waitFor(() => expect(saveSessionAndGetComparison).toHaveBeenCalledWith(
    expect.objectContaining({ feedback: generated }),
  ));
  expect(JSON.parse(sessionStorage.getItem('posefitLatestSessionResult')).feedback).toMatchObject(generated);
});

test('keeps saved Gemini notes when a refresh returns detector fallback', async () => {
  mockSession = {
    ...mockSession,
    status: 'completed',
    correctReps: 6,
    feedback: {
      source: 'gemini', feedbackParagraph: 'Previous recap.',
      issueFeedback: [{ issueId: 'squat:short-hold', advice: 'Pause at the bottom before rising.' }],
    },
  };
  fetchSessionCoachFeedback.mockResolvedValue({ source: 'detector_fallback', feedbackParagraph: 'Built-in fallback.' });
  saveSessionAndGetComparison.mockResolvedValue({ sessionId: 'test', comparison: null });

  render(<SessionSummaryPage />);
  const refresh = await screen.findByRole('button', { name: 'Refresh Gemini coaching' });
  fireEvent.click(refresh);
  expect(await screen.findByText(/Gemini could not update the coaching/)).toBeVisible();
  expect(refresh).toBeEnabled();
  expect(saveSessionAndGetComparison).toHaveBeenCalledTimes(1);
  expect(JSON.parse(sessionStorage.getItem('posefitLatestSessionResult')).feedback.source).toBe('gemini');
});

test('keeps an unconfirmed set summary recoverable after finishing the day', async () => {
  localStorage.setItem('user', JSON.stringify({ id: 42 }));
  mockSession = {
    ...mockSession, status: 'completed', correctReps: 5,
    workoutContext: {
      source: 'workout-plan', workoutSessionId: 'day-1', planInstanceId: 41,
      planName: 'Beginner Full Body', currentSet: 1, totalSets: 1, currentRound: 1,
    },
  };
  mockWorkoutOutcome = { complete: true, syncPromise: Promise.resolve() };
  saveSessionAndGetComparison.mockRejectedValue(new Error('Save unavailable'));
  finishWorkoutDay.mockResolvedValue({ session: { detailsRoute: '/workout-plans/beginner-full-body' } });
  render(<SessionSummaryPage />);

  expect(await screen.findByText(/retry this set summary in Plan History/i)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Finish Workout' }));
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith('/history/plan/41', { replace: true }));
  expect(pendingPlanSummaries('42', 41)).toEqual([expect.objectContaining({ id: mockSession.id, correctReps: 5 })]);
  expect(pendingPlanSummaries('other-account', 41)).toEqual([]);
});

test.each([
  ['ended', [], 0, 'Session ended early'],
  ['completed', [], 0, 'Not enough form data'],
  ['completed', undefined, 8, 'Form feedback unavailable'],
])('keeps feedback neutral for %s with limited or missing evidence', (status, formIssues, correctReps, heading) => {
  mockSession = { ...mockSession, status, formIssues, correctReps };
  render(<SessionSummaryPage />);
  expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'No form issues flagged' })).not.toBeInTheDocument();
});

test('keeps an unevaluated squat ungraded after saving and omits its comparison', async () => {
  mockSession = {
    ...mockSession, status: 'ended', correctReps: 0, incorrectReps: 0, accuracy: 0, formIssues: [],
    setResults: [{ setNum: 1, goodReps: 0, badReps: 0, accuracy: 0 }],
  };
  saveSessionAndGetComparison.mockResolvedValue({
    sessionId: 'test', comparison: { hasPrevious: false, title: 'First Squat Session' },
  });
  render(<SessionSummaryPage />);

  expect(await screen.findByText('Partial session saved')).toBeInTheDocument();
  expect(screen.getByText('Form not evaluated')).toBeVisible();
  const feedback = screen.getByRole('region', { name: 'Session Feedback' });
  expect(within(feedback).getByText('PoseFit didn’t evaluate any movement in this session.')).toBeVisible();
  expect(within(feedback).getByRole('button', { name: 'Watch Squat demonstration' })).toBeVisible();
  expect(within(screen.getByRole('table', { name: 'Set breakdown' })).getByText('Not evaluated')).toBeVisible();
  expect(screen.queryByText('0%')).not.toBeInTheDocument();
  expect(screen.queryByText('Needs Work')).not.toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Progress Comparison' })).not.toBeInTheDocument();
});

test.each([
  ['no evaluated hold', {}, false],
  ['a fully flagged hold', { analysis: { evaluatedSeconds: 4 } }, true],
  ['a scored subsecond hold', { setResults: [{ setNum: 1, holdTime: 0, completed: false, accuracy: 0 }] }, true],
])('distinguishes %s on a timed summary', (_name, evidence, evaluated) => {
  mockSession = {
    ...mockSession, exercise: { id: 'plank', name: 'Plank' }, metricType: 'time', status: 'ended',
    accuracy: 0, totalHoldTime: 0, analysis: { evaluatedSeconds: 0 }, formIssues: [], ...evidence,
  };
  render(<SessionSummaryPage />);

  const overview = screen.getByRole('heading', { name: 'Performance Overview' }).closest('section');
  expect(within(overview).getByText(evaluated ? '0%' : 'Form not evaluated')).toBeVisible();
  expect(Boolean(screen.queryByRole('heading', { name: 'Progress Comparison' }))).toBe(evaluated);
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
  const context = screen.getByRole('region', { name: 'Workout plan set' });
  const next = within(context).getByRole('button', { name: 'Next Exercise: Push-up' });
  expect(next).toHaveAccessibleDescription('Target: 8 reps');
  expect(within(context).getByText('Squat · Set 1 of 3 · Round 1')).toBeInTheDocument();
  expect(context.nextElementSibling).toBe(screen.getByRole('region', { name: 'Session Feedback' }));
  fireEvent.click(next);
  expect(mockNavigate).toHaveBeenCalledWith(
    { pathname: '/exercises/push-up/start', search: '?workoutSession=day-1' },
    { state: mockWorkoutOutcome.next.state },
  );
});

test('retries finishing a plan after its initial final-set sync and first replay fail', async () => {
  const detailsRoute = '/workout-plans/beginner-full-body';
  mockSession = {
    ...mockSession, status: 'completed', correctReps: 5,
    workoutContext: {
      source: 'workout-plan', workoutSessionId: 'day-1', planName: 'Beginner Full Body',
      detailsRoute, currentSet: 1, totalSets: 1, currentRound: 1,
    },
  };
  let rejectSync;
  mockWorkoutOutcome = {
    complete: true,
    syncPromise: new Promise((resolve, reject) => { rejectSync = reject; }),
  };
  finishWorkoutDay
    .mockRejectedValueOnce(new Error('Sync unavailable'))
    .mockResolvedValueOnce({ session: { detailsRoute } });
  render(<SessionSummaryPage />);

  const plan = screen.getByRole('region', { name: 'Workout plan set' });
  fireEvent.click(within(plan).getByRole('button', { name: 'Finish Workout' }));
  expect(within(plan).getByRole('button', { name: 'Finishing Workout…' })).toBeDisabled();
  expect(finishWorkoutDay).not.toHaveBeenCalled();
  await act(async () => rejectSync(new Error('Initial save failed')));
  expect(within(plan).getByRole('alert')).toHaveTextContent('Select Finish Workout to try again.');
  expect(mockNavigate).not.toHaveBeenCalled();

  fireEvent.click(within(plan).getByRole('button', { name: 'Finish Workout' }));
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledWith(detailsRoute, { replace: true }));
  expect(finishWorkoutDay.mock.calls).toEqual([['day-1'], ['day-1']]);
  expect(recordWorkoutSetResult).toHaveBeenCalledTimes(1);
});

test.each([
  [60, 'Up 7 percentage points'],
  [74, 'Down 7 percentage points'],
  [68, 'Down 1 percentage point'],
  [67, 'No change'],
])('compares reps and labels the change from %i%% as "%s"', async (previousAccuracy, changeLabel) => {
  mockSession = {
    ...mockSession, status: 'completed', correctReps: 10, incorrectReps: 5, totalReps: 15,
    config: { repsPerSet: 5, totalSets: 2 },
  };
  const target = { totalReps: 10, repsPerSet: 5, sets: 2 };
  saveSessionAndGetComparison.mockResolvedValue({
    sessionId: 'test', comparison: {
      hasPrevious: true, differencePercentagePoints: 67 - previousAccuracy,
      current: { metricType: 'reps', accuracy: 67, correctReps: 10, totalReps: 15, target, completed: { reps: 15 } },
      previous: { metricType: 'reps', accuracy: previousAccuracy, correctReps: 8, totalReps: 14, target, completed: { reps: 14 } },
    },
  });
  render(<SessionSummaryPage />);

  const overview = screen.getByRole('heading', { name: 'Performance Overview' }).closest('section');
  expect(within(overview).getByText('10 / 10')).toBeInTheDocument();
  expect(within(overview).getByText('15 attempts')).toBeInTheDocument();
  const comparison = await screen.findByRole('table', { name: 'Squat session comparison' });
  const countedRow = within(comparison).getByRole('row', { name: 'Counted Reps / Goal 10 / 10 8 / 10' });
  expect(within(countedRow).queryByText('15 / 10')).not.toBeInTheDocument();
  expect(within(comparison).getByRole('row', { name: 'Attempts 15 14' })).toBeInTheDocument();
  expect(screen.getByText(changeLabel)).toBeInTheDocument();
});

test.each([
  [{ correctReps: 0, incorrectReps: 0, totalReps: 0, accuracy: 0 }, 'No evaluated movement was recorded in the previous session.'],
  [{ formIssues: [{ label: 'Camera Orientation Changed' }] }, 'Camera tracking was interrupted in the previous session.'],
  [{ analysis: { badReps: [{ reasons: ['Required landmarks were lost during the Leg Raise'] }] } }, 'Camera tracking was interrupted in the previous session.'],
  [{ accuracy: null }, 'An accuracy change is unavailable because a score is missing.'],
])('shows the reason a previous result cannot support a comparison (%j)', async (priorEvidence, reason) => {
  mockSession = { ...mockSession, exercise: { id: 'leg-raise', name: 'Leg Raise' }, correctReps: 10, status: 'completed' };
  saveSessionAndGetComparison.mockResolvedValue({
    sessionId: 'test', comparison: {
      hasPrevious: true, status: 'improved', differencePercentagePoints: 20,
      message: 'Your form accuracy improved.',
      current: {
        metricType: 'reps', accuracy: 95, totalReps: 10, completedAt: '2026-09-04T12:00:00Z',
        workoutType: 'standalone', target: { repsPerSet: 10, sets: 1 },
      },
      previous: {
        metricType: 'reps', accuracy: 75, totalReps: 8, completedAt: '2026-09-03T12:00:00Z',
        workoutType: 'plan_set', target: { repsPerSet: 8, sets: 1 }, ...priorEvidence,
      },
    },
  });
  render(<SessionSummaryPage />);

  const table = await screen.findByRole('table', { name: 'Leg Raise session comparison' });
  expect(within(table).getByRole('row', { name: /Date .*Sep 3, 2026/ })).toBeInTheDocument();
  expect(within(table).getByRole('row', { name: 'Workout Type Standalone workout Workout plan set' })).toBeInTheDocument();
  expect(within(table).getByRole('row', { name: 'Target Reps per Set 10 8' })).toBeInTheDocument();
  expect(screen.getByText((content) => content.includes(reason))).toBeInTheDocument();
  expect(screen.queryByText('Your form accuracy improved.')).not.toBeInTheDocument();
  expect(screen.queryByText('Up 20 percentage points')).not.toBeInTheDocument();
});

test('confirms the History save even when the API cannot provide a comparison', async () => {
  mockSession = { ...mockSession, status: 'completed', correctReps: 8 };
  saveSessionAndGetComparison.mockResolvedValue({ sessionId: 'test', comparison: null });
  render(<SessionSummaryPage />);

  expect(await screen.findByRole('link', { name: 'View in History' })).toBeInTheDocument();
  expect(screen.getByText('Progress comparison is currently unavailable.')).toBeInTheDocument();
});

test('shows missing set hold separately from the recorded session duration', () => {
  mockSession = {
    ...mockSession, exercise: { id: 'plank', name: 'Plank' }, metricType: 'time', status: 'ended',
    totalHoldTime: 20, duration: 48, config: { holdSecondsPerSet: 30, totalSets: 2 },
    setResults: [{ setNum: 1, holdTime: 20, duration: 48 }, { setNum: 2, completed: false, duration: 48 }],
  };
  render(<SessionSummaryPage />);

  const table = screen.getByRole('table', { name: 'Set breakdown' });
  expect(within(table).getByText('00:20 / 00:30')).toBeInTheDocument();
  expect(within(table).getByText('Hold time not recorded')).toBeInTheDocument();
  expect(within(table).queryByText(/00:48/)).not.toBeInTheDocument();
  expect(screen.getByText('00:48')).toBeInTheDocument();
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
  const feedback = {
    feedbackParagraph: 'Keep your remaining reps steady.',
    issueFeedback: [{ issueId: 'squat:insufficient-depth', advice: 'Use the saved depth cue.' }],
  };
  fetchSessionCoachFeedback.mockResolvedValue(feedback);
  let confirmInitial;
  saveSessionAndGetComparison
    .mockImplementationOnce(() => new Promise((resolve) => { confirmInitial = resolve; }))
    .mockRejectedValueOnce(new Error('feedback update timed out'));

  render(<SessionSummaryPage />);
  expect(await screen.findByText('Use the saved depth cue.')).toBeInTheDocument();
  expect(within(screen.getByRole('region', { name: 'Session Feedback' })).getByRole('status'))
    .toHaveTextContent('Additional coaching is available in More form notes.');
  expect(saveSessionAndGetComparison).toHaveBeenCalledTimes(1);
  await act(async () => confirmInitial({ sessionId: 'test', comparison: null }));
  await waitFor(() => expect(saveSessionAndGetComparison).toHaveBeenCalledTimes(2));
  expect(saveSessionAndGetComparison).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'test', feedback }));
  expect(within(screen.getByRole('region', { name: 'Session save' })).getByRole('status')).toHaveTextContent('Saved to History');
  expect(await screen.findByRole('button', { name: 'Retry saving coaching notes' })).toBeVisible();
  expect(screen.queryByRole('button', { name: 'Retry save' })).not.toBeInTheDocument();
});

test('finishes late coaching in History and lets the user retry only the notes update', async () => {
  mockSession = { ...mockSession, id: 'late-coaching', status: 'completed', correctReps: 5, incorrectReps: 4, feedback: null };
  const feedback = {
    source: 'gemini', feedbackParagraph: 'Coaching recap.',
    issueFeedback: [{ issueId: 'squat:insufficient-depth', advice: 'Use the saved depth cue.' }],
  };
  let finishCoaching;
  fetchSessionCoachFeedback.mockImplementation(() => new Promise((resolve) => { finishCoaching = resolve; }));
  saveSessionAndGetComparison
    .mockResolvedValueOnce({ sessionId: mockSession.id, comparison: null })
    .mockRejectedValueOnce(new Error('Notes save failed'))
    .mockResolvedValueOnce({ sessionId: mockSession.id, comparison: null });
  const summary = render(<SessionSummaryPage />);
  await screen.findByRole('link', { name: 'View in History' });
  const saved = { ...saveSessionAndGetComparison.mock.calls[0][0], exercise: 'squat', exerciseName: 'Squat', configuration: {} };
  getHistorySession.mockResolvedValue(saved);
  summary.unmount();

  const history = render(<HistorySessionSummaryPage />);
  const card = await screen.findByRole('region', { name: 'Session Feedback' });
  const toggle = within(card).getByText('More form notes');
  fireEvent.click(toggle);
  toggle.focus();
  expect(within(card).getByRole('status')).toHaveTextContent('Checking for additional coaching');
  await act(async () => finishCoaching(feedback));
  expect(within(card).getByText('1 new coaching note')).toBeVisible();
  expect(within(card).getByText('Use the saved depth cue.')).toBeVisible();
  expect(toggle).toHaveFocus();
  expect(await within(card).findByRole('button', { name: 'Retry saving coaching notes' })).toBeVisible();
  history.unmount();

  render(<HistorySessionSummaryPage />);
  const reloaded = await screen.findByRole('region', { name: 'Session Feedback' });
  expect(within(reloaded).getByText('1 coaching note')).toBeVisible();
  fireEvent.click(within(reloaded).getByRole('button', { name: 'Retry saving coaching notes' }));
  await waitFor(() => expect(within(reloaded).queryByRole('button', { name: 'Retry saving coaching notes' })).not.toBeInTheDocument());
  expect(saveSessionAndGetComparison).toHaveBeenCalledTimes(3);
  expect(saveSessionAndGetComparison).toHaveBeenLastCalledWith(expect.objectContaining({
    id: mockSession.id, exercise: { id: 'squat', name: 'Squat' }, feedback, status: 'completed',
  }));
  expect(fetchSessionCoachFeedback).toHaveBeenCalledTimes(1);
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
  expect(screen.getByText('16 / 16')).toBeInTheDocument();
  expect(screen.getByText('8 left / 8 right (Goal: 8 each)')).toBeInTheDocument();
});
