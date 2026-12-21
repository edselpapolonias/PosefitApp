import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import axios from 'axios';
import App from './App';
import RouteAccessibility from './components/RouteAccessibility';
import SessionRecovery from './components/SessionRecovery';
import { apiUrl } from './services/apiConfig';

let mockLocation;
let mockTitle;

jest.mock('react-router-dom', () => {
  const ReactModule = require('react');
  return {
    createBrowserRouter: (routes) => routes,
    createRoutesFromElements: (routes) => routes,
    RouterProvider: ({ router }) => router,
    Route: ({ path, element, children }) => path
      ? ReactModule.createElement(ReactModule.Fragment, null,
        ReactModule.createElement('div', { 'data-testid': 'app-route' }, path),
        path === '*' ? element : null)
      : children,
    Navigate: () => null,
    Link: ({ to, children }) => <a href={to}>{children}</a>,
    useLocation: () => mockLocation,
    useMatches: () => [{ handle: { title: mockTitle } }],
  };
}, { virtual: true });

jest.mock('./pages/auth/AuthPage', () => () => null);
jest.mock('./pages/dashboard/DashboardPage', () => () => null);
jest.mock('./pages/exercises/ExerciseSelectionPage', () => () => null);
jest.mock('./pages/exercises/configuration/SquatPage', () => () => null);
jest.mock('./pages/exercises/camera/SquatCameraPage', () => () => null);
jest.mock('./pages/exercises/configuration/PlankPage', () => () => null);
jest.mock('./pages/exercises/camera/PlankCameraPage', () => () => null);
jest.mock('./pages/exercises/configuration/PushUpPage', () => () => null);
jest.mock('./pages/exercises/camera/PushUpCameraPage', () => () => null);
jest.mock('./pages/exercises/configuration/LungePage', () => () => null);
jest.mock('./pages/exercises/camera/LungeCameraPage', () => () => null);
jest.mock('./pages/exercises/configuration/LegRaisePage', () => () => null);
jest.mock('./pages/exercises/camera/LegRaiseCameraPage', () => () => null);
jest.mock('./pages/session/SessionSummaryPage', () => () => null);
jest.mock('./pages/workout-plans/WorkoutPlansPage', () => () => null);
jest.mock('./pages/workout-plans/details/BeginnerFullBodyDetails', () => () => null);
jest.mock('./pages/workout-plans/details/LowerBodyFocusDetails', () => () => null);
jest.mock('./pages/workout-plans/details/CoreUpperBodyDetails', () => () => null);
jest.mock('./pages/history/HistoryPage', () => () => null);
jest.mock('./pages/history/PlanHistoryPage', () => () => null);
jest.mock('./pages/history/HistorySessionSummaryPage', () => () => null);
jest.mock('./pages/progress/ProgressPage', () => () => null);
jest.mock('./pages/user/UserProfilePage', () => () => null);
jest.mock('./components/Navbar', () => () => <nav aria-label="Primary navigation" />);

beforeEach(() => {
  localStorage.clear();
  mockLocation = { pathname: '/dashboard', search: '' };
  mockTitle = 'Dashboard';
});

test('keeps every PoseFit route registered after reorganizing pages', () => {
  const { getAllByTestId } = render(<App />);

  expect(getAllByTestId('app-route').map((route) => route.textContent)).toEqual([
    '/',
    '/login',
    '/register',
    '/dashboard',
    '/exercises',
    '/exercises/squat',
    '/exercises/squat/start',
    '/exercises/plank',
    '/exercises/plank/start',
    '/exercises/push-up',
    '/exercises/push-up/start',
    '/exercises/lunge',
    '/exercises/lunge/start',
    '/exercises/leg-raise',
    '/exercises/leg-raise/start',
    '/session-summary',
    '/workout-plans',
    '/workout-plans/beginner-full-body',
    '/workout-plans/lower-body-focus',
    '/workout-plans/core-upper-body',
    '/history',
    '/history/exercise/:exerciseId',
    '/history/plan/:planInstanceId',
    '/history/session/:sessionId',
    '/progress',
    '/user',
    '*',
  ]);
});

test('the catch-all route offers a dashboard link when signed in', () => {
  localStorage.setItem('user', JSON.stringify({ username: 'pose-user' }));
  render(<App />);
  expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Back to Dashboard' })).toHaveAttribute('href', '/dashboard');
  expect(screen.getByRole('navigation', { name: 'Primary navigation' })).toBeInTheDocument();
});

test('the catch-all route offers login when signed out', () => {
  render(<App />);
  expect(screen.getByRole('link', { name: 'Go to login' })).toHaveAttribute('href', '/login');
});

test('the skip link moves focus directly to the current main landmark', () => {
  render(<RouteAccessibility><nav><button>Dashboard</button></nav><main><h1>Dashboard</h1></main></RouteAccessibility>);

  expect(document.title).toBe('Dashboard | PoseFit');
  const skipLink = screen.getByRole('link', { name: 'Skip to main content' });
  const main = screen.getByRole('main');
  expect(skipLink).toHaveAttribute('href', `#${main.id}`);
  fireEvent.click(skipLink);
  expect(main).toHaveFocus();
});

test('updates the tab title when the session expires without a route change', async () => {
  const interceptor = jest.spyOn(axios.interceptors.response, 'use');
  try {
    localStorage.setItem('user', JSON.stringify({ username: 'pose-user' }));
    mockLocation = { pathname: '/history', search: '?view=plans' };
    mockTitle = 'Workout History';
    const page = () => (
      <SessionRecovery>
        {(recovery) => (
          <RouteAccessibility titleOverride={recovery ? 'Session expired' : undefined}>
            {recovery || <main><h1>{mockTitle}</h1></main>}
          </RouteAccessibility>
        )}
      </SessionRecovery>
    );
    const { rerender } = render(page());
    expect(document.title).toBe('Workout History | PoseFit');

    const [, onRejected] = interceptor.mock.lastCall;
    const failure = {
      config: { method: 'get', withCredentials: true, url: apiUrl('/api/users/history/') },
      response: { status: 401 },
    };
    await act(async () => {
      await expect(onRejected(failure)).rejects.toBe(failure);
    });
    expect(screen.getByRole('heading', { name: 'Your session has expired' })).toHaveFocus();
    expect(document.title).toBe('Session expired | PoseFit');

    mockLocation = { pathname: '/login', search: '' };
    mockTitle = 'Log in';
    rerender(page());
    expect(document.title).toBe('Log in | PoseFit');
  } finally {
    interceptor.mockRestore();
  }
});

test('keyboard navigation moves focus to the new heading as its content loads', async () => {
  const page = (heading) => <RouteAccessibility>
    <nav><button>Saved session</button></nav>
    <main key={heading}><h1>{heading}</h1></main>
  </RouteAccessibility>;
  const { rerender } = render(page('Dashboard'));
  const trigger = screen.getByRole('button', { name: 'Saved session' });
  trigger.focus();
  fireEvent.keyDown(trigger, { key: 'Enter' });

  mockLocation = { pathname: '/history/session/1', search: '' };
  mockTitle = 'Saved Session Summary';
  rerender(page('Loading session'));
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Loading session' })).toHaveFocus());

  rerender(page('Session Summary'));
  await waitFor(() => expect(screen.getByRole('heading', { name: 'Session Summary' })).toHaveFocus());
  expect(document.title).toBe('Saved Session Summary | PoseFit');
});
