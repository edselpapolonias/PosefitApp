import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import HistorySessionSummaryPage from './HistorySessionSummaryPage';
import { getHistorySession } from '../../services/historyService';

let mockSessionId = 'selected-squat';
let mockLocationState;
jest.mock('react-router-dom', () => ({
  useParams: () => ({ sessionId: mockSessionId }),
  useLocation: () => ({ state: mockLocationState }),
  Link: ({ to, state, children, ...props }) => <a href={to} {...props}>{children}</a>,
}), { virtual: true });
jest.mock('../../components/Navbar', () => ({ activeItem }) => <div data-testid="navbar">{activeItem}</div>);
jest.mock('../../services/historyService', () => ({
  getHistorySession: jest.fn(),
}));

const squatSession = {
  id: 'selected-squat',
  exercise: 'squat',
  exerciseName: 'Squat',
  metricType: 'reps',
  status: 'completed',
  completedAt: '2026-09-10T10:32:00Z',
  duration: 680,
  setsCompleted: 3,
  accuracy: 94,
  correctReps: 28,
  incorrectReps: 2,
  totalReps: 30,
  totalHoldTime: null,
  configuration: { totalSets: 3, repsPerSet: 10 },
  setResults: [
    { setNum: 1, completedReps: 10, goodReps: 10, badReps: 0 },
    { setNum: 2, completedReps: 10, goodReps: 9, badReps: 1 },
    { setNum: 3, completedReps: 10, goodReps: 9, badReps: 1 },
  ],
  formIssues: [
    { issueId: 'squat:depth', label: 'Incomplete Squat Depth', count: 2, advice: 'Lower with control.' },
    { issueId: 'squat:balance', label: 'Uneven Balance', count: 1, advice: 'Keep your weight centered.' },
  ],
  feedback: {
    feedbackParagraph: 'You maintained steady form through the session.',
    issueFeedback: [{ issueId: 'squat:depth', advice: 'Use the saved depth guidance.' }],
  },
  analysis: {},
};

function renderPage(sessionId = 'selected-squat') {
  mockSessionId = sessionId;
  return render(<HistorySessionSummaryPage />);
}

beforeEach(() => {
  mockLocationState = { history: { page: 2, search: 'squat' } };
  getHistorySession.mockReset();
  getHistorySession.mockResolvedValue(squatSession);
});

