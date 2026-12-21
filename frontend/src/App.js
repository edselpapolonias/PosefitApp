import React from 'react';
import { createBrowserRouter, createRoutesFromElements, Navigate, Outlet, Route, RouterProvider } from 'react-router-dom';
import AuthPage from './pages/auth/AuthPage';
import DashboardPage from './pages/dashboard/DashboardPage';
import ExerciseSelectionPage from './pages/exercises/ExerciseSelectionPage';
import SquatPage from './pages/exercises/configuration/SquatPage';
import SquatCameraPage from './pages/exercises/camera/SquatCameraPage';
import PlankPage from './pages/exercises/configuration/PlankPage';
import PlankCameraPage from './pages/exercises/camera/PlankCameraPage';
import PushUpPage from './pages/exercises/configuration/PushUpPage';
import PushUpCameraPage from './pages/exercises/camera/PushUpCameraPage';
import LungePage from './pages/exercises/configuration/LungePage';
import LungeCameraPage from './pages/exercises/camera/LungeCameraPage';
import LegRaisePage from './pages/exercises/configuration/LegRaisePage';
import LegRaiseCameraPage from './pages/exercises/camera/LegRaiseCameraPage';
import SessionSummaryPage from './pages/session/SessionSummaryPage';
import WorkoutPlansPage from './pages/workout-plans/WorkoutPlansPage';
import BeginnerFullBodyDetails from './pages/workout-plans/details/BeginnerFullBodyDetails';
import LowerBodyFocusDetails from './pages/workout-plans/details/LowerBodyFocusDetails';
import CoreUpperBodyDetails from './pages/workout-plans/details/CoreUpperBodyDetails';
import HistoryPage from './pages/history/HistoryPage';
import HistorySessionSummaryPage from './pages/history/HistorySessionSummaryPage';
import PlanHistoryPage from './pages/history/PlanHistoryPage';
import ProgressPage from './pages/progress/ProgressPage';
import UserProfilePage from './pages/user/UserProfilePage';
import NotFoundPage from './pages/NotFoundPage';
import ExerciseConnectionNotice from './components/ExerciseConnectionNotice';
import RouteAccessibility from './components/RouteAccessibility';
import SessionRecovery from './components/SessionRecovery';

function PrivateRoute({ children }) {
  const user = localStorage.getItem('user');
  return user ? children : <Navigate to="/login" />;
}

function AppLayout() {
  return (
    <SessionRecovery>
      {(recovery) => (
        <RouteAccessibility titleOverride={recovery ? 'Session expired' : undefined}>
          <ExerciseConnectionNotice />
          {recovery || <Outlet />}
        </RouteAccessibility>
      )}
    </SessionRecovery>
  );
}

const router = createBrowserRouter(createRoutesFromElements(
  <Route element={<AppLayout />}>
    <Route path="/" element={<Navigate to="/login" />} />
    <Route path="/login" handle={{ title: 'Log in' }} element={<AuthPage />} />
    <Route path="/register" handle={{ title: 'Create an Account' }} element={<AuthPage />} />
    <Route path="/dashboard" handle={{ title: 'Dashboard' }} element={<PrivateRoute><DashboardPage /></PrivateRoute>} />
    <Route path="/exercises" handle={{ title: 'Exercise Library' }} element={<PrivateRoute><ExerciseSelectionPage /></PrivateRoute>} />
    <Route path="/exercises/squat" handle={{ title: 'Squat Setup' }} element={<PrivateRoute><SquatPage /></PrivateRoute>} />
    <Route path="/exercises/squat/start" handle={{ title: 'Squat Workout' }} element={<PrivateRoute><SquatCameraPage /></PrivateRoute>} />
    <Route path="/exercises/plank" handle={{ title: 'Plank Setup' }} element={<PrivateRoute><PlankPage /></PrivateRoute>} />
    <Route path="/exercises/plank/start" handle={{ title: 'Plank Workout' }} element={<PrivateRoute><PlankCameraPage /></PrivateRoute>} />
    <Route path="/exercises/push-up" handle={{ title: 'Push-up Setup' }} element={<PrivateRoute><PushUpPage /></PrivateRoute>} />
    <Route path="/exercises/push-up/start" handle={{ title: 'Push-up Workout' }} element={<PrivateRoute><PushUpCameraPage /></PrivateRoute>} />
    <Route path="/exercises/lunge" handle={{ title: 'Lunge Setup' }} element={<PrivateRoute><LungePage /></PrivateRoute>} />
    <Route path="/exercises/lunge/start" handle={{ title: 'Lunge Workout' }} element={<PrivateRoute><LungeCameraPage /></PrivateRoute>} />
    <Route path="/exercises/leg-raise" handle={{ title: 'Leg Raise Setup' }} element={<PrivateRoute><LegRaisePage /></PrivateRoute>} />
    <Route path="/exercises/leg-raise/start" handle={{ title: 'Leg Raise Workout' }} element={<PrivateRoute><LegRaiseCameraPage /></PrivateRoute>} />
    <Route path="/session-summary" handle={{ title: 'Session Summary' }} element={<PrivateRoute><SessionSummaryPage /></PrivateRoute>} />
    <Route path="/workout-plans" handle={{ title: 'Workout Plans' }} element={<PrivateRoute><WorkoutPlansPage /></PrivateRoute>} />
    <Route path="/workout-plans/beginner-full-body" handle={{ title: 'Beginner Full Body' }} element={<PrivateRoute><BeginnerFullBodyDetails /></PrivateRoute>} />
    <Route path="/workout-plans/lower-body-focus" handle={{ title: 'Lower Body Focus' }} element={<PrivateRoute><LowerBodyFocusDetails /></PrivateRoute>} />
    <Route path="/workout-plans/core-upper-body" handle={{ title: 'Core & Upper Body' }} element={<PrivateRoute><CoreUpperBodyDetails /></PrivateRoute>} />
    <Route path="/history" handle={{ title: 'Workout History' }} element={<PrivateRoute><HistoryPage /></PrivateRoute>} />
    <Route path="/history/exercise/:exerciseId" handle={{ title: 'Exercise History' }} element={<PrivateRoute><HistoryPage /></PrivateRoute>} />
    <Route path="/history/plan/:planInstanceId" handle={{ title: 'Workout Plan History' }} element={<PrivateRoute><PlanHistoryPage /></PrivateRoute>} />
    <Route path="/history/session/:sessionId" handle={{ title: 'Saved Session Summary' }} element={<PrivateRoute><HistorySessionSummaryPage /></PrivateRoute>} />
    <Route path="/progress" handle={{ title: 'Progress' }} element={<PrivateRoute><ProgressPage /></PrivateRoute>} />
    <Route path="/user" handle={{ title: 'User Profile' }} element={<PrivateRoute><UserProfilePage /></PrivateRoute>} />
    <Route path="*" handle={{ title: 'Page Not Found' }} element={<NotFoundPage />} />
  </Route>,
));

function App() {
  return <RouterProvider router={router} />;
}

export default App;
