import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { ApiError } from '../api/client';
import type { Role } from '../api/types';
import { homeFor, useAuth } from '../auth/AuthContext';
import { ErrorMessage } from '../components/ErrorMessage';

/** Only follow same-app paths after sign-in, never an absolute URL (open redirect). */
function safeRedirect(from: unknown): string | undefined {
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//')
    ? from
    : undefined;
}

export function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={homeFor(user.role)} replace />;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const u = await login(email, password);
      const from = safeRedirect((location.state as { from?: unknown } | null)?.from);
      void navigate(from ?? homeFor(u.role), { replace: true });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-card card">
      <h1>Sign in</h1>
      <form className="form" onSubmit={(e) => void handleSubmit(e)}>
        <ErrorMessage error={error} />
        <div className="field">
          <label htmlFor="login-email">Email</label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>
        <div className="field">
          <label htmlFor="login-password">Password</label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className="muted">
        New here? <Link to="/register">Create an account</Link>
      </p>
    </section>
  );
}

export function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('student');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={homeFor(user.role)} replace />;

  const fieldError = (field: string) =>
    error instanceof ApiError ? error.fieldMessage(field) : undefined;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (password.length < 10) {
      setError(
        new ApiError(400, 'VALIDATION_ERROR', 'Please fix the highlighted fields', [
          { path: 'password', message: 'Password must be at least 10 characters' },
        ]),
      );
      return;
    }
    setBusy(true);
    try {
      const u = await register({ name, email, password, role });
      void navigate(homeFor(u.role), { replace: true });
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="auth-card card">
      <h1>Create your account</h1>
      <form className="form" onSubmit={(e) => void handleSubmit(e)} noValidate>
        <ErrorMessage error={error} />
        <div className="field">
          <label htmlFor="reg-name">Full name</label>
          <input
            id="reg-name"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={100}
            required
          />
          {fieldError('name') && <p className="field-error">{fieldError('name')}</p>}
        </div>
        <div className="field">
          <label htmlFor="reg-email">Email</label>
          <input
            id="reg-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          {fieldError('email') && <p className="field-error">{fieldError('email')}</p>}
        </div>
        <div className="field">
          <label htmlFor="reg-password">Password</label>
          <input
            id="reg-password"
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-describedby="reg-password-hint"
            minLength={10}
            maxLength={128}
            required
          />
          <p id="reg-password-hint" className="hint">
            At least 10 characters. A short phrase is easy to remember and hard to guess.
          </p>
          {fieldError('password') && <p className="field-error">{fieldError('password')}</p>}
        </div>
        <fieldset className="field">
          <legend>I want to</legend>
          <label className="radio">
            <input
              type="radio"
              name="role"
              value="student"
              checked={role === 'student'}
              onChange={() => setRole('student')}
            />
            Learn (student)
          </label>
          <label className="radio">
            <input
              type="radio"
              name="role"
              value="instructor"
              checked={role === 'instructor'}
              onChange={() => setRole('instructor')}
            />
            Teach (instructor)
          </label>
        </fieldset>
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'}
        </button>
      </form>
      <p className="muted">
        Already have an account? <Link to="/login">Sign in</Link>
      </p>
    </section>
  );
}
