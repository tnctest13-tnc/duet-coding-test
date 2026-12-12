import { NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthContext';

export function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  async function onLogout() {
    await logout(() => void navigate('/'));
  }

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="site-header">
        <nav className="nav container" aria-label="Main">
          <NavLink to="/" className="brand" end>
            Duet LMS
          </NavLink>
          <ul className="nav-links">
            <li>
              <NavLink to="/" end>
                Catalog
              </NavLink>
            </li>
            {user?.role === 'student' && (
              <li>
                <NavLink to="/my-courses">My courses</NavLink>
              </li>
            )}
            {user?.role === 'instructor' && (
              <li>
                <NavLink to="/teaching">Teaching</NavLink>
              </li>
            )}
          </ul>
          <div className="nav-account">
            {user ? (
              <>
                <span className="muted nav-user" data-testid="current-user">
                  {user.name} <span className="badge">{user.role}</span>
                </span>
                <button type="button" className="btn btn-ghost" onClick={() => void onLogout()}>
                  Sign out
                </button>
              </>
            ) : user === null ? (
              <>
                <NavLink to="/login" className="btn btn-ghost">
                  Sign in
                </NavLink>
                <NavLink to="/register" className="btn btn-primary">
                  Create account
                </NavLink>
              </>
            ) : null}
          </div>
        </nav>
      </header>
      <main id="main" className="container">
        <Outlet />
      </main>
    </>
  );
}