test('renders the selected saved session with feedback and set breakdown', async () => {
  renderPage();

  expect(await screen.findByRole('heading', { name: 'Session Summary' })).toBeInTheDocument();
  expect(getHistorySession).toHaveBeenCalledWith('selected-squat', expect.any(AbortSignal));
  expect(screen.getByTestId('navbar')).toHaveTextContent('History');
  expect(screen.getAllByText('Squat').length).toBeGreaterThan(1);
  expect(screen.getByText('28 / 30')).toBeInTheDocument();
  expect(screen.getByText('30 attempts')).toBeInTheDocument();
  expect(screen.getByText('11:20')).toBeInTheDocument();
  expect(screen.getByText('3 / 3')).toBeInTheDocument();
  expect(screen.getByText('94%')).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Session Feedback' })).toBeInTheDocument();
  expect(screen.queryByText('You maintained steady form through the session.')).not.toBeInTheDocument();
  expect(screen.getByText('Incomplete Squat Depth')).toBeInTheDocument();
  expect(screen.getByText(/Watch where the demonstrator stops lowering/)).toBeInTheDocument();
  fireEvent.click(screen.getByText('More form notes'));
  expect(screen.getByText('Uneven Balance')).toBeInTheDocument();
  expect(screen.getByText('Use the saved depth guidance.')).toBeInTheDocument();
  expect(screen.getByText('Keep your weight centered.')).toBeInTheDocument();

  const breakdown = screen.getByRole('table');
  expect(within(breakdown).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual([
    'Set', 'Counted Reps / Goal', 'Reps flagged for form', 'Accuracy', 'Result',
  ]);
  expect(breakdown).toHaveAccessibleDescription(expect.stringContaining('flagged for form can lower accuracy'));
  const setRows = within(breakdown).getAllByRole('row').slice(1);
  expect(setRows.map((row) => within(row).getAllByRole('cell')[2].textContent)).toEqual(['0', '1', '1']);
  expect(within(breakdown).getByText('10 / 10')).toBeInTheDocument();
  expect(within(breakdown).getAllByText('9 / 10')).toHaveLength(2);
  expect(within(breakdown).getByText('100%')).toBeInTheDocument();
  expect(within(breakdown).getAllByText('90%')).toHaveLength(2);
  expect(within(breakdown).queryByText('No data')).not.toBeInTheDocument();
  expect(screen.getAllByRole('link', { name: 'Back to History' })).toHaveLength(2);
  expect(screen.queryByText('Performance Overview')).not.toBeInTheDocument();
  expect(screen.queryByText('Share Summary')).not.toBeInTheDocument();
  expect(screen.queryByText('Tip')).not.toBeInTheDocument();
  expect(screen.queryByText(/Workout Plan/i)).not.toBeInTheDocument();
});

test('does not treat legacy attempt totals as counted reps', async () => {
  getHistorySession.mockResolvedValue({ ...squatSession, correctReps: null, incorrectReps: null });
  renderPage();

  const attempts = await screen.findByText('30 attempts');
  expect(attempts.parentElement).toHaveTextContent('—Counted Reps / Goal30 attempts');
});

test('does not substitute elapsed time or completion status for a measured hold', async () => {
  getHistorySession.mockResolvedValue({
    ...squatSession, exercise: 'plank', exerciseName: 'Plank', metricType: 'time',
    totalHoldTime: 20, configuration: { totalSets: 3, holdSecondsPerSet: 30 },
    setResults: [
      { setNum: 1, holdTime: 20, duration: 48 },
      { setNum: 2, completed: true, duration: 48 },
      { setNum: 3, holdTime: 0, duration: 48 },
    ],
  });
  renderPage();

  const table = await screen.findByRole('table', { name: 'Set breakdown' });
  expect(within(table).getByText('20 sec / 30 sec')).toBeInTheDocument();
  expect(within(table).getByText('Hold time not recorded')).toBeInTheDocument();
  expect(within(table).getByText('0 sec / 30 sec')).toBeInTheDocument();
  expect(within(table).queryByText(/48 sec/)).not.toBeInTheDocument();
});

test('uses saved form issues for the next-session cue before generated coaching is available', async () => {
  getHistorySession.mockResolvedValue({
    ...squatSession,
    exercise: 'lunge',
    exerciseName: 'Lunge',
    formIssues: [
      { label: 'Camera Orientation Changed', count: 7 },
      { label: 'Shallow or Unstable Lunge', count: 2 },
      { type: 'Required landmarks were lost during the Lunge', count: 3 },
    ],
    feedback: null,
  });
  renderPage();

  const card = await screen.findByRole('region', { name: 'Session Feedback' });
  expect(within(card).getByText('Next-session focus')).toBeInTheDocument();
  const issueEvidence = within(card).getByText('Shallow or Unstable Lunge');
  expect(issueEvidence.nextElementSibling).toHaveTextContent('2 flagged attempts');
  expect(within(card).getByRole('button', { name: 'Watch Lunge demonstration' })).toBeEnabled();
  expect(within(card).getByText(/Watch the bottom of the lunge in the demonstration/)).toBeInTheDocument();
  expect(within(card).getByRole('heading', { name: 'Camera setup' })).toBeInTheDocument();
  expect(within(card).getByText(/turn sideways to the camera/)).toBeInTheDocument();
  expect(within(card).getByText(/head and both feet stay in the frame/)).toBeInTheDocument();
  expect(within(card).queryByText('More form notes')).not.toBeInTheDocument();
});

test('gives one alignment cue for opposing Plank flags while keeping both hold episode counts', async () => {
  getHistorySession.mockResolvedValue({
    ...squatSession, exercise: 'plank', exerciseName: 'Plank', metricType: 'time', totalHoldTime: 16,
    formIssues: [
      { issueId: 'plank:hips-low', label: 'Hips Too Low', count: 3 },
      { issueId: 'plank:hips-high', label: 'Hips Too High', count: 2 },
    ],
    feedback: { source: 'gemini', issueFeedback: [{ issueId: 'plank:hips-high', advice: 'Lower your hips.' }] },
  });
  renderPage();

  const card = await screen.findByRole('region', { name: 'Session Feedback' });
  expect(within(card).getByText('Keep your shoulders, hips, and ankles in one line throughout the hold.')).toBeVisible();
  expect(within(card).getByText('Hips varied during the hold')).toBeVisible();
  fireEvent.click(within(card).getByText('More form notes'));
  expect(within(card).getByText('Hips Too Low').nextElementSibling).toHaveTextContent('3 hold episodes');
  expect(within(card).getByText('Hips Too High').nextElementSibling).toHaveTextContent('2 hold episodes');
  expect(within(card).queryByText('Lower your hips.')).not.toBeInTheDocument();
});

test('uses time-based metrics for a saved plank session', async () => {
  getHistorySession.mockResolvedValue({
    ...squatSession,
    id: 'selected-plank',
    exercise: 'plank',
    exerciseName: 'Plank',
    metricType: 'time',
    totalReps: null,
    correctReps: null,
    incorrectReps: null,
    totalHoldTime: 60,
    accuracy: 100,
    configuration: { totalSets: 3, holdSecondsPerSet: 20 },
    setResults: [{ setNum: 1, holdTime: 20, accuracy: 100 }],
    formIssues: [],
    analysis: { formIssuesRecorded: true, evaluatedSeconds: 60 },
    feedback: null,
  });
  renderPage('selected-plank');

  expect(await screen.findByText('Total Hold Time')).toBeInTheDocument();
  expect(screen.queryByText(/Counted Reps/)).not.toBeInTheDocument();
  expect(screen.getByRole('columnheader', { name: 'Time (Goal)' })).toBeInTheDocument();
  expect(screen.queryByRole('columnheader', { name: 'Reps flagged for form' })).not.toBeInTheDocument();
  expect(screen.getByText('20 sec / 20 sec')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'No form issues flagged' })).toBeInTheDocument();
});

