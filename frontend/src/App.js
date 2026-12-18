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
import ExerciseConnectionNotice from './components/ExerciseConnectionNotice';
import FitnessProfileOnboardingGate from './features/fitnessProfile/FitnessProfileOnboarding';

function PrivateRoute({ children }) {
  const user = localStorage.getItem('user');
  return user ? children : <Navigate to="/login" />;
}

function AppLayout() {
  return (
    <>
      <ExerciseConnectionNotice />
      <FitnessProfileOnboardingGate />
      <Outlet />
    </>
  );
}

const router = createBrowserRouter(createRoutesFromElements(
  <Route element={<AppLayout />}>
    <Route path="/" element={<Navigate to="/login" />} />
    <Route path="/login" element={<AuthPage />} />
    <Route path="/register" element={<AuthPage />} />
    <Route path="/dashboard" element={<PrivateRoute><DashboardPage /></PrivateRoute>} />
    <Route path="/exercises" element={<PrivateRoute><ExerciseSelectionPage /></PrivateRoute>} />
    <Route path="/exercises/squat" element={<PrivateRoute><SquatPage /></PrivateRoute>} />
    <Route path="/exercises/squat/start" element={<PrivateRoute><SquatCameraPage /></PrivateRoute>} />
    <Route path="/exercises/plank" element={<PrivateRoute><PlankPage /></PrivateRoute>} />
    <Route path="/exercises/plank/start" element={<PrivateRoute><PlankCameraPage /></PrivateRoute>} />
    <Route path="/exercises/push-up" element={<PrivateRoute><PushUpPage /></PrivateRoute>} />
    <Route path="/exercises/push-up/start" element={<PrivateRoute><PushUpCameraPage /></PrivateRoute>} />
    <Route path="/exercises/lunge" element={<PrivateRoute><LungePage /></PrivateRoute>} />
    <Route path="/exercises/lunge/start" element={<PrivateRoute><LungeCameraPage /></PrivateRoute>} />
    <Route path="/exercises/leg-raise" element={<PrivateRoute><LegRaisePage /></PrivateRoute>} />
    <Route path="/exercises/leg-raise/start" element={<PrivateRoute><LegRaiseCameraPage /></PrivateRoute>} />
    <Route path="/session-summary" element={<PrivateRoute><SessionSummaryPage /></PrivateRoute>} />
    <Route path="/workout-plans" element={<PrivateRoute><WorkoutPlansPage /></PrivateRoute>} />
    <Route path="/workout-plans/beginner-full-body" element={<PrivateRoute><BeginnerFullBodyDetails /></PrivateRoute>} />
    <Route path="/workout-plans/lower-body-focus" element={<PrivateRoute><LowerBodyFocusDetails /></PrivateRoute>} />
    <Route path="/workout-plans/core-upper-body" element={<PrivateRoute><CoreUpperBodyDetails /></PrivateRoute>} />
    <Route path="/history" element={<PrivateRoute><HistoryPage /></PrivateRoute>} />
    <Route path="/history/exercise/:exerciseId" element={<PrivateRoute><HistoryPage /></PrivateRoute>} />
    <Route path="/history/plan/:planInstanceId" element={<PrivateRoute><PlanHistoryPage /></PrivateRoute>} />
    <Route path="/history/session/:sessionId" element={<PrivateRoute><HistorySessionSummaryPage /></PrivateRoute>} />
    <Route path="/progress" element={<PrivateRoute><ProgressPage /></PrivateRoute>} />
    <Route path="/user" element={<PrivateRoute><UserProfilePage /></PrivateRoute>} />
    <Route path="*" element={null} />
  </Route>,
));

function App() {
  return <RouterProvider router={router} />;
}

export default App;
