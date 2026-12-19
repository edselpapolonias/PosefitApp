import React from 'react';
import { Link } from 'react-router-dom';
import Navbar from '../components/Navbar';
import './NotFoundPage.css';

export default function NotFoundPage() {
  const signedIn = Boolean(localStorage.getItem('user'));

  return (
    <div className="not-found-page">
      {signedIn && <Navbar matchNestedRoutes={false} />}
      <main className="not-found-page__main" aria-labelledby="not-found-title">
        <h1 id="not-found-title">Page not found</h1>
        <p>Check the address for a typo. The page may have moved.</p>
        <Link to={signedIn ? '/dashboard' : '/login'} replace>
          {signedIn ? 'Back to Dashboard' : 'Go to login'}
        </Link>
      </main>
    </div>
  );
}
