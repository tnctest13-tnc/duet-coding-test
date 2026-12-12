import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { makeCourse, makeUser, mockApi, renderApp, signedOut } from './utils';

const emptyPage = { status: 200, body: { courses: [], page: 1, pageSize: 12, total: 0 } };

describe('authentication pages', () => {
  it('signs a student in and lands on My courses', async () => {
    const student = makeUser('student');
    const { calls } = mockApi({
      'GET /api/auth/me': signedOut,
      'POST /api/auth/login': { status: 200, body: { user: student } },
      'GET /api/me/enrollments': { status: 200, body: { courses: [] } },
    });
    renderApp('/login');

    await userEvent.type(await screen.findByLabelText('Email'), 'student@example.test');
    await userEvent.type(screen.getByLabelText('Password'), 'correct-horse-battery');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'My courses' })).toBeInTheDocument();
    expect(screen.getByTestId('current-user')).toHaveTextContent('Sam Student');
    expect(calls.find((c) => c.path === '/api/auth/login')?.body).toEqual({
      email: 'student@example.test',
      password: 'correct-horse-battery',
    });
  });

  it('shows the server message when sign-in fails', async () => {
    mockApi({
      'GET /api/auth/me': signedOut,
      'POST /api/auth/login': {
        status: 401,
        body: { error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' } },
      },
    });
    renderApp('/login');
    await userEvent.type(await screen.findByLabelText('Email'), 'x@example.test');
    await userEvent.type(screen.getByLabelText('Password'), 'nope');
    await userEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });

  it('checks password length before calling the server on registration', async () => {
    const { calls } = mockApi({ 'GET /api/auth/me': signedOut });
    renderApp('/register');
    await userEvent.type(await screen.findByLabelText('Full name'), 'Ann');
    await userEvent.type(screen.getByLabelText('Email'), 'ann@example.test');
    await userEvent.type(screen.getByLabelText('Password'), 'short');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByText('Password must be at least 10 characters')).toBeInTheDocument();
    expect(calls.some((c) => c.path === '/api/auth/register')).toBe(false);
  });

  it('registers an instructor and lands on Teaching', async () => {
    const instructor = makeUser('instructor');
    const { calls } = mockApi({
      'GET /api/auth/me': signedOut,
      'POST /api/auth/register': { status: 201, body: { user: instructor } },
      'GET /api/me/courses': { status: 200, body: { courses: [] } },
    });
    renderApp('/register');
    await userEvent.type(await screen.findByLabelText('Full name'), 'Ivy Instructor');
    await userEvent.type(screen.getByLabelText('Email'), 'ivy@example.test');
    await userEvent.type(screen.getByLabelText('Password'), 'correct-horse-battery');
    await userEvent.click(screen.getByLabelText('Teach (instructor)'));
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('heading', { name: 'Teaching' })).toBeInTheDocument();
    expect(calls.find((c) => c.path === '/api/auth/register')?.body).toMatchObject({
      role: 'instructor',
    });
  });

  it('signing out from an instructor-only page lands on the catalog, not the sign-in page', async () => {
    mockApi({
      'GET /api/auth/me': { status: 200, body: { user: makeUser('instructor') } },
      'GET /api/me/courses': { status: 200, body: { courses: [] } },
      'POST /api/auth/logout': { status: 204 },
      'GET /api/courses': emptyPage,
    });
    renderApp('/teaching');
    expect(await screen.findByRole('heading', { name: 'Teaching' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByLabelText('Search courses')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Sign in' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('shows a duplicate-email error from the server next to the field', async () => {
    mockApi({
      'GET /api/auth/me': signedOut,
      'POST /api/auth/register': {
        status: 409,
        body: { error: { code: 'EMAIL_TAKEN', message: 'An account with that email already exists' } },
      },
    });
    renderApp('/register');
    await userEvent.type(await screen.findByLabelText('Full name'), 'Ann');
    await userEvent.type(screen.getByLabelText('Email'), 'taken@example.test');
    await userEvent.type(screen.getByLabelText('Password'), 'correct-horse-battery');
    await userEvent.click(screen.getByRole('button', { name: 'Create account' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('already exists');
  });
});

describe('route guards', () => {
  it('sends signed-out visitors to the sign-in page', async () => {
    mockApi({ 'GET /api/auth/me': signedOut });
    renderApp('/teaching');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('tells a student that teaching pages are not for them', async () => {
    mockApi({ 'GET /api/auth/me': { status: 200, body: { user: makeUser('student') } } });
    renderApp('/teaching/new');
    expect(await screen.findByRole('heading', { name: 'Not available' })).toBeInTheDocument();
  });
});

describe('catalog', () => {
  it('lists published courses', async () => {
    mockApi({
      'GET /api/auth/me': signedOut,
      'GET /api/courses': {
        status: 200,
        body: { courses: [makeCourse(), makeCourse({ id: 'c2', title: 'Art History', capacity: null })], page: 1, pageSize: 12, total: 2 },
      },
    });
    renderApp('/');
    const list = await screen.findByRole('list', { name: 'Courses' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(within(list).getByRole('link', { name: 'Intro to Testing' })).toHaveAttribute(
      'href',
      '/courses/c1',
    );
    expect(within(list).getByText('7 of 10 seats left')).toBeInTheDocument();
  });

  it('searches and shows an empty state', async () => {
    const { calls } = mockApi({ 'GET /api/auth/me': signedOut, 'GET /api/courses': emptyPage });
    renderApp('/');
    await userEvent.type(await screen.findByLabelText('Search courses'), 'quantum');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(await screen.findByText('No courses match “quantum”.')).toBeInTheDocument();
    expect(calls.at(-1)?.path).toBe('/api/courses?search=quantum&page=1&pageSize=12');
  });

  it('renders course text as text, never as HTML', async () => {
    mockApi({
      'GET /api/auth/me': signedOut,
      'GET /api/courses': {
        status: 200,
        body: {
          courses: [makeCourse({ description: '<img src=x onerror="alert(1)">' })],
          page: 1,
          pageSize: 12,
          total: 1,
        },
      },
    });
    const { container } = renderApp('/');
    expect(await screen.findByText('<img src=x onerror="alert(1)">')).toBeInTheDocument();
    expect(container.querySelector('img')).toBeNull();
  });
});

describe('course detail and enrollment', () => {
  it('lets a student enroll and then drop the course', async () => {
    let enrolled = false;
    const { calls } = mockApi({
      'GET /api/auth/me': { status: 200, body: { user: makeUser('student') } },
      'GET /api/courses/c1': () => ({
        status: 200,
        body: { course: makeCourse({ isEnrolled: enrolled, enrolledCount: enrolled ? 4 : 3 }) },
      }),
      'POST /api/courses/c1/enrollment': () => {
        enrolled = true;
        return { status: 201, body: { course: makeCourse({ isEnrolled: true }) } };
      },
      'DELETE /api/courses/c1/enrollment': () => {
        enrolled = false;
        return { status: 204 };
      },
    });
    renderApp('/courses/c1');

    await userEvent.click(await screen.findByRole('button', { name: 'Enroll' }));
    expect(await screen.findByText('You are enrolled in this course.')).toBeInTheDocument();
    expect(screen.getByText('6 of 10 seats left')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Drop course' }));
    expect(await screen.findByRole('button', { name: 'Enroll' })).toBeInTheDocument();
    expect(calls.filter((c) => c.path === '/api/courses/c1/enrollment').map((c) => c.method)).toEqual([
      'POST',
      'DELETE',
    ]);
  });

  it('shows the error when the course filled up meanwhile', async () => {
    mockApi({
      'GET /api/auth/me': { status: 200, body: { user: makeUser('student') } },
      'GET /api/courses/c1': { status: 200, body: { course: makeCourse() } },
      'POST /api/courses/c1/enrollment': {
        status: 409,
        body: { error: { code: 'COURSE_FULL', message: 'This course is full' } },
      },
    });
    renderApp('/courses/c1');
    await userEvent.click(await screen.findByRole('button', { name: 'Enroll' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This course is full');
  });

  it('disables enrollment on a full course', async () => {
    mockApi({
      'GET /api/auth/me': { status: 200, body: { user: makeUser('student') } },
      'GET /api/courses/c1': {
        status: 200,
        body: { course: makeCourse({ capacity: 3, enrolledCount: 3 }) },
      },
    });
    renderApp('/courses/c1');
    expect(await screen.findByRole('button', { name: 'Course full' })).toBeDisabled();
  });

  it('asks anonymous visitors to sign in', async () => {
    mockApi({
      'GET /api/auth/me': signedOut,
      'GET /api/courses/c1': { status: 200, body: { course: makeCourse() } },
    });
    renderApp('/courses/c1');
    expect(await screen.findByText(/as a student to enroll/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enroll' })).toBeNull();
  });

  it('offers the owning instructor an edit link instead of enrollment', async () => {
    mockApi({
      'GET /api/auth/me': { status: 200, body: { user: makeUser('instructor') } },
      'GET /api/courses/c1': { status: 200, body: { course: makeCourse() } },
    });
    renderApp('/courses/c1');
    expect(await screen.findByRole('link', { name: 'Edit this course' })).toHaveAttribute(
      'href',
      '/teaching/c1/edit',
    );
  });

  it('shows a not-found message for missing courses', async () => {
    mockApi({
      'GET /api/auth/me': signedOut,
      'GET /api/courses/zzz': {
        status: 404,
        body: { error: { code: 'NOT_FOUND', message: 'Course not found' } },
      },
    });
    renderApp('/courses/zzz');
    expect(await screen.findByRole('alert')).toHaveTextContent('Course not found');
  });
});

describe('instructor course management', () => {
  const instructorMe = { status: 200, body: { user: makeUser('instructor') } };

  it('validates and creates a course, then opens its editor', async () => {
    const created = makeCourse({ id: 'new1', title: 'Compilers', status: 'draft', enrolledCount: 0 });
    const { calls } = mockApi({
      'GET /api/auth/me': instructorMe,
      'POST /api/courses': { status: 201, body: { course: created } },
      'GET /api/courses/new1': { status: 200, body: { course: created } },
      'GET /api/courses/new1/enrollments': { status: 200, body: { students: [] } },
    });
    renderApp('/teaching/new');

    await userEvent.type(await screen.findByLabelText('Title'), 'ab');
    await userEvent.type(screen.getByLabelText('Capacity (optional)'), '0');
    await userEvent.click(screen.getByRole('button', { name: 'Create course' }));
    expect(screen.getByText('Title must be at least 3 characters')).toBeInTheDocument();
    expect(screen.getByText(/Capacity must be a whole number/)).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);

    await userEvent.clear(screen.getByLabelText('Title'));
    await userEvent.type(screen.getByLabelText('Title'), 'Compilers');
    await userEvent.clear(screen.getByLabelText('Capacity (optional)'));
    await userEvent.type(screen.getByLabelText('Capacity (optional)'), '25');
    await userEvent.click(screen.getByRole('button', { name: 'Create course' }));

    expect(await screen.findByRole('heading', { name: 'Edit course' })).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      title: 'Compilers',
      description: '',
      capacity: 25,
      status: 'draft',
    });
    expect(screen.getByText('No students have enrolled yet.')).toBeInTheDocument();
  });

  it('saves edits and shows the roster', async () => {
    const course = makeCourse();
    const { calls } = mockApi({
      'GET /api/auth/me': instructorMe,
      'GET /api/courses/c1': { status: 200, body: { course } },
      'GET /api/courses/c1/enrollments': {
        status: 200,
        body: { students: [{ studentId: 's1', name: 'Sam Student', email: 'sam@example.test', enrolledAt: '2026-01-02T00:00:00.000Z' }] },
      },
      'PATCH /api/courses/c1': { status: 200, body: { course: { ...course, status: 'published' } } },
    });
    renderApp('/teaching/c1/edit');

    expect(await screen.findByText('Sam Student')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Visibility'), 'draft');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Changes saved.')).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'PATCH')?.body).toMatchObject({ status: 'draft' });
  });

  it('shows server-side field errors on the form', async () => {
    const course = makeCourse({ enrolledCount: 5 });
    mockApi({
      'GET /api/auth/me': instructorMe,
      'GET /api/courses/c1': { status: 200, body: { course } },
      'GET /api/courses/c1/enrollments': { status: 200, body: { students: [] } },
      'PATCH /api/courses/c1': {
        status: 409,
        body: { error: { code: 'CONFLICT', message: 'Capacity cannot be lower than the 5 students already enrolled' } },
      },
    });
    renderApp('/teaching/c1/edit');
    const capacity = await screen.findByLabelText('Capacity (optional)');
    await userEvent.clear(capacity);
    await userEvent.type(capacity, '2');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Capacity cannot be lower');
  });

  it('deletes a course only after confirmation', async () => {
    let courses = [makeCourse(), makeCourse({ id: 'c2', title: 'Second', status: 'draft' })];
    const { calls } = mockApi({
      'GET /api/auth/me': instructorMe,
      'GET /api/me/courses': () => ({ status: 200, body: { courses } }),
      'DELETE /api/courses/c1': () => {
        courses = courses.filter((c) => c.id !== 'c1');
        return { status: 204 };
      },
    });
    const confirm = vi.spyOn(window, 'confirm');
    renderApp('/teaching');

    confirm.mockReturnValueOnce(false);
    await userEvent.click(await screen.findByRole('button', { name: 'Delete Intro to Testing' }));
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);

    confirm.mockReturnValueOnce(true);
    await userEvent.click(screen.getByRole('button', { name: 'Delete Intro to Testing' }));
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'Intro to Testing' })).toBeNull(),
    );
    expect(screen.getByText('Draft')).toBeInTheDocument();
  });
});
