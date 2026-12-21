import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import Navbar from './Navbar';

let mockLocation;
const mockNavigation = jest.fn();
jest.mock('react-router-dom', () => ({
  useLocation: () => mockLocation,
  useNavigate: () => mockNavigation,
  Link: ({ to, onClick, children, ...props }) => <a {...props} href={to}
    onClick={(event) => { onClick?.(event); if (!event.defaultPrevented) mockNavigation(to); event.preventDefault(); }}>{children}</a>,
  NavLink: ({ to, end, onClick, className, children, ...props }) => <a {...props} href={to}
    className={typeof className === 'function' ? className({ isActive: mockLocation.pathname === to || (!end && mockLocation.pathname.startsWith(`${to}/`)) }) : className}
    onClick={(event) => { onClick?.(event); if (!event.defaultPrevented) mockNavigation(to); event.preventDefault(); }}>{children}</a>,
}), { virtual: true });
beforeEach(() => { mockLocation = { pathname: '/dashboard', search: '', hash: '' }; mockNavigation.mockClear(); });

test('repeated current-page clicks do not navigate and close the account menu', () => {
  render(<Navbar activeItem="Dashboard" />);
  fireEvent.click(screen.getByRole('button', { name: /Account menu/ }));
  for (let i = 0; i < 10; i += 1) fireEvent.click(screen.getByRole('link', { name: 'Dashboard' }));
  expect(mockNavigation).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: /Account menu/ })).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(screen.getByRole('link', { name: 'Exercises' }));
  expect(mockNavigation).toHaveBeenCalledWith('/exercises');
});

test('renders working destinations including Progress', () => {
  render(<Navbar activeItem="Dashboard" />);

  const brandLink = screen.getByRole('link', { name: 'PoseFit dashboard' });
  expect(brandLink).toHaveAttribute('href', '/dashboard');
  expect(brandLink.querySelector('img')).toHaveAttribute('src', 'posefit-horizontal.svg');
  expect(screen.queryByRole('button', { name: 'Notifications' })).not.toBeInTheDocument();
  const primaryNavigation = screen.getByRole('navigation', { name: 'Primary navigation' });
  const links = within(primaryNavigation).getAllByRole('link');

  expect(links.map((link) => link.textContent)).toEqual([
    'Dashboard',
    'Exercises',
    'Workout Plans',
    'History',
    'Progress',
  ]);
  links.forEach((link) => {
    expect(link).not.toHaveAttribute('aria-disabled', 'true');
  });
});

test('keeps the originating Progress section current on a saved History summary', () => {
  mockLocation = { pathname: '/history/session/squat-1', search: '', hash: '' };
  render(<Navbar activeItem="Progress" activeItemTo="/progress?range=7d" />);

  const nav = screen.getByRole('navigation', { name: 'Primary navigation' });
  const progress = within(nav).getByRole('link', { name: 'Progress' });
  expect(progress).toHaveAttribute('aria-current', 'location');
  expect(progress).toHaveAttribute('href', '/progress?range=7d');
  expect(within(nav).getByRole('link', { name: 'History' })).not.toHaveClass('top-navbar__link--active');
});

test('exposes the selected Exercises section on the standalone session summary', () => {
  mockLocation.pathname = '/session-summary';
  render(<Navbar activeItem="Exercises" />);

  const current = within(screen.getByRole('navigation', { name: 'Primary navigation' }))
    .getByRole('link', { current: 'location' });
  expect(current).toHaveTextContent('Exercises');
  expect(current).toHaveClass('top-navbar__link--active');
});

test('opens the User profile from the existing account dropdown', () => {
  render(<Navbar activeItem="Dashboard" />);

  fireEvent.click(screen.getByRole('button', { name: /Account menu/ }));
  fireEvent.click(screen.getByRole('link', { name: 'User' }));

  expect(mockNavigation).toHaveBeenCalledWith('/user');
  expect(screen.queryByRole('link', { name: 'User' })).not.toBeInTheDocument();
});

test('Escape closes a disclosure and returns focus to its button', () => {
  render(<Navbar activeItem="Dashboard" />);

  const account = screen.getByRole('button', { name: /Account menu/ });
  fireEvent.click(account);
  const userLink = screen.getByRole('link', { name: 'User' });
  userLink.focus();
  fireEvent.keyDown(userLink, { key: 'Escape' });
  expect(account).toHaveFocus();
  expect(account).toHaveAttribute('aria-expanded', 'false');

  const menu = screen.getByRole('button', { name: 'Menu' });
  fireEvent.click(menu);
  const progress = screen.getByRole('link', { name: 'Progress' });
  progress.focus();
  fireEvent.keyDown(progress, { key: 'Escape' });
  expect(menu).toHaveFocus();
  expect(menu).toHaveAttribute('aria-expanded', 'false');
});

test('parent navigation and modified clicks still work', () => {
  mockLocation.pathname = '/workout-plans/beginner-full-body';
  render(<Navbar activeItem="Workout Plans" />);
  fireEvent.click(screen.getByRole('link', { name: 'Workout Plans' }));
  expect(mockNavigation).toHaveBeenCalledWith('/workout-plans');
  mockLocation.pathname = '/dashboard';
  fireEvent.click(screen.getByRole('link', { name: 'Dashboard' }), { ctrlKey: true });
  expect(mockNavigation).toHaveBeenCalledWith('/dashboard');
});
