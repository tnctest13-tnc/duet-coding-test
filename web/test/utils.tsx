import { render } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';
import { AppRoutes } from '../src/App';
import type { Course, User } from '../src/api/types';
import { AuthProvider } from '../src/auth/AuthContext';

type Handler = (body: unknown, url: URL) => { status: number; body?: unknown };

/**
 * Stubs global fetch with a tiny router keyed by "METHOD /api/path".
 * Unmatched requests fail the test loudly.
 */
export function mockApi(routes: Record<string, Handler | { status: number; body?: unknown }>) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost');
    const method = init?.method ?? 'GET';
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    calls.push({ method, path: url.pathname + url.search, body });
    const route = routes[`${method} ${url.pathname}`];
    if (!route) throw new Error(`Unexpected request: ${method} ${url.pathname}`);
    const result = typeof route === 'function' ? route(body, url) : route;
    return new Response(result.body === undefined ? null : JSON.stringify(result.body), {
      status: result.status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return { calls, fetchMock };
}

export const signedOut = { status: 401, body: { error: { code: 'UNAUTHENTICATED', message: 'x' } } };

export function makeUser(role: User['role'], overrides: Partial<User> = {}): User {
  return {
    id: role === 'student' ? 'u-student' : 'u-instructor',
    email: `${role}@example.test`,
    name: role === 'student' ? 'Sam Student' : 'Ivy Instructor',
    role,
    createdAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

export function makeCourse(overrides: Partial<Course> = {}): Course {
  return {
    id: 'c1',
    title: 'Intro to Testing',
    description: 'Learn to write tests',
    capacity: 10,
    status: 'published',
    instructor: { id: 'u-instructor', name: 'Ivy Instructor' },
    enrolledCount: 3,
    isEnrolled: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

export function renderApp(path = '/') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  );
}

export function withRouter(ui: ReactNode, path = '/') {
  return render(<MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>);
}