test('does not infer clean form from the empty issue list on a legacy saved session', async () => {
  getHistorySession.mockResolvedValue({ ...squatSession, formIssues: [], analysis: {}, accuracy: 100 });
  renderPage();

  expect(await screen.findByRole('heading', { name: 'Form feedback unavailable' })).toBeInTheDocument();
  expect(screen.getByText('The saved results don’t include confirmed form-check details.')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Watch Squat demonstration' })).toBeVisible();
  expect(screen.queryByRole('heading', { name: 'No form issues flagged' })).not.toBeInTheDocument();
});

test('shows no grade for a saved session with no evaluated reps', async () => {
  getHistorySession.mockResolvedValue({
    ...squatSession, accuracy: 0, totalReps: 0, correctReps: 0, incorrectReps: 0, formIssues: [],
    analysis: { formIssuesRecorded: true }, setResults: [{ setNum: 1, goodReps: 0, badReps: 0, accuracy: 0 }],
  });
  renderPage();

  expect(await screen.findByText('Form not evaluated')).toBeVisible();
  expect(within(screen.getByRole('table', { name: 'Set breakdown' })).getByText('Not evaluated')).toBeVisible();
  expect(screen.queryByText('0%')).not.toBeInTheDocument();
  expect(screen.queryByText('Needs Work')).not.toBeInTheDocument();
});

test('does not infer why a saved session lacks evaluation data', async () => {
  getHistorySession.mockResolvedValue({
    ...squatSession, accuracy: null, totalReps: null, correctReps: null, incorrectReps: null,
    formIssues: [], analysis: {}, setResults: [],
  });
  renderPage();

  expect(await screen.findByText('This session has no recorded movement evaluation.')).toBeVisible();
  expect(screen.getByRole('button', { name: 'Watch Squat demonstration' })).toBeVisible();
});

test('uses only set-level evidence for each saved accuracy and flagged rep count', async () => {
  getHistorySession.mockResolvedValue({
    ...squatSession,
    setResults: [
      { setNum: 1, completedReps: 10, badReps: 0 },
      { setNum: 2, completedReps: 10, accuracy: null },
      { setNum: 3, accuracy: 0 },
    ],
  });
  renderPage();

  const breakdown = await screen.findByRole('table', { name: 'Set breakdown' });
  const setRows = within(breakdown).getAllByRole('row').slice(1);
  const cells = setRows.map((row) => within(row).getAllByRole('cell').map((cell) => cell.textContent));
  expect(cells.map((row) => row[2])).toEqual(['0', 'Not recorded', 'Not recorded']);
  expect(cells.map((row) => row[3])).toEqual(['100%', 'Not recorded', '0%']);
  expect(cells.map((row) => row[4])).toEqual(['Good', '—', 'Needs Work']);
});

test('explains tracking interruptions in a saved score even when only attempt reasons are available', async () => {
  getHistorySession.mockResolvedValue({
    ...squatSession, exercise: 'lunge', exerciseName: 'Lunge', feedback: null, formIssues: [],
    analysis: { badReps: [{ reasons: ['Required landmarks were lost during the Lunge'] }] },
  });
  renderPage();

  expect(await screen.findByText('Recorded Accuracy')).toBeVisible();
  expect(screen.getByText(/Camera tracking interrupted some attempts/)).toBeVisible();
  expect(screen.getByRole('columnheader', { name: 'Attempts not counted' })).toBeInTheDocument();
  expect(screen.queryByRole('columnheader', { name: 'Reps flagged for form' })).not.toBeInTheDocument();
  expect(screen.queryByText('Good')).not.toBeInTheDocument();
});

test('shows a safe state when the session cannot be loaded', async () => {
  getHistorySession.mockRejectedValue({ response: { status: 404 } });
  renderPage('missing-session');

  expect(await screen.findByRole('heading', { name: 'Session summary unavailable' })).toBeInTheDocument();
  expect(screen.getByText('This completed workout session could not be found.')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Back to History' })).toHaveAttribute('href', '/history');
  expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
});

test('retries a temporary failure in place and preserves the return destination', async () => {
  mockLocationState = { backTo: '/progress?range=7d', backLabel: 'Back to Progress' };
  getHistorySession.mockRejectedValueOnce({ response: { status: 503 } });
  renderPage();

  expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t load this workout summary');
  expect(screen.getByTestId('navbar')).toHaveTextContent('Progress');
  expect(screen.getByRole('link', { name: 'Back to Progress' })).toHaveAttribute('href', '/progress?range=7d');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(screen.getByRole('heading', { name: 'Loading session summary…' })).toHaveFocus();
  expect(screen.getByRole('link', { name: 'Back to Progress' })).toHaveAttribute('href', '/progress?range=7d');

  expect(await screen.findByRole('heading', { name: 'Session Summary' })).toHaveFocus();
  expect(screen.getByTestId('navbar')).toHaveTextContent('Progress');
  expect(screen.getAllByRole('link', { name: 'Back to Progress' })[0]).toHaveAttribute('href', '/progress?range=7d');
  expect(getHistorySession.mock.calls.map(([id]) => id)).toEqual(['selected-squat', 'selected-squat']);
});
