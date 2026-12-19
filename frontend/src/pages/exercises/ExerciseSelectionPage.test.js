import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import ExerciseSelectionPage from './ExerciseSelectionPage';

jest.mock('../../components/Navbar', () => () => null);
jest.mock('react-router-dom', () => ({
  Link: ({ to, children, ...props }) => <a href={to.pathname} {...props}>{children}</a>,
  useSearchParams: () => jest.requireActual('react').useState(() => new URLSearchParams()),
}), { virtual: true });

test('matches exercise and muscle names and updates the same results status through filtering and clearing', () => {
  render(<ExerciseSelectionPage />);

  const search = screen.getByRole('searchbox', { name: /Search exercises/ });
  const status = screen.getByRole('status');
  expect(status).toHaveTextContent('5 exercises found.');

  fireEvent.change(search, { target: { value: 'plank' } });
  expect(screen.getByRole('heading', { name: 'Plank' })).toBeInTheDocument();
  expect(status).toHaveTextContent('1 exercise found for “plank”.');

  fireEvent.change(search, { target: { value: '  ABS  ' } });
  expect(screen.getByRole('heading', { name: 'Leg Raise' })).toBeInTheDocument();
  expect(screen.queryByRole('heading', { name: 'Plank' })).not.toBeInTheDocument();
  expect(status).toHaveTextContent('1 exercise found for “ABS”.');

  fireEvent.click(screen.getByRole('button', { name: 'Upper Body' }));
  expect(screen.getByRole('status')).toBe(status);
  expect(status).toHaveTextContent('No exercises match these filters.');

  fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
  expect(search).toHaveFocus();
  expect(status).toHaveTextContent('5 exercises found.');

  fireEvent.click(screen.getByRole('button', { name: 'Core' }));
  expect(status).toHaveTextContent('2 exercises found in Core.');
  fireEvent.click(screen.getByRole('button', { name: 'Lower Body' }));
  expect(status).toHaveTextContent('2 exercises found in Lower Body.');
});
