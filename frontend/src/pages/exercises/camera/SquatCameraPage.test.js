import React from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import SquatCameraPage from './SquatCameraPage';
import { readLatestSessionResult } from '../../../services/summaryService';

let mockResults;
const mockNavigate = jest.fn();

jest.mock('react-router-dom', () => ({
  useBlocker: () => ({ state: 'unblocked' }),
  useLocation: () => ({ state: { workoutConfig: { sets: 1, reps: 2, rest: 30 } } }),
  useNavigate: () => mockNavigate,
  useSearchParams: () => [new URLSearchParams()],
}), { virtual: true });
jest.mock('@mediapipe/camera_utils', () => ({
  Camera: function () {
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
jest.mock('../../../components/ExerciseReadinessCheck', () => ({
  __esModule: true,
  default: ({ onReady }) => <button type="button" onClick={onReady}>Start Session</button>,
}));
jest.mock('../../../utils/speechFeedback', () => ({ speak: jest.fn() }));

function pose(spacing, leftAngle, rightAngle) {
  const landmarks = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }));
  [[23, 25, 27, 0.3, leftAngle], [24, 26, 28, 0.3 + spacing, rightAngle]].forEach(([hip, knee, ankle, x, angle]) => {
    const radians = angle * Math.PI / 180;
    landmarks[hip] = { x, y: 0.32, visibility: 0.9 };
    landmarks[knee] = { x, y: 0.5, visibility: 0.9 };
    landmarks[ankle] = { x: x + 0.18 * Math.sin(radians), y: 0.5 - 0.18 * Math.cos(radians), visibility: 0.9 };
  });
  return landmarks;
}

let now;
function frame(spacing, leftAngle, rightAngle, milliseconds = 150) {
  now += milliseconds;
  act(() => mockResults({ image: { width: 640, height: 480 }, poseLandmarks: pose(spacing, leftAngle, rightAngle) }));
}

beforeEach(() => {
  now = 0;
  jest.useFakeTimers();
  jest.spyOn(performance, 'now').mockImplementation(() => now);
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    clearRect: jest.fn(), drawImage: jest.fn(), beginPath: jest.fn(),
    arc: jest.fn(), fill: jest.fn(), stroke: jest.fn(), fillText: jest.fn(),
  });
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { cancel: jest.fn() } });
  sessionStorage.clear();
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
  delete window.speechSynthesis;
});

test.each([
  ['overlapping', 0.01],
  ['distinct', 0.22],
])('keeps counting without reporting uneven leg movement with %s legs', async (_view, spacing) => {
  render(<SquatCameraPage />);
  fireEvent.click(screen.getByRole('button', { name: 'Start Session' }));
  const end = await screen.findByRole('button', { name: 'End and review results' });

  frame(spacing, 170, 170);
  frame(spacing, 95, 111);

  const feedback = within(screen.getByRole('region', { name: 'Live feedback' }));
  expect(feedback.queryByText('Leg symmetry unavailable')).not.toBeInTheDocument();
  expect(feedback.queryByText(/right leg is lagging/)).not.toBeInTheDocument();
  expect(screen.getByText('95°')).toBeVisible();
  expect(screen.getByText('111°')).toBeVisible();

  frame(spacing, 89, 96);
  for (let sample = 0; sample < 3; sample += 1) frame(spacing, 89, 96, 350);
  frame(spacing, 170, 170);
  fireEvent.click(end);

  const result = readLatestSessionResult();
  expect(result).toMatchObject({ correctReps: 1, incorrectReps: 0 });
  expect(result.formIssues.some(({ issueId }) => issueId === 'squat:uneven-legs')).toBe(false);
});

test('keeps the original bottom hold rule when knee angles differ', async () => {
  render(<SquatCameraPage />);
  fireEvent.click(screen.getByRole('button', { name: 'Start Session' }));
  const end = await screen.findByRole('button', { name: 'End and review results' });

  frame(0.01, 170, 170);
  frame(0.01, 84, 97);
  for (let sample = 0; sample < 3; sample += 1) frame(0.01, 84, 97, 350);
  frame(0.01, 170, 170);
  fireEvent.click(end);

  const result = readLatestSessionResult();
  expect(result).toMatchObject({ correctReps: 0, incorrectReps: 1 });
  expect(result.formIssues.some(({ issueId }) => issueId === 'squat:uneven-legs')).toBe(false);
});
