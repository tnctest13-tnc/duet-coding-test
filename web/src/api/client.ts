import type { Course, CourseInput, CoursePage, Role, RosterEntry, User } from './types';

export interface FieldError {
  path: string;
  message: string;
}

/** An error returned by the API, with the server's code and any field errors. */
export class ApiError extends Error {
  override name = 'ApiError';
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fieldErrors: FieldError[] = [],
  ) {
    super(message);
  }

  /** The first message for a given form field, if the server sent one. */
  fieldMessage(field: string): string | undefined {
    return this.fieldErrors.find((e) => e.path === field)?.message;
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server. Check your connection.');
  }

  if (response.status === 204) return undefined as T;

  const data: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    const error = (data as { error?: { code?: string; message?: string; details?: unknown } })
      ?.error;
    throw new ApiError(
      response.status,
      error?.code ?? 'UNKNOWN',
      error?.message ?? `Request failed (${response.status})`,
      Array.isArray(error?.details) ? (error.details as FieldError[]) : [],
    );
  }
  return data as T;
}

export const api = {
  me: () => request<{ user: User }>('GET', '/auth/me').then((r) => r.user),
  login: (email: string, password: string) =>
    request<{ user: User }>('POST', '/auth/login', { email, password }).then((r) => r.user),
  register: (input: { email: string; name: string; password: string; role: Role }) =>
    request<{ user: User }>('POST', '/auth/register', input).then((r) => r.user),
  logout: () => request<void>('POST', '/auth/logout'),

  listCourses: (params: { search?: string; page?: number; pageSize?: number } = {}) => {
    const query = new URLSearchParams();
    if (params.search) query.set('search', params.search);
    if (params.page) query.set('page', String(params.page));
    if (params.pageSize) query.set('pageSize', String(params.pageSize));
    const qs = query.toString();
    return request<CoursePage>('GET', `/courses${qs ? `?${qs}` : ''}`);
  },
  getCourse: (id: string) =>
    request<{ course: Course }>('GET', `/courses/${encodeURIComponent(id)}`).then((r) => r.course),
  createCourse: (input: CourseInput) =>
    request<{ course: Course }>('POST', '/courses', input).then((r) => r.course),
  updateCourse: (id: string, input: Partial<CourseInput>) =>
    request<{ course: Course }>('PATCH', `/courses/${encodeURIComponent(id)}`, input).then(
      (r) => r.course,
    ),
  deleteCourse: (id: string) => request<void>('DELETE', `/courses/${encodeURIComponent(id)}`),
  roster: (id: string) =>
    request<{ students: RosterEntry[] }>(
      'GET',
      `/courses/${encodeURIComponent(id)}/enrollments`,
    ).then((r) => r.students),
  enroll: (id: string) =>
    request<{ course: Course }>('POST', `/courses/${encodeURIComponent(id)}/enrollment`).then(
      (r) => r.course,
    ),
  unenroll: (id: string) =>
    request<void>('DELETE', `/courses/${encodeURIComponent(id)}/enrollment`),
  myTeaching: () => request<{ courses: Course[] }>('GET', '/me/courses').then((r) => r.courses),
  myEnrollments: () =>
    request<{ courses: Course[] }>('GET', '/me/enrollments').then((r) => r.courses),
};

export type Api = typeof api;
