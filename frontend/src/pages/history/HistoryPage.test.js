import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import HistoryPage from './HistoryPage';
import { getExerciseHistory, getExerciseHistoryOverview, getHistory } from '../../services/historyService';

let mockExerciseId;
const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
  useLocation: () => ({ state: null }),
  useNavigate: () => mockNavigate,
  useParams: () => ({ exerciseId: mockExerciseId }),
  Link: ({ to, state, children, ...props }) => <a href={to} data-back-to={state?.backTo} {...props}>{children}</a>,
}), { virtual: true });
jest.mock('../../components/Navbar', () => ({ activeItem }) => <div data-testid="navbar">{activeItem}</div>);
jest.mock('../../services/historyService', () => ({
  getHistory: jest.fn(),
  getExerciseHistoryOverview: jest.fn(),
  getExerciseHistory: jest.fn(),
}));

const historyData = {
  stats: {
    totalWorkouts: 8,
    totalDuration: 5020,
    workoutPlansCompleted: 2,
    averageAccuracy: 91.5,
    bestStreak: 7,
  },
  sessions: {
    items: [{
      id: 'squat-1',
      exercise: 'squat',
      exerciseName: 'Squat',
      metricType: 'reps',
      completedAt: '2026-09-10T10:32:00Z',
      duration: 680,
      setsCompleted: 3,
      accuracy: 94,
      planName: 'Beginner Full Body',
      configuration: { totalSets: 3, repsPerSet: 10 },
    }],
    page: 1,
    pageSize: 6,
    totalItems: 8,
    totalPages: 2,
  },
  activityOverview: [{ date: '2026-09-10', count: 1 }],
  topExercises: [{ exercise: 'squat', name: 'Squat', sessions: 8 }],
  achievements: {
    longestWorkout: { duration: 680, completedAt: '2026-09-10T10:32:00Z' },
    bestAccuracy: { accuracy: 94, completedAt: '2026-09-10T10:32:00Z' },
    bestStreak: { days: 7 },
  },
  planHistory: [{
    id: 'beginner-full-body',
    instanceId: 41,
    name: 'Beginner Full Body',
    status: 'active',
    activeWeek: 2,
    durationWeeks: 4,
    completedWorkouts: 5,
    totalWorkouts: 12,
    percentage: 42,
    startDate: '2026-09-07',
    completedAt: null,
    lastActivityAt: '2026-09-14T09:00:00Z',
  }],
};

const exerciseOverview = [
  { exercise: 'squat', name: 'Squat', metricType: 'reps', sessions: 2, averageAccuracy: 92, totalReps: 60, totalHoldTime: null, lastPerformed: '2026-09-28T10:00:00Z' },
  { exercise: 'push-up', name: 'Push-up', metricType: 'reps', sessions: 1, averageAccuracy: 90, totalReps: 24, totalHoldTime: null, lastPerformed: '2026-09-27T10:00:00Z' },
  { exercise: 'plank', name: 'Plank', metricType: 'time', sessions: 1, averageAccuracy: 95, totalReps: null, totalHoldTime: 80, lastPerformed: '2026-09-26T10:00:00Z' },
  { exercise: 'lunge', name: 'Lunge', metricType: 'reps', sessions: 0, averageAccuracy: null, totalReps: 0, totalHoldTime: null, lastPerformed: null },
  { exercise: 'leg-raise', name: 'Leg Raise', metricType: 'reps', sessions: 0, averageAccuracy: null, totalReps: 0, totalHoldTime: null, lastPerformed: null },
];

const squatDetail = {
  exercise: 'squat',
  name: 'Squat',
  metricType: 'reps',
  stats: { totalSessions: 2, averageAccuracy: 92, bestAccuracy: 94, totalDuration: 800, totalReps: 60, totalHoldTime: null },
  analytics: {
    accuracyTrend: [
      { completedAt: '2026-09-20T10:00:00Z', accuracy: 90 },
      { completedAt: '2026-09-28T10:32:00Z', accuracy: 94 },
    ],
    workoutFrequency: [
      { key: '2026-06', label: 'Jun', days: [0, 0, 0, 0, 0, 0, 0] },
      { key: '2026-07', label: 'Jul', days: [0, 1, 0, 0, 0, 0, 0] },
      { key: '2026-08', label: 'Aug', days: [0, 0, 1, 0, 0, 0, 0] },
      { key: '2026-09', label: 'Sep', days: [1, 0, 0, 0, 0, 0, 0] },
    ],
    personalBests: {
      accuracy: { value: 94, completedAt: '2026-09-28T10:32:00Z' },
      volume: { value: 30, completedAt: '2026-09-28T10:32:00Z' },
      duration: { value: 680, completedAt: '2026-09-28T10:32:00Z' },
    },
    accuracyChange: 4,
  },
  sessions: {
    items: [{ id: 'squat-detail-1', exercise: 'squat', exerciseName: 'Squat', metricType: 'reps', completedAt: '2026-09-28T10:32:00Z', duration: 680, setsCompleted: 3, accuracy: 94, totalReps: 30, totalHoldTime: null }],
    page: 1,
    pageSize: 6,
    totalItems: 2,
    totalPages: 1,
  },
};

