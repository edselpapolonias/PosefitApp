import React, { useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import axios from 'axios';
import { apiUrl } from '../services/apiConfig';
import './SessionRecovery.css';

const publicRequests = new Set(['csrf/', 'login/', 'logout/', 'register/']);

export function isExpiredSession(error) {
  const { status, data } = error?.response || {};
  return status === 401 || (status === 403 && (
    data?.code === 'not_authenticated' || data?.detail === 'Authentication credentials were not provided.'
  ));
}

function isProtectedRead(config) {
  if (config?.method !== 'get' || !config.withCredentials || !config.url) return false;
  const api = new URL(apiUrl('/api/users/'), window.location.origin);
  const request = new URL(config.url, window.location.origin);
  return request.origin === api.origin
    && request.pathname.startsWith(api.pathname)
    && !publicRequests.has(request.pathname.slice(api.pathname.length));
}

function SessionExpired({ location }) {
  const title = useRef(null);
  const { pathname, search, hash, state } = location;
  let username;
  try {
    username = JSON.parse(localStorage.getItem('user'))?.username;
  } catch {
    // Login can still proceed if the cached account is unreadable.
  }

  useLayoutEffect(() => {
    title.current.focus();
  }, []);

  return (
    <main className="session-expired" aria-labelledby="session-expired-title">
      <h1 id="session-expired-title" ref={title} tabIndex={-1}>Your session has expired</h1>
      <p>Log in again to return to the page you were viewing.</p>
      <Link to="/login" replace state={{ reauth: { username, to: { pathname, search, hash }, state } }}>
        Log in
      </Link>
    </main>
  );
}

export default function SessionRecovery({ children }) {
  const location = useLocation();
  const [expired, setExpired] = useState(false);
  const isAuthPage = location.pathname === '/login' || location.pathname === '/register';

  useLayoutEffect(() => {
    if (isAuthPage) {
      setExpired(false);
      return undefined;
    }
    if (!localStorage.getItem('user')) return undefined;
    let active = true;
    const interceptor = axios.interceptors.response.use(undefined, (error) => {
      if (active && isExpiredSession(error) && isProtectedRead(error.config)) {
        setExpired(true);
      }
      return Promise.reject(error);
    });
    return () => {
      active = false;
      axios.interceptors.response.eject(interceptor);
    };
  }, [isAuthPage]);

  const recovery = expired && !isAuthPage ? <SessionExpired location={location} /> : null;
  return children(recovery);
}
