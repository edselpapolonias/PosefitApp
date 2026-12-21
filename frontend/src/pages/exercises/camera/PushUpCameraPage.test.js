import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import PushUpCameraPage from './PushUpCameraPage';
import LungeCameraPage from './LungeCameraPage';
import { analyzeLunge, classifyLungeDepth, validateLungePosition } from '../../../exercises/lunge';
import { speak } from '../../../utils/speechFeedback';
import { analyzePushUp, validatePushUpPosition } from '../../../exercises/pushUp';
import { COUNTDOWN_DISPLAY_DELAY, INACTIVITY_TIMEOUT } from '../../../hooks/useCameraInactivity';
import { readLatestSessionResult } from '../../../services/summaryService';

const mockNavigate = jest.fn();
let mockTargetReps;
let mockTargetSets;
let mockWorkoutContext;
let mockVideo;
let mockResults;

jest.mock('react-router-dom', () => ({
  useBlocker: () => ({ state: 'unblocked' }),
  useLocation: () => ({
    state: {
      workoutConfig: { sets: mockTargetSets, reps: mockTargetReps, rest: 30 },
      workoutContext: mockWorkoutContext,
    },
  }),
  useNavigate: () => mockNavigate,
  useSearchParams: () => [new URLSearchParams()],
}), { virtual: true });
jest.mock('@mediapipe/camera_utils', () => ({
  Camera: function (video) {
    mockVideo = video;
    this.start = async () => {};
    this.stop = () => {};
  },
}));
jest.mock('@mediapipe/drawing_utils', () => ({ drawConnectors: jest.fn(), drawLandmarks: jest.fn() }));
jest.mock('@mediapipe/pose', () => ({
  Pose: function () {
    this.setOptions = () => {};
    this.onResults = (callback) => { mockResults = callback; };
    this.close = () => {};
  },
}));
jest.mock('../../../exercises/pushUp', () => ({
  ...jest.requireActual('../../../exercises/pushUp'),
  analyzePushUp: jest.fn(),
  validatePushUpPosition: jest.fn(),
}));
jest.mock('../../../exercises/lunge', () => ({
  ...jest.requireActual('../../../exercises/lunge'),
  analyzeLunge: jest.fn(),
  validateLungePosition: jest.fn(),
}));
jest.mock('../../../components/ExerciseReadinessCheck', () => ({
  __esModule: true,
  default: ({ onReady }) => <button type="button" onClick={onReady}>Start Session</button>,
}));
jest.mock('../../../utils/speechFeedback', () => ({ speak: jest.fn() }));

let now;

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(performance, 'now').mockImplementation(() => now);
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    clearRect: jest.fn(), drawImage: jest.fn(), beginPath: jest.fn(),
    arc: jest.fn(), fill: jest.fn(), fillText: jest.fn(),
  });
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { cancel: jest.fn() } });
  now = 0;
  mockTargetReps = 2;
  mockTargetSets = 1;
  mockWorkoutContext = undefined;
  mockNavigate.mockClear();
  speak.mockClear();
  sessionStorage.clear();
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  delete window.speechSynthesis;
});

async function startSession(page = <PushUpCameraPage />) {
  const view = render(page);
  fireEvent.click(screen.getByRole('button', { name: 'Start Session' }));
  await screen.findByRole('button', { name: 'End and review results' });
  return view;
}

function recordRep() {
  validatePushUpPosition.mockReturnValue({ status: 'ready', activeSide: 'left' });
  const frames = [['top', 165], ['bottom', 75], ['top', 165]];
  act(() => {
    for (const [phase, elbowAngle] of frames) {
      now += 150;
      analyzePushUp.mockReturnValue({
        phase, elbowAngle, bodyAligned: true, armsBalanced: true, classification: 'good',
        bodyAngle: 180, armDifference: 0, feedback: 'Good alignment', feedbackDetail: 'Keep your body straight.',
        landmarks: { elbow: { x: 0.5, y: 0.5 } },
      });
      mockResults({ image: { width: 640, height: 480 }, poseLandmarks: Array(33).fill({}) });
    }
  });
}