beforeEach(() => {
  mockExerciseId = undefined;
  mockNavigate.mockReset();
  getHistory.mockReset();
  getExerciseHistoryOverview.mockReset();
  getExerciseHistory.mockReset();
  getHistory.mockImplementation(({ page = 1 }) => Promise.resolve({
    ...historyData,
    sessions: { ...historyData.sessions, page },
  }));
  getExerciseHistoryOverview.mockResolvedValue(exerciseOverview);
  getExerciseHistory.mockResolvedValue(squatDetail);
});

function renderHistory() {
  return render(<HistoryPage />);
}

test('renders real all-time metrics, the workout table, and the available history controls', async () => {
  renderHistory();

  expect(await screen.findByText('8', { selector: '.history-stat-card strong' })).toBeInTheDocument();
  expect(screen.getByTestId('navbar')).toHaveTextContent('History');
  expect(screen.getByText('1h 23m')).toBeInTheDocument();
  expect(screen.getByText('91.5%')).toBeInTheDocument();
  expect(screen.getByText('3 sets × 10 reps')).toBeInTheDocument();
  expect(screen.getAllByText('11:20 min')).toHaveLength(2);

  const table = screen.getByRole('table');
  const stats = screen.getByRole('region', { name: 'All-time workout statistics' });
  expect(stats.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(within(table).getAllByRole('columnheader').map((heading) => heading.textContent)).toEqual([
    'Date & Time', 'Exercise', 'Plan', 'Duration', 'Accuracy', 'Result', 'Action',
  ]);
  expect(screen.getByRole('button', { name: 'By Plan' })).toBeEnabled();
  expect(screen.getByRole('button', { name: 'By Exercise' })).toBeEnabled();
  expect(screen.getByRole('link', { name: /^View Summary for Squat from .* at / })).toHaveAttribute('href', '/history/session/squat-1');
  expect(screen.getByText('Recent Achievements')).toBeInTheDocument();
  expect(within(stats).getByRole('heading', { name: 'Longest Login Streak' })).toBeInTheDocument();
  expect(screen.getByText('Longest Workout')).toBeInTheDocument();
  expect(screen.queryByText('Consistency is progress!')).not.toBeInTheDocument();
});

test('shows real plan instances without turning By Plan into the workouts table', async () => {
  renderHistory();
  await screen.findByText('8', { selector: '.history-stat-card strong' });

  fireEvent.click(screen.getByRole('button', { name: 'By Plan' }));

  expect(screen.getAllByRole('heading', { level: 1 })).toEqual([screen.getByRole('heading', { name: 'Workout History' })]);
  expect(screen.getByRole('heading', { name: 'Workout Plan History', level: 2 })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Beginner Full Body', level: 3 })).toBeInTheDocument();
  expect(screen.getByText('5 / 12 Workouts Completed')).toBeInTheDocument();
  expect(screen.getByText('42%')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /View History/ })).toHaveAttribute('href', '/history/plan/41');
  expect(screen.queryByRole('table')).not.toBeInTheDocument();
});

test('separates unavailable history from a successful response with no workouts or plans', async () => {
  getHistory.mockRejectedValueOnce(new Error('Service unavailable')).mockResolvedValueOnce({
    ...historyData,
    stats: { totalWorkouts: 0, totalDuration: 0, workoutPlansCompleted: 0, averageAccuracy: null, bestStreak: 0 },
    sessions: { ...historyData.sessions, items: [], totalItems: 0, totalPages: 1 },
    activityOverview: [], topExercises: [], achievements: {}, planHistory: [],
  });
  renderHistory();

  expect(await screen.findByText('Workout analytics unavailable.')).toBeInTheDocument();
  expect(screen.getByText('Workout sessions unavailable.')).toBeInTheDocument();
  expect(screen.queryByText('No sessions yet')).not.toBeInTheDocument();
  expect(screen.queryByText('No score yet')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'By Plan' }));
  expect(screen.getByText('Workout plan history unavailable.')).toBeInTheDocument();
  expect(screen.queryByText('No Workout Plan history yet')).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('No Workout Plan history yet')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'All Workouts' }));
  expect(screen.getByText('No workout history yet')).toBeInTheDocument();
  expect(screen.getByText('No sessions yet')).toBeInTheDocument();
});

