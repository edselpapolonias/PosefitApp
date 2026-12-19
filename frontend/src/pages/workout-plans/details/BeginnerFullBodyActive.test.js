import React from 'react';
import { fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import BeginnerFullBodyDetails from './BeginnerFullBodyDetails';
import { beginnerFullBodyPlan, beginnerScheduleByWeek } from './beginnerFullBodyData';
import { activePlanSchedule, activePlanProgress, addDays, localDateKey } from './beginnerActivePlan';

jest.mock('axios', () => ({
  get: jest.fn(() => Promise.resolve({ data: { csrf_token: 'test' } })),
  post: jest.fn(() => Promise.resolve({ data: {} })),
}));

const mockNavigate = jest.fn();
const mockFetchActivePlan = jest.fn();
const mockEndWorkoutPlan = jest.fn();
let mockPersisted = null;
let mockSearch = '';
jest.mock('../../../services/workoutPlanService', () => ({
  fetchActiveWorkoutPlan: (...args) => mockFetchActivePlan(...args),
  startBeginnerPlan: () => { mockPersisted = { id: 'beginner-full-body', instanceId: 1, startDate: '2026-09-14', activeWeek: 1, completedWorkoutIds: [] }; return Promise.resolve(mockPersisted); },
  endWorkoutPlan: (...args) => mockEndWorkoutPlan(...args),
}));
beforeAll(() => { HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); }; HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); }; });
jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...props }) => <a href={typeof to === 'string' ? to : to.search} {...props}>{children}</a>,
  useLocation: () => ({ search: mockSearch, key: 'test-location' }),
  useNavigate: () => mockNavigate,
}), { virtual: true });
jest.mock('../../../components/Navbar', () => ({ activeItem }) => <nav>{activeItem}</nav>);
beforeEach(() => {
  mockPersisted = null;
  mockSearch = '';
  mockFetchActivePlan.mockReset().mockImplementation(() => Promise.resolve(mockPersisted));
  mockEndWorkoutPlan.mockReset().mockImplementation(async () => { mockPersisted = null; });
  sessionStorage.clear();
  localStorage.clear();
  mockNavigate.mockClear();
});

test('reuses all 12 prescriptions and schedules Monday, Wednesday, Friday across a year boundary', () => {
  const plan = { id: beginnerFullBodyPlan.id, startDate: '2026-12-28', completedWorkoutIds: [] };
  const weeks = activePlanSchedule(plan);
  expect(plan.startDate).toBe('2026-12-28');
  expect(weeks.flatMap((week) => week.workouts)).toHaveLength(12);
  weeks.forEach((week) => {
    expect(week.workouts.map((workout) => workout.date.getDay())).toEqual([1, 3, 5]);
    week.workouts.forEach((workout, index) => expect(workout.exercises).toBe(beginnerScheduleByWeek[week.week][index].exercises));
  });
  expect(localDateKey(weeks[1].start)).toBe('2027-01-04');
  expect(activePlanProgress(plan, weeks)).toMatchObject({ completed: 0, remaining: 12, percent: 0, weeksCompleted: 0 });
  const completedWorkoutIds = [...weeks[0].workouts.map((workout) => workout.id), 'unknown', weeks[0].workouts[0].id];
  expect(activePlanProgress({ ...plan, completedWorkoutIds }, weeks)).toMatchObject({ completed: 3, remaining: 9, percent: 25, weeksCompleted: 1 });
});

