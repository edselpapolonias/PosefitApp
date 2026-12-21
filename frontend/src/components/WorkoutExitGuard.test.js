import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { useBlocker } from 'react-router-dom';
import WorkoutExitGuard from './WorkoutExitGuard';

jest.mock('react-router-dom', () => ({ useBlocker: jest.fn() }), { virtual: true });

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});

test('protects recorded progress on navigation and allows saving a result', () => {
  let hasProgress = false;
  useBlocker.mockReturnValue({ state: 'unblocked' });
  render(<WorkoutExitGuard hasProgress={() => hasProgress} onSave={jest.fn()} />);

  const shouldBlock = useBlocker.mock.calls.at(-1)[0];
  const previousPage = { historyAction: 'POP', nextLocation: { pathname: '/exercises' } };
  const savedResult = { historyAction: 'REPLACE', nextLocation: { pathname: '/session-summary', state: { sessionResult: {} } } };
  expect(shouldBlock(previousPage)).toBe(false);
  expect(fireEvent(window, new Event('beforeunload', { cancelable: true }))).toBe(true);

  hasProgress = true;
  expect(shouldBlock(previousPage)).toBe(true);
  expect(shouldBlock({ ...savedResult, historyAction: 'POP' })).toBe(true);
  expect(shouldBlock(savedResult)).toBe(false);
  expect(fireEvent(window, new Event('beforeunload', { cancelable: true }))).toBe(false);
});

test('keeps the session, saves through the existing action, or proceeds with discarding', () => {
  const reset = jest.fn();
  const proceed = jest.fn();
  const onSave = jest.fn();
  useBlocker.mockReturnValue({ state: 'blocked', reset, proceed });
  render(<WorkoutExitGuard hasProgress={() => true} onSave={onSave} />);

  fireEvent.click(screen.getByRole('button', { name: 'Keep exercising' }));
  expect(reset).toHaveBeenCalledTimes(1);
  expect(onSave).not.toHaveBeenCalled();
  expect(proceed).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole('button', { name: 'End and review results' }));
  expect(reset).toHaveBeenCalledTimes(2);
  expect(onSave).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole('button', { name: 'Discard session' }));
  expect(proceed).toHaveBeenCalledTimes(1);
  expect(onSave).toHaveBeenCalledTimes(1);
});