test('keeps History Retry focused during a failed retry and announces recovery on success', async () => {
  let failRetry;
  let finishRetry;
  getHistory.mockRejectedValueOnce(new Error('Service unavailable'))
    .mockImplementationOnce(() => new Promise((resolve, reject) => { failRetry = reject; }))
    .mockImplementationOnce(() => new Promise((resolve) => { finishRetry = resolve; }));
  renderHistory();

  const button = await screen.findByRole('button', { name: 'Retry' });
  button.focus();
  fireEvent.click(button);
  expect(button).toHaveFocus();
  expect(button).toHaveAttribute('aria-disabled', 'true');
  fireEvent.click(button);
  expect(getHistory).toHaveBeenCalledTimes(2);

  await act(async () => failRetry(new Error('Still unavailable')));
  expect(screen.getByRole('button', { name: 'Retry' })).toBe(button);
  expect(button).toHaveFocus();
  fireEvent.click(button);
  await act(async () => finishRetry(historyData));

  expect(screen.getByRole('heading', { name: 'Workout History' })).toHaveFocus();
  expect(screen.getByRole('status')).toHaveTextContent('Workout history updated.');
  expect(screen.getByRole('table', { name: 'All workouts' })).toBeInTheDocument();
});

test('searches by exercise name and uses the actual page count', async () => {
  renderHistory();
  expect((await screen.findAllByText('Squat')).length).toBeGreaterThan(0);

  fireEvent.change(screen.getByPlaceholderText('Search workouts or exercises...'), { target: { value: 'PLANK' } });
  await waitFor(() => expect(getHistory).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, search: 'PLANK' })));

  fireEvent.click(screen.getByRole('button', { name: '2' }));
  await waitFor(() => expect(getHistory).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, search: 'PLANK' })));
});

test('clears an empty All Workouts search, keeps the sort, and returns focus', async () => {
  getHistory.mockImplementation(({ page, search }) => Promise.resolve({
    ...historyData,
    sessions: { ...historyData.sessions, page, items: search ? [] : historyData.sessions.items },
  }));
  renderHistory();
  await screen.findByRole('link', { name: /View Summary for Squat/ });
  const search = screen.getByRole('textbox', { name: 'Search workouts' });
  fireEvent.change(screen.getByRole('combobox', { name: 'Sort workout history' }), { target: { value: 'oldest' } });
  fireEvent.change(search, { target: { value: 'banana' } });
  fireEvent.click(await screen.findByRole('button', { name: 'Clear search' }));

  expect(search).toHaveValue('');
  expect(search).toHaveFocus();
  expect(await screen.findByRole('link', { name: /View Summary for Squat/ })).toBeInTheDocument();
  expect(getHistory).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, search: '', sort: 'oldest' }));
});

test('opens By Exercise and renders the prototype master-detail exercise dashboard', async () => {
  renderHistory();
  await screen.findByText('8', { selector: '.history-stat-card strong' });

  fireEvent.click(screen.getByRole('button', { name: 'By Exercise' }));

  expect(await screen.findByRole('heading', { name: 'Exercises', level: 2 })).toBeInTheDocument();
  expect(screen.getAllByRole('heading', { level: 1 })).toEqual([screen.getByRole('heading', { name: 'Workout History' })]);
  expect(await screen.findByRole('heading', { name: 'Squat', level: 2 })).toBeInTheDocument();
  expect(getExerciseHistoryOverview).toHaveBeenCalledWith(expect.any(AbortSignal));
  expect(getExerciseHistory).toHaveBeenCalledWith('squat', { page: 1, signal: expect.any(AbortSignal) });
  expect(screen.getByRole('button', { name: /Squat.*2 sessions/ })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: /Push-up.*1 session/ })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Form Accuracy Trend', level: 3 })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Workout Frequency', level: 3 })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Personal Bests', level: 3 })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /View Form Guide/i })).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Start Squat/i })).not.toBeInTheDocument();
  expect(screen.queryByText('Sit-up')).not.toBeInTheDocument();

  const exerciseSearch = screen.getByRole('textbox', { name: 'Search exercises' });
  fireEvent.change(exerciseSearch, { target: { value: 'no match' } });
  expect(screen.getByText('No matching exercises')).toHaveAttribute('role', 'status');
  expect(screen.getByText(/Showing Squat history/)).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Recent Squat Sessions' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
  expect(exerciseSearch).toHaveValue('');
  expect(exerciseSearch).toHaveFocus();
  expect(screen.getByRole('button', { name: /Squat.*2 sessions/ })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.queryByText(/Showing Squat history/)).not.toBeInTheDocument();
});

