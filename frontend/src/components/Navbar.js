import React, { useEffect, useId, useRef, useState } from 'react';
import axios from 'axios';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { apiUrl } from '../services/apiConfig';
import poseFitLogo from '../images/PoseFit Logo.png';
import './Navbar.css';

const navigationItems = [
  { label: 'Dashboard', path: '/dashboard' },
  { label: 'Exercises', path: '/exercises' },
  { label: 'Workout Plans', path: '/workout-plans' },
  { label: 'History', path: '/history' },
  { label: 'Progress', path: '/progress' },
];

function getStoredUser() {
  try {
    return JSON.parse(localStorage.getItem('user')) || {};
  } catch {
    return {};
  }
}

export default function Navbar({ activeItem, activeItemTo, onLogoutRequest, matchNestedRoutes = true }) {
  const navigate = useNavigate();
  const location = useLocation();
  const navigationId = useId();
  const accountId = useId();
  const navigationRef = useRef(null);
  const navigationButtonRef = useRef(null);
  const accountMenuRef = useRef(null);
  const accountButtonRef = useRef(null);
  const [openMenu, setOpenMenu] = useState(null);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [logoutError, setLogoutError] = useState('');
  const navigationOpen = openMenu === 'navigation';
  const accountMenuOpen = openMenu === 'account';

  const toggleMenu = (menu) => {
    setOpenMenu((open) => open === menu ? null : menu);
    setLogoutError('');
  };

  const handleNavigation = (event, path) => {
    // Keep modified clicks (new tab/window) and parent-page navigation intact.
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (location.pathname === path && !location.search && !location.hash) {
      event.preventDefault();
      if (navigationOpen && navigationRef.current?.contains(event.currentTarget)) navigationButtonRef.current?.focus();
      if (accountMenuOpen && accountMenuRef.current?.contains(event.currentTarget)) accountButtonRef.current?.focus();
    }
    setOpenMenu(null);
    setLogoutError('');
  };
  const user = getStoredUser();
  const displayName = user.first_name || user.username || 'User';
  const initials = `${user.first_name?.[0] || user.username?.[0] || 'U'}${user.last_name?.[0] || ''}`.toUpperCase();

  useEffect(() => {
    if (!openMenu) return undefined;

    const menu = openMenu === 'account' ? accountMenuRef.current : navigationRef.current;
    const button = openMenu === 'account' ? accountButtonRef.current : navigationButtonRef.current;
    const closeMenu = () => {
      setOpenMenu(null);
      setLogoutError('');
    };

    const closeWhenOutside = (event) => {
      if (!menu?.contains(event.target) && !button?.contains(event.target)) closeMenu();
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') {
        closeMenu();
        if (menu?.contains(document.activeElement) || button === document.activeElement) button?.focus();
      }
    };

    document.addEventListener('pointerdown', closeWhenOutside);
    document.addEventListener('focusin', closeWhenOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeWhenOutside);
      document.removeEventListener('focusin', closeWhenOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [openMenu]);

  const handleLogout = async () => {
    if (logoutLoading) return;
    setLogoutLoading(true);
    setLogoutError('');

    try {
      const csrfResponse = await axios.get(apiUrl('/api/users/csrf/'), {
        withCredentials: true,
        timeout: 10000,
      });
      const csrfToken = csrfResponse.data?.csrf_token;

      await axios.post(
        apiUrl('/api/users/logout/'),
        {},
        {
          withCredentials: true,
          headers: csrfToken ? { 'X-CSRFToken': csrfToken } : {},
          timeout: 10000,
        }
      );

      localStorage.removeItem('user');
      localStorage.removeItem('posefitSessionFeedbackById');
      sessionStorage.removeItem('posefit-csrf-token');
      sessionStorage.removeItem('posefitSquatWorkoutConfig');
      sessionStorage.removeItem('posefitLatestSessionResult');
      navigate('/login', { replace: true });
    } catch (error) {
      setLogoutError(error.response?.data?.error || 'Unable to log out. Please try again.');
      if (onLogoutRequest) setOpenMenu('account');
    } finally {
      setLogoutLoading(false);
    }
  };

  return (
    <header className="top-navbar">
      <div className="top-navbar__inner">
        <NavLink className="top-navbar__brand" to="/dashboard" onClick={(event) => handleNavigation(event, '/dashboard')} aria-label="PoseFit dashboard">
          <img className="top-navbar__brand-logo" src={poseFitLogo} alt="" aria-hidden="true" />
          <span className="top-navbar__brand-copy">
            <span className="top-navbar__brand-name">
              POSE<span>FIT</span>
            </span>
            <span className="top-navbar__tagline">Train Smart. Move Better.</span>
          </span>
        </NavLink>

        <button
          className="top-navbar__nav-toggle"
          type="button"
          ref={navigationButtonRef}
          aria-expanded={navigationOpen}
          aria-controls={navigationId}
          onClick={() => toggleMenu('navigation')}
        >
          <i className="fa-solid fa-bars" aria-hidden="true" />
          Menu
        </button>

        <nav
          id={navigationId}
          ref={navigationRef}
          className={`top-navbar__links${navigationOpen ? ' top-navbar__links--open' : ''}`}
          aria-label="Primary navigation"
        >
          {navigationItems.map((item) => activeItemTo && activeItem === item.label ? (
            <Link
              key={item.label}
              to={activeItemTo}
              aria-current="location"
              className="top-navbar__link top-navbar__link--active"
              onClick={(event) => handleNavigation(event, item.path)}
            >
              {item.label}
            </Link>
          ) : (
            <NavLink
              key={item.label}
              to={item.path}
              end={!matchNestedRoutes || Boolean(activeItemTo)}
              onClick={(event) => handleNavigation(event, item.path)}
              className={({ isActive }) => `top-navbar__link${isActive || activeItem === item.label ? ' top-navbar__link--active' : ''}`}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="top-navbar__actions">
          <div className="top-navbar__account-menu" ref={accountMenuRef}>
            <button
              className="top-navbar__account"
              type="button"
              ref={accountButtonRef}
              aria-label={`Account menu for ${displayName}`}
              aria-controls={accountId}
              aria-expanded={accountMenuOpen}
              onClick={() => toggleMenu('account')}
            >
              <span className="top-navbar__avatar" aria-hidden="true">{initials}</span>
              <span className="top-navbar__user-name">{displayName}</span>
              <i className={`fa-solid fa-chevron-down top-navbar__chevron${accountMenuOpen ? ' top-navbar__chevron--open' : ''}`} aria-hidden="true" />
            </button>

            <div className="top-navbar__dropdown" id={accountId} hidden={!accountMenuOpen}>
              <NavLink
                className="top-navbar__menu-item"
                to="/user"
                onClick={(event) => handleNavigation(event, '/user')}
              >
                <i className="fa-regular fa-user" aria-hidden="true" />
                <span>User</span>
              </NavLink>
              <button
                className="top-navbar__logout"
                type="button"
                disabled={logoutLoading}
                onClick={() => onLogoutRequest ? onLogoutRequest(handleLogout) : handleLogout()}
              >
                <i className="fa-solid fa-arrow-right-from-bracket" aria-hidden="true" />
                <span>{logoutLoading ? 'Logging out...' : 'Log out'}</span>
              </button>
              {logoutError && <p className="top-navbar__logout-error" role="alert">{logoutError}</p>}
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