test('activation, static actions, synchronized calendar and restoration', async () => {
  const { unmount } = render(<BeginnerFullBodyDetails />);
  fireEvent.click(await screen.findByRole('button', { name: 'Start This Plan' }));
  fireEvent.click(screen.getByRole('button', { name: 'Start Plan' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'End Plan' })).toBeInTheDocument());
  expect(screen.getByText(/Active Plan/)).toBeInTheDocument();
  const stored = mockPersisted;
  fireEvent.click(screen.getByRole('button', { name: 'Start Workout' }));
  expect(mockNavigate).toHaveBeenCalledWith(
    { pathname: '/exercises/squat/start', search: expect.stringContaining('workoutSession=') },
    { state: expect.objectContaining({ workoutConfig: expect.objectContaining({ sets: 1, reps: 10 }) }) },
  );
  expect(mockPersisted).toBe(stored);
  [1, 2, 3, 4].forEach((week) => {
    fireEvent.click(screen.getByRole('tab', { name: new RegExp(`^Week ${week} `) }));
    const panel = screen.getByRole('tabpanel');
    expect(panel).toHaveAttribute('data-week', String(week));
    expect(within(panel).getAllByRole('article')).toHaveLength(3);
    const dates = [...panel.querySelectorAll('time')].map((time) => time.dateTime);
    const calendar = screen.getByRole('heading', { name: 'Weekly Calendar' }).closest('section');
    expect([...calendar.querySelectorAll('.is-workout time')].map((time) => time.dateTime)).toEqual(dates);
    expect(within(panel).getAllByText(/^Day \d+$/).map((item) => item.textContent)).toEqual([1, 2, 3].map((day) => `Day ${(week - 1) * 3 + day}`));
  });
  expect(screen.getByRole('button', { name: 'Next week' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Previous week' }));
  expect(screen.getByRole('tabpanel')).toHaveAttribute('data-week', '3');
  expect(screen.getByText('0 of 12 workouts completed')).toBeInTheDocument();
  unmount();
  render(<BeginnerFullBodyDetails />);
  await waitFor(() => expect(screen.getByText(/Active Plan/)).toBeInTheDocument());
  expect(mockPersisted.startDate).toBe(stored.startDate);
});

test('End Plan requires confirmation, offers retry, and stays ended after reopening', async () => {
  const { unmount } = render(<BeginnerFullBodyDetails />);
  expect(screen.queryByRole('button', { name: /Save Plan|Plan Saved/ })).not.toBeInTheDocument();
  fireEvent.click(await screen.findByRole('button', { name: 'Start This Plan' }));
  fireEvent.click(screen.getByRole('button', { name: 'Start Plan' }));
  const trigger = await screen.findByRole('button', { name: 'End Plan' });
  fireEvent.click(trigger);
  const dialog = screen.getByRole('dialog', { name: 'End Beginner Full Body?' });
  const keepPlan = within(dialog).getByRole('button', { name: 'Keep Plan' });
  expect(keepPlan).toHaveFocus();
  expect(mockEndWorkoutPlan).not.toHaveBeenCalled();
  fireEvent.click(keepPlan);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
  expect(mockEndWorkoutPlan).not.toHaveBeenCalled();

  mockEndWorkoutPlan.mockRejectedValueOnce(new Error('Offline'));
  fireEvent.click(trigger);
  const reopened = screen.getByRole('dialog', { name: 'End Beginner Full Body?' });
  const endPlan = within(reopened).getByRole('button', { name: 'End Plan' });
  fireEvent.click(endPlan);
  expect(await within(reopened).findByRole('alert')).toHaveTextContent('Unable to end the plan');
  fireEvent.click(endPlan);
  await waitFor(() => expect(screen.getByRole('button', { name: 'Start This Plan' })).toBeInTheDocument());
  expect(mockEndWorkoutPlan).toHaveBeenCalledTimes(2);
  expect(screen.getByRole('button', { name: 'Start This Plan' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Exercises in This Plan' })).toBeInTheDocument();
  expect(sessionStorage.getItem('posefitActiveWorkoutPlan')).toBeNull();

  expect(mockNavigate).not.toHaveBeenCalled();
  unmount();
  render(<BeginnerFullBodyDetails />);
  expect(await screen.findByRole('button', { name: 'Start This Plan' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'End Plan' })).not.toBeInTheDocument();
});

test('a future workout shows its scheduled date and keeps the existing early start path', async () => {
  mockPersisted = {
    id: 'beginner-full-body',
    instanceId: 1,
    startDate: localDateKey(addDays(new Date(), 14)),
    activeWeek: 1,
    completedWorkoutIds: [],
  };
  const date = activePlanSchedule(mockPersisted)[0].workouts[0].date;
  render(<BeginnerFullBodyDetails />);

  const workout = await screen.findByRole('article', { name: 'DAY 1, Monday' });
  const earlyStart = within(workout).getByRole('button', { name: 'Train early' });
  expect(earlyStart).toHaveAccessibleDescription(`Scheduled for ${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`);
  fireEvent.click(earlyStart);
  expect(mockNavigate).toHaveBeenCalledWith(
    { pathname: '/exercises/squat/start', search: expect.stringContaining('workoutSession=') },
    { state: expect.objectContaining({ workoutConfig: expect.objectContaining({ sets: 1, reps: 10 }) }) },
  );
});

test('opens the linked week and focuses its exact workout, leaving workout order intact', async () => {
  mockSearch = '?workout=week-2-monday';
  mockPersisted = {
    id: 'beginner-full-body',
    instanceId: 1,
    startDate: '2026-09-14',
    activeWeek: 3,
    completedWorkoutIds: beginnerScheduleByWeek[1].map(({ id }) => id),
  };
  render(<BeginnerFullBodyDetails />);

  const workout = await screen.findByRole('article', { name: 'DAY 4, Monday' });
  const nextWorkoutLink = screen.getByRole('link', { name: /Next workout/ });
  expect(nextWorkoutLink).toHaveAttribute('href', '?workout=week-2-monday');
  expect(within(nextWorkoutLink).getByText('Monday, September 21, 2026')).toHaveAttribute('dateTime', '2026-09-21');
  expect(screen.getByRole('tabpanel')).toHaveAttribute('data-week', '2');
  expect(workout).toHaveFocus();
  expect(within(workout).getByRole('button', { name: 'Start Workout' })).toBeEnabled();
  expect(within(screen.getByRole('article', { name: 'DAY 5, Wednesday' })).getByRole('button', { name: 'Upcoming' })).toBeDisabled();
  expect(mockNavigate).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('tab', { name: /^Week 3 / }));
  expect(screen.getByRole('tabpanel')).toHaveAttribute('data-week', '3');
});

test('keeps activation unavailable while checking and recovers an active plan after retry', async () => {
  mockPersisted = { id: 'beginner-full-body', instanceId: 1, startDate: '2026-09-14', activeWeek: 2, completedWorkoutIds: [] };
  mockFetchActivePlan.mockRejectedValueOnce(new Error('Unavailable'));
  render(<BeginnerFullBodyDetails />);

  expect(screen.getByRole('status')).toHaveTextContent('Checking plan status');
  expect(screen.queryByRole('button', { name: 'Start This Plan' })).not.toBeInTheDocument();
  expect(await screen.findByRole('alert')).toHaveTextContent('We couldn’t check your plan status');
  expect(screen.queryByRole('button', { name: 'Start This Plan' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Retry loading plan' }));
  expect(screen.getByRole('status')).toHaveTextContent('Checking plan status');

  expect(await screen.findByRole('heading', { name: 'Week 2 workouts' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'End Plan' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Start This Plan' })).not.toBeInTheDocument();
  expect(mockFetchActivePlan).toHaveBeenCalledTimes(2);
});

test('week tabs use one tab stop and update the heading and focus with arrow keys', async () => {
  mockPersisted = { id: 'beginner-full-body', instanceId: 1, startDate: '2026-09-14', activeWeek: 1, completedWorkoutIds: [] };
  render(<BeginnerFullBodyDetails />);

  await screen.findByRole('heading', { name: 'Week 1 workouts' });
  const [first, second, , last] = within(screen.getByRole('tablist', { name: 'Choose workout week' })).getAllByRole('tab');
  expect(first).toHaveAttribute('tabindex', '0');
  expect(second).toHaveAttribute('tabindex', '-1');
  first.focus();
  fireEvent.keyDown(first, { key: 'ArrowLeft' });
  expect(last).toHaveFocus();
  expect(last).toHaveAttribute('aria-selected', 'true');
  expect(screen.getByRole('heading', { name: 'Week 4 workouts' })).toBeInTheDocument();
  fireEvent.keyDown(last, { key: 'Home' });
  fireEvent.keyDown(first, { key: 'ArrowRight' });
  expect(second).toHaveFocus();
  expect(second).toHaveAttribute('tabindex', '0');
  expect(screen.getByRole('heading', { name: 'Week 2 workouts' })).toBeInTheDocument();
});