test('keeps the exercise list and focus while loading and ignores a superseded selection', async () => {
  let finishPlank, finishPushUp;
  getExerciseHistory.mockImplementation((id) => {
    if (id === 'plank') return new Promise((resolve) => { finishPlank = resolve; });
    if (id === 'push-up') return new Promise((resolve) => { finishPushUp = resolve; });
    return Promise.resolve(squatDetail);
  });
  renderHistory();
  fireEvent.click(screen.getByRole('button', { name: 'By Exercise' }));
  await screen.findByRole('heading', { name: 'Recent Squat Sessions' });

  const rail = screen.getByRole('complementary', { name: 'Exercises' });
  const plank = within(rail).getByRole('button', { name: /Plank/ });
  const pushUp = within(rail).getByRole('button', { name: /Push-up/ });
  plank.focus();
  fireEvent.click(plank);
  expect(plank).toHaveFocus();
  expect(plank).toHaveAttribute('aria-pressed', 'true');
  const exerciseResults = within(screen.getByRole('region', { name: 'Exercise history results' }));
  expect(exerciseResults.getByRole('status')).toHaveTextContent('Loading Plank history');
  expect(pushUp).toBeEnabled();

  pushUp.focus();
  fireEvent.click(pushUp);
  await act(async () => {
    finishPushUp({ ...squatDetail, exercise: 'push-up', name: 'Push-up' });
  });
  await act(async () => {
    finishPlank({ ...squatDetail, exercise: 'plank', name: 'Plank' });
  });

  expect(pushUp).toHaveFocus();
  expect(screen.getByRole('heading', { name: 'Recent Push-up Sessions' })).toBeInTheDocument();
  expect(exerciseResults.getByRole('status')).toHaveTextContent('Push-up history loaded');
  expect(screen.queryByRole('heading', { name: 'Recent Plank Sessions' })).not.toBeInTheDocument();
  expect(getExerciseHistoryOverview).toHaveBeenCalledTimes(1);
});

test('renders one exercise lifetime summary and links exact sessions to the existing summary', async () => {
  mockExerciseId = 'squat';
  renderHistory();

  expect(await screen.findByRole('heading', { name: 'Squat' })).toBeInTheDocument();
  expect(getExerciseHistory).toHaveBeenCalledWith('squat', { page: 1, signal: expect.any(AbortSignal) });
  expect(screen.getByText('60 reps')).toBeInTheDocument();
  expect(screen.getByText('94%', { selector: '.history-personal-bests strong' })).toBeInTheDocument();
  const table = screen.getByRole('table', { name: 'Recent Squat sessions' });
  expect(within(table).getAllByRole('columnheader').map((heading) => heading.textContent)).toEqual([
    'Date & Time', 'Sets × Target', 'Duration', 'Form Accuracy', 'Result', 'Action',
  ]);
  expect(screen.getByRole('link', { name: /^View Summary for Squat from .* at / })).toHaveAttribute('href', '/history/session/squat-detail-1');
  expect(screen.queryByRole('link', { name: 'Back to By Exercise' })).not.toBeInTheDocument();
});

test('provides the dates, scores, and counts represented in the exercise charts', async () => {
  mockExerciseId = 'squat';
  renderHistory();
  const trend = await screen.findByText('View form accuracy values');
  const frequency = screen.getByText('View workout frequency values');
  fireEvent.click(trend);
  fireEvent.click(frequency);

  const accuracyValues = screen.getByRole('table', { name: 'Form accuracy by session' });
  const accuracyRows = within(accuracyValues).getAllByRole('row');
  expect(within(accuracyRows[1]).getByRole('rowheader')).toHaveTextContent('Sep 20, 2026');
  expect(within(accuracyRows[1]).getByRole('cell')).toHaveTextContent('90%');
  expect(within(accuracyRows[2]).getByRole('cell')).toHaveTextContent('94%');

  const frequencyValues = screen.getByRole('table', { name: 'Completed sessions by month and weekday' });
  expect(within(frequencyValues).getByRole('columnheader', { name: 'Tuesday' })).toBeInTheDocument();
  const july = within(frequencyValues).getByRole('rowheader', { name: 'Jul 2026' }).closest('tr');
  expect(within(july).getAllByRole('cell').map((cell) => cell.textContent)).toEqual(['0', '1', '0', '0', '0', '0', '0']);
});
