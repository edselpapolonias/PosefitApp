import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import CameraInactivityOverlay, { CameraCancelledSession } from './CameraInactivityOverlay';

test('shows the remaining time and directs a user out of frame back to the camera', () => {
  render(<CameraInactivityOverlay isWarningVisible isPersonMissing remainingSeconds={150} />);
  expect(screen.getByText('No person detected')).toBeInTheDocument();
  expect(screen.getByText('02:30')).toBeInTheDocument();
  expect(screen.getByText('Step back into view to continue.')).toBeInTheDocument();
});

test('offers a camera recovery action before the inactivity warning timer appears', () => {
  const onBackToSetup = jest.fn();
  render(<CameraInactivityOverlay isCameraInterrupted isPersonMissing onBackToSetup={onBackToSetup} />);
  expect(screen.getByText('Camera interrupted')).toBeInTheDocument();
  expect(screen.queryByText('No person detected')).not.toBeInTheDocument();
  expect(screen.queryByText('Time remaining')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Back to setup' }));
  expect(onBackToSetup).toHaveBeenCalledTimes(1);
});

test.each([
  [false, 'Back to Exercises'],
  [true, 'Back to Workout Plan'],
])('focuses the recovery action and opens the right destination after cancellation', (isWorkoutPlan, actionLabel) => {
  const onBack = jest.fn();
  render(<CameraCancelledSession isWorkoutPlan={isWorkoutPlan} onBack={onBack} />);
  expect(screen.getByRole('heading', { name: 'Session Automatically Cancelled' })).toBeInTheDocument();
  const recovery = screen.getByRole('button', { name: actionLabel });
  expect(recovery).toHaveFocus();
  fireEvent.click(recovery);
  expect(onBack).toHaveBeenCalledTimes(1);
});
