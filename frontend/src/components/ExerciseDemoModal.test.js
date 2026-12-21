import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import SquatPage from '../pages/exercises/configuration/SquatPage';
import PushUpPage from '../pages/exercises/configuration/PushUpPage';
import PlankPage from '../pages/exercises/configuration/PlankPage';
import LungePage from '../pages/exercises/configuration/LungePage';
import LegRaisePage from '../pages/exercises/configuration/LegRaisePage';
import SessionCoaching from './SessionCoaching';

const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
  useLocation: () => ({ search: '' }),
  useNavigate: () => mockNavigate,
}), { virtual: true });
jest.mock('./Navbar', () => () => <nav>Exercises</nav>);

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  jest.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
  jest.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  jest.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
});
beforeEach(() => { jest.clearAllMocks(); sessionStorage.clear(); document.body.style.overflow = ''; });
afterAll(() => jest.restoreAllMocks());

test.each([
  ['Squat', SquatPage, 'Squat.mp4'],
  ['Push-up', PushUpPage, 'Pushup.mp4'],
  ['Plank', PlankPage, 'Plank.mp4'],
  ['Lunge', LungePage, 'Lunge.mp4'],
  ['Leg Raise', LegRaisePage, 'Leg%20Raise.mp4'],
])('%s opens the correct silent video and preserves workout configuration', (name, Page, filename) => {
  render(<Page />);
  expect(document.querySelector('video')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Custom/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Increase Sets' }));
  fireEvent.click(screen.getByRole('button', { name: `Increase ${name === 'Plank' ? 'Hold Time' : 'Reps per Set'}` }));
  const before = [...document.querySelectorAll('output')].map((output) => output.textContent);
  const trigger = screen.getByRole('button', { name: 'Watch Demonstration' });
  trigger.focus();
  fireEvent.click(trigger);
  expect(screen.getByRole('dialog', { name: `${name} demonstration` })).toBeInTheDocument();
  const video = screen.getByLabelText(`${name} demonstration video`);
  expect(video).toHaveAttribute('src', `/videos/how-to-perform/${filename}`);
  expect(video.muted).toBe(true);
  expect(video.volume).toBe(0);
  expect(video).toHaveAttribute('loop');
  expect(video).toHaveAttribute('autoplay');
  expect(video).toHaveAttribute('playsinline');
  expect(video).not.toHaveAttribute('controls');
  expect(document.body.style.overflow).toBe('hidden');
  video.currentTime = 5;
  fireEvent.click(screen.getByRole('button', { name: 'Close demonstration video' }));
  expect(video.pause).toHaveBeenCalled();
  expect(video.currentTime).toBe(0);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(document.body.style.overflow).toBe('');
  expect(document.activeElement).toBe(trigger);
  expect([...document.querySelectorAll('output')].map((output) => output.textContent)).toEqual(before);
  expect(mockNavigate).not.toHaveBeenCalled();
});

test('backdrop and Escape close; content clicks do not; original scroll style is restored', () => {
  document.body.style.overflow = 'auto';
  render(<SquatPage />);
  const open = () => fireEvent.click(screen.getByRole('button', { name: 'Watch Demonstration' }));
  open();
  fireEvent.click(screen.getByRole('heading', { name: 'Squat demonstration' }));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('dialog'));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(document.body.style.overflow).toBe('auto');
  open();
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test.each([
  ['fresh', { exercise: { id: 'squat', name: 'Squat' } }, 'Squat', 'Squat.mp4'],
  ['saved', { exercise: 'leg-raise', exerciseName: 'Leg Raise' }, 'Leg Raise', 'Leg%20Raise.mp4'],
])('opens the %s summary demonstration in place and returns focus to the cue action', (_source, exercise, name, filename) => {
  render(<SessionCoaching className="summary-feedback" session={{ ...exercise, formIssues: [{ label: 'Recorded issue', count: 2 }] }} />);

  const trigger = screen.getByRole('button', { name: `Watch ${name} demonstration` });
  trigger.focus();
  fireEvent.click(trigger);
  const dialog = screen.getByRole('dialog', { name: `${name} demonstration` });
  expect(dialog).toHaveAccessibleDescription(expect.stringContaining('Recorded issue Review the exercise instructions before your next session. Movement in words'));
  const video = screen.getByLabelText(`${name} demonstration video`);
  expect(video).toHaveAttribute('src', `/videos/how-to-perform/${filename}`);
  expect(screen.getByRole('button', { name: 'Close demonstration video' })).toHaveFocus();
  fireEvent(dialog, new Event('cancel', { cancelable: true }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(trigger).toHaveFocus();
  expect(screen.getByText('Recorded issue')).toBeVisible();
});

test('opens the exercise guide when a session ended before it could produce a cue', () => {
  render(<SessionCoaching session={{ exercise: { id: 'squat', name: 'Squat' }, status: 'ended', formIssues: [] }} />);
  const trigger = screen.getByRole('button', { name: 'Watch Squat demonstration' });
  trigger.focus();
  fireEvent.click(trigger);

  const dialog = screen.getByRole('dialog', { name: 'Squat demonstration' });
  expect(dialog).toHaveAccessibleDescription(expect.stringContaining('Movement in words'));
  expect(dialog).not.toHaveAccessibleDescription(expect.stringContaining('Review the exercise instructions before your next session'));
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }));
  expect(trigger).toHaveFocus();
});

test('pauses, seeks, and replays the muted demonstration', () => {
  render(<SquatPage />);
  fireEvent.click(screen.getByRole('button', { name: 'Watch Demonstration' }));
  const video = screen.getByLabelText('Squat demonstration video');
  Object.defineProperty(video, 'duration', { value: 10 });
  Object.defineProperty(video, 'paused', { configurable: true, value: false });
  fireEvent.durationChange(video);
  fireEvent.playing(video);

  fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
  expect(video.pause).toHaveBeenCalledTimes(1);
  Object.defineProperty(video, 'paused', { value: true });
  fireEvent.pause(video);
  expect(screen.getByRole('button', { name: 'Play' })).toBeEnabled();

  const position = screen.getByRole('slider', { name: 'Video position' });
  fireEvent.change(position, { target: { value: '4.5' } });
  expect(video.currentTime).toBe(4.5);
  expect(position).toHaveAttribute('aria-valuetext', '4.5 of 10.0 seconds');
  fireEvent.click(screen.getByRole('button', { name: 'Replay' }));
  expect(video.currentTime).toBe(0);
  expect(video.play).toHaveBeenCalledTimes(2);
  expect(video.muted).toBe(true);
});

test('allows an in-place video retry and stops playback on unmount', () => {
  const { unmount } = render(<PlankPage />);
  fireEvent.click(screen.getByRole('button', { name: 'Watch Demonstration' }));
  const video = screen.getByLabelText('Plank demonstration video');
  fireEvent.error(video);
  expect(screen.getByRole('alert')).toHaveTextContent('Unable to load the demonstration video.');
  expect(screen.getByText('Movement in words')).toBeVisible();
  expect(screen.getByText(/Keep shoulders, hips, and ankles aligned as you hold/)).toBeVisible();
  const close = screen.getByRole('button', { name: 'Close demonstration video' });
  const retry = screen.getByRole('button', { name: 'Retry video' });
  retry.focus();
  fireEvent.click(retry);
  expect(close).toHaveFocus();
  expect(video.load).toHaveBeenCalledTimes(1);
  expect(within(screen.getByRole('dialog')).getByRole('status')).toHaveTextContent('Loading demonstration');
  fireEvent.loadedData(video);
  expect(screen.getByRole('button', { name: 'Replay' })).toBeEnabled();
  expect(screen.queryByRole('button', { name: 'Retry video' })).not.toBeInTheDocument();
  unmount();
  expect(video.pause).toHaveBeenCalled();
  expect(document.body.style.overflow).toBe('');
});
