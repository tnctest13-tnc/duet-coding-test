import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import type { Role } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { Loading } from './ErrorMessage';

/**
 * Client-side route guard for a better experience only. The API enforces
 * every permission itself; this just avoids showing pages that would 403.
 */
export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { user } = useAuth();
  const location = useLocation();
  if (user === undefined) return <Loading />;
  if (user === null) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  if (user.role !== role) {
    return (
      <section>
        <h1>Not available</h1>
        <p>This page is only for {role}s.</p>
      </section>
    );
  }
  return children;
}