function advanceInactivity(milliseconds) {
  now += milliseconds;
  act(() => jest.advanceTimersByTime(250));
}

test('keeps End and review results in the header and replaces it while completed results are prepared', async () => {
  mockTargetReps = 1;
  await startSession();
  expect(within(screen.getByRole('banner')).getByRole('button', { name: 'End and review results' })).toBeInTheDocument();

  recordRep();

  expect(screen.queryByRole('button', { name: 'End and review results' })).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Workout complete. Preparing your session summary.');
  act(() => jest.advanceTimersByTime(2500));
  expect(readLatestSessionResult()).toMatchObject({ status: 'completed', correctReps: 1 });
  expect(mockNavigate).toHaveBeenCalledTimes(1);
});

test('offers End and save in the inactivity warning after recording progress', async () => {
  await startSession();
  recordRep();
  advanceInactivity(COUNTDOWN_DISPLAY_DELAY);

  expect(screen.queryByText('Good alignment')).not.toBeInTheDocument();
  expect(screen.queryByText('Body tracking active.')).not.toBeInTheDocument();
  expect(within(screen.getByRole('banner')).getByText('Tracking paused')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'End and save' }));

  expect(readLatestSessionResult()).toMatchObject({ status: 'ended', correctReps: 1 });
  expect(mockNavigate).toHaveBeenCalledTimes(1);
});

test('keeps recorded progress and opens the partial summary after the inactivity timeout', async () => {
  await startSession();
  recordRep();
  advanceInactivity(INACTIVITY_TIMEOUT);

  expect(readLatestSessionResult()).toMatchObject({
    status: 'ended', correctReps: 1, setResults: [{ goodReps: 1 }],
  });
  expect(mockNavigate).toHaveBeenCalledWith('/session-summary', expect.objectContaining({
    replace: true,
    state: expect.objectContaining({ endedForInactivity: true }),
  }));
  expect(mockNavigate).toHaveBeenCalledTimes(1);
});

test('cancels without creating a summary when no progress was recorded', async () => {
  await startSession();
  fireEvent(mockVideo, new Event('stalled'));
  advanceInactivity(INACTIVITY_TIMEOUT);

  expect(screen.getByText('Session Automatically Cancelled')).toBeInTheDocument();
  expect(screen.getByText('The camera feed did not return before the inactivity timer expired.')).toBeVisible();
  const recovery = screen.getByRole('button', { name: 'Back to Exercises' });
  expect(recovery).toHaveFocus();
  expect(screen.getAllByRole('button')).toEqual([recovery]);
  expect(readLatestSessionResult()).toBeNull();
  expect(mockNavigate).not.toHaveBeenCalled();
});


test('keeps progress visible during camera interruption and recovery', async () => {
  mockTargetReps = 3;
  await startSession();
  recordRep();

  const coaching = within(screen.getByRole('region', { name: 'Live feedback' }));
  const reps = within(screen.getByRole('region', { name: 'Reps' }));
  expect(reps.getByText('1')).toBeVisible();
  expect(reps.getByText('of 3 reps')).toBeVisible();
  expect(coaching.getByText('Good alignment')).toBeVisible();
  expect(screen.getByRole('status')).toHaveTextContent('Body tracking active.');

  fireEvent(mockVideo, new Event('stalled'));
  expect(coaching.getByText('Camera interrupted')).toBeVisible();
  expect(coaching.queryByText('Good alignment')).not.toBeInTheDocument();
  expect(coaching.getByRole('button', { name: 'End and save' })).toBeVisible();
  expect(screen.getByRole('status')).toHaveTextContent('Camera interrupted.');
  const guide = screen.getByText('Camera setup guide');
  const instruction = screen.getByText('Position the camera at your side');
  expect(instruction).not.toBeVisible();
  fireEvent.click(guide);
  expect(instruction).toBeVisible();
  expect(within(screen.getByRole('region', { name: 'Camera preview' })).queryByText('Position the camera at your side')).not.toBeInTheDocument();
  fireEvent.click(guide);
  expect(instruction).not.toBeVisible();

  fireEvent(mockVideo, new Event('playing'));
  expect(coaching.getByText('Waiting for tracking')).toBeVisible();
  expect(coaching.queryByText('Good alignment')).not.toBeInTheDocument();

  recordRep();
  expect(reps.getByText('2')).toBeVisible();
  expect(screen.getByRole('status')).toHaveTextContent('Body tracking active.');
});

