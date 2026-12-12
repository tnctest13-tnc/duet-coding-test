import { describe, expect, it, vi } from 'vitest';
import { ApiError, api } from '../src/api/client';
import { seatsLabel } from '../src/components/CourseCard';
import { validateCourse } from '../src/components/CourseForm';
import { errorText } from '../src/components/ErrorMessage';
import { mockApi } from './utils';

describe('validateCourse', () => {
  it('accepts a valid course with blank capacity', () => {
    expect(validateCourse({ title: 'Algebra', capacity: '' })).toEqual({});
  });

  it.each([
    ['ab', '', 'title'],
    ['x'.repeat(201), '', 'title'],
    ['Algebra', '0', 'capacity'],
    ['Algebra', '1.5', 'capacity'],
    ['Algebra', 'ten', 'capacity'],
    ['Algebra', '10001', 'capacity'],
  ])('flags title=%j capacity=%j', (title, capacity, field) => {
    expect(validateCourse({ title, capacity })).toHaveProperty(field);
  });
});

describe('seatsLabel', () => {
  it('describes unlimited, open and full courses', () => {
    expect(seatsLabel({ capacity: null, enrolledCount: 4 })).toBe('4 enrolled');
    expect(seatsLabel({ capacity: 10, enrolledCount: 4 })).toBe('6 of 10 seats left');
    expect(seatsLabel({ capacity: 2, enrolledCount: 2 })).toBe('Full');
  });
});

describe('api client', () => {
  it('sends JSON and returns the payload', async () => {
    const { calls } = mockApi({
      'POST /api/auth/login': { status: 200, body: { user: { id: '1', name: 'A' } } },
    });
    const user = await api.login('a@example.test', 'pw');
    expect(user).toEqual({ id: '1', name: 'A' });
    expect(calls[0]).toMatchObject({ method: 'POST', body: { email: 'a@example.test', password: 'pw' } });
  });

  it('turns error bodies into ApiError with field messages', async () => {
    mockApi({
      'POST /api/courses': {
        status: 400,
        body: {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'The request is invalid',
            details: [{ path: 'title', message: 'Too short' }],
          },
        },
      },
    });
    const error = await api
      .createCourse({ title: 'x', description: '', capacity: null, status: 'draft' })
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(400);
    expect((error as ApiError).fieldMessage('title')).toBe('Too short');
  });

  it('reports network failures in plain language', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const error = await api.me().catch((e: unknown) => e);
    expect((error as ApiError).code).toBe('NETWORK_ERROR');
    expect(errorText(error)).toMatch(/could not reach the server/i);
  });

  it('encodes ids and search terms', async () => {
    const { calls } = mockApi({
      'GET /api/courses': { status: 200, body: { courses: [], page: 1, pageSize: 12, total: 0 } },
      'GET /api/courses/a%2Fb': { status: 404, body: { error: { code: 'NOT_FOUND', message: 'x' } } },
    });
    await api.listCourses({ search: 'a&b=c' });
    await api.getCourse('a/b').catch(() => undefined);
    expect(calls[0]?.path).toBe('/api/courses?search=a%26b%3Dc');
    expect(calls[1]?.path).toBe('/api/courses/a%2Fb');
  });

  it('hides unknown errors behind a generic message', () => {
    expect(errorText(new Error('internal detail'))).toBe('Something went wrong. Please try again.');
  });
});