test('shows one rest clock and announces the next set and target without reading each tick', async () => {
  mockTargetReps = 1;
  mockTargetSets = 2;
  await startSession();
  recordRep();

  const preview = within(screen.getByRole('region', { name: 'Camera preview' }));
  expect(preview.getByText('00:30')).toBeVisible();
  expect(preview.getByText('Next set 2 of 2 · 1 rep')).toBeVisible();
  expect(screen.getAllByText('00:30')).toHaveLength(1);
  const announcement = screen.getByRole('status');
  expect(announcement).toHaveTextContent('Rest started. Next set 2 of 2 · 1 rep.');
  expect(screen.queryByText('Good alignment')).not.toBeInTheDocument();
  fireEvent.click(screen.getByText('Camera setup guide'));
  expect(screen.getByText('Position the camera at your side')).toBeVisible();

  act(() => jest.advanceTimersByTime(1000));
  expect(preview.getByText('00:29')).toBeVisible();
  expect(announcement).toHaveTextContent('Rest started. Next set 2 of 2 · 1 rep.');
});

function recordLunge(frontLeg) {
  validateLungePosition.mockReturnValue({ status: 'ready' });
  const frames = [['start', 170], ['bottom', 90], ['bottom', 90], ['bottom', 90], ['start', 170]];
  act(() => {
    for (const [phase, frontKneeAngle] of frames) {
      now += 150;
      analyzeLunge.mockReturnValue({
        phase, frontKneeAngle, frontLeg, depthClass: classifyLungeDepth(frontKneeAngle),
        classification: 'good', feedback: 'Good depth', landmarks: { knee: { x: 0.5, y: 0.5 } },
      });
      mockResults({ image: { width: 640, height: 480 }, poseLandmarks: Array(33).fill({}) });
    }
  });
}

test('retains the voice preference across plan exercises and displays the count for each leg', async () => {
  mockWorkoutContext = {
    source: 'workout-plan', workoutSessionId: 'plan-workout-for-camera-test',
    planName: 'Workout plan', week: 1, currentRound: 1, currentSet: 1, totalSets: 2,
    currentExercise: 'push-up', target: { reps: 10, rest: 30 },
  };
  const first = await startSession();
  const voice = screen.getByRole('button', { name: 'Voice coaching', pressed: true });
  fireEvent.click(voice);
  expect(voice).toHaveAttribute('aria-pressed', 'false');
  expect(window.speechSynthesis.cancel).toHaveBeenCalledTimes(1);
  first.unmount();

  mockWorkoutContext = {
    ...mockWorkoutContext, currentExercise: 'lunge', currentSet: 2, target: { reps: 10, rest: 30, perLeg: true },
  };
  const next = await startSession(<LungeCameraPage />);
  const mutedVoice = screen.getByRole('button', { name: 'Voice coaching', pressed: false });
  const progress = within(screen.getByRole('region', { name: 'Reps' }));
  recordLunge('left');
  recordLunge('left');
  recordLunge('right');
  expect(progress.getByText('Left 2 of 10')).toBeVisible();
  expect(progress.getByText('Right 1 of 10')).toBeVisible();
  expect(speak).not.toHaveBeenCalled();

  fireEvent.click(mutedVoice);
  expect(mutedVoice).toHaveAttribute('aria-pressed', 'true');
  recordLunge('right');
  expect(speak).toHaveBeenCalled();
  next.unmount();

  await startSession(<LungeCameraPage />);
  expect(screen.getByRole('button', { name: 'Voice coaching', pressed: true })).toBeVisible();
});
