import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createCourse, resetData, setupTestApp, signUp } from '../helpers.js';

const { app, db } = setupTestApp();

beforeEach(() => resetData(db));
afterAll(() => db.end());

describe('course creation and management (instructor)', () => {
  it('lets an instructor create a course with defaults', async () => {
    const { agent, user } = await signUp(app, 'instructor', { name: 'Dr. Hopper' });
    const res = await agent.post('/api/courses').send({ title: '  Compilers 101  ' });

    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/api/courses/${res.body.course.id}`);
    expect(res.body.course).toMatchObject({
      title: 'Compilers 101',
      description: '',
      capacity: null,
      status: 'draft',
      enrolledCount: 0,
      instructor: { id: user.id, name: 'Dr. Hopper' },
    });
  });

  it('forbids students from creating courses', async () => {
    const { agent } = await signUp(app, 'student');
    const res = await agent.post('/api/courses').send({ title: 'Sneaky course' });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('requires sign-in to create a course', async () => {
    const res = await request(app).post('/api/courses').send({ title: 'Anon course' });
    expect(res.status).toBe(401);
  });

  it.each([
    [{ title: 'ab' }, 'title'],
    [{ title: 'x'.repeat(201) }, 'title'],
    [{ title: 'Valid', capacity: 0 }, 'capacity'],
    [{ title: 'Valid', capacity: 2.5 }, 'capacity'],
    [{ title: 'Valid', capacity: '10' }, 'capacity'],
    [{ title: 'Valid', status: 'archived' }, 'status'],
    [{ title: 'Valid', description: 'x'.repeat(5001) }, 'description'],
    [{ title: 'Valid', instructorId: '00000000-0000-0000-0000-000000000000' }, ''],
  ])('rejects invalid input %j', async (body, path) => {
    const { agent } = await signUp(app, 'instructor');
    const res = await agent.post('/api/courses').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ path })]),
    );
  });

  it('lists only the instructor’s own courses, drafts included', async () => {
    const a = await signUp(app, 'instructor');
    const b = await signUp(app, 'instructor');
    await createCourse(a.agent, { title: 'A draft', status: 'draft' });
    await createCourse(a.agent, { title: 'A live' });
    await createCourse(b.agent, { title: 'B live' });

    const res = await a.agent.get('/api/me/courses');
    expect(res.status).toBe(200);
    expect(res.body.courses.map((c: { title: string }) => c.title).sort()).toEqual([
      'A draft',
      'A live',
    ]);
  });

  it('lets the owner update and publish a course', async () => {
    const { agent } = await signUp(app, 'instructor');
    const course = await createCourse(agent, { status: 'draft' });
    const res = await agent
      .patch(`/api/courses/${course.id}`)
      .send({ title: 'Renamed', status: 'published', capacity: 30 });
    expect(res.status).toBe(200);
    expect(res.body.course).toMatchObject({ title: 'Renamed', status: 'published', capacity: 30 });
  });

  it('rejects an empty update', async () => {
    const { agent } = await signUp(app, 'instructor');
    const course = await createCourse(agent);
    expect((await agent.patch(`/api/courses/${course.id}`).send({})).status).toBe(400);
  });

  it('stops another instructor editing or deleting a course they do not own', async () => {
    const owner = await signUp(app, 'instructor');
    const other = await signUp(app, 'instructor');
    const published = await createCourse(owner.agent);
    const draft = await createCourse(owner.agent, { status: 'draft' });

    expect((await other.agent.patch(`/api/courses/${published.id}`).send({ title: 'Mine now' })).status).toBe(403);
    expect((await other.agent.delete(`/api/courses/${published.id}`)).status).toBe(403);
    // Someone else's draft is not even acknowledged to exist.
    expect((await other.agent.patch(`/api/courses/${draft.id}`).send({ title: 'Mine now' })).status).toBe(404);

    const unchanged = await owner.agent.get(`/api/courses/${published.id}`);
    expect(unchanged.body.course.title).toBe('Intro to Testing');
  });

  it('lets the owner delete a course, removing its enrollments too', async () => {
    const { agent } = await signUp(app, 'instructor');
    const student = await signUp(app, 'student');
    const course = await createCourse(agent);
    await student.agent.post(`/api/courses/${course.id}/enrollment`);

    expect((await agent.delete(`/api/courses/${course.id}`)).status).toBe(204);
    expect((await agent.get(`/api/courses/${course.id}`)).status).toBe(404);
    const { rows } = await db.query('SELECT count(*)::int AS n FROM enrollments');
    expect(rows[0].n).toBe(0);
  });

  it('will not lower capacity below current enrollment', async () => {
    const { agent } = await signUp(app, 'instructor');
    const course = await createCourse(agent, { capacity: 5 });
    for (let i = 0; i < 2; i++) {
      const s = await signUp(app, 'student');
      await s.agent.post(`/api/courses/${course.id}/enrollment`);
    }
    const res = await agent.patch(`/api/courses/${course.id}`).send({ capacity: 1 });
    expect(res.status).toBe(409);
    expect((await agent.patch(`/api/courses/${course.id}`).send({ capacity: 2 })).status).toBe(200);
    expect((await agent.patch(`/api/courses/${course.id}`).send({ capacity: null })).status).toBe(200);
  });

  it('shows the roster only to the owning instructor', async () => {
    const owner = await signUp(app, 'instructor');
    const other = await signUp(app, 'instructor');
    const student = await signUp(app, 'student', { name: 'Sam Student' });
    const course = await createCourse(owner.agent);
    await student.agent.post(`/api/courses/${course.id}/enrollment`);

    const roster = await owner.agent.get(`/api/courses/${course.id}/enrollments`);
    expect(roster.status).toBe(200);
    expect(roster.body.students).toEqual([
      expect.objectContaining({ studentId: student.user.id, name: 'Sam Student' }),
    ]);
    expect((await other.agent.get(`/api/courses/${course.id}/enrollments`)).status).toBe(403);
    expect((await student.agent.get(`/api/courses/${course.id}/enrollments`)).status).toBe(403);
  });
});

describe('course browsing', () => {
  it('lists only published courses, publicly, with pagination', async () => {
    const { agent } = await signUp(app, 'instructor');
    for (let i = 1; i <= 3; i++) await createCourse(agent, { title: `Published ${i}` });
    await createCourse(agent, { title: 'Hidden draft', status: 'draft' });

    const page1 = await request(app).get('/api/courses?pageSize=2&page=1');
    expect(page1.status).toBe(200);
    expect(page1.body.total).toBe(3);
    expect(page1.body.courses).toHaveLength(2);
    const page2 = await request(app).get('/api/courses?pageSize=2&page=2');
    expect(page2.body.courses).toHaveLength(1);
    const titles = [...page1.body.courses, ...page2.body.courses].map((c: { title: string }) => c.title);
    expect(titles).not.toContain('Hidden draft');
  });

  it('searches title and description, treating wildcards literally', async () => {
    const { agent } = await signUp(app, 'instructor');
    await createCourse(agent, { title: 'Data Science', description: 'pandas' });
    await createCourse(agent, { title: 'Art History', description: '100% fun' });
    await createCourse(agent, { title: 'Cooking', description: 'pasta' });

    const byTitle = await request(app).get('/api/courses').query({ search: 'science' });
    expect(byTitle.body.courses.map((c: { title: string }) => c.title)).toEqual(['Data Science']);
    const byDescription = await request(app).get('/api/courses').query({ search: 'PASTA' });
    expect(byDescription.body.total).toBe(1);
    const literalPercent = await request(app).get('/api/courses').query({ search: '%' });
    expect(literalPercent.body.courses.map((c: { title: string }) => c.title)).toEqual(['Art History']);
  });

  it('rejects bad pagination values', async () => {
    expect((await request(app).get('/api/courses?page=0')).status).toBe(400);
    expect((await request(app).get('/api/courses?pageSize=500')).status).toBe(400);
  });

  it('hides drafts from everyone but the owner', async () => {
    const owner = await signUp(app, 'instructor');
    const student = await signUp(app, 'student');
    const draft = await createCourse(owner.agent, { status: 'draft' });

    expect((await owner.agent.get(`/api/courses/${draft.id}`)).status).toBe(200);
    expect((await student.agent.get(`/api/courses/${draft.id}`)).status).toBe(404);
    expect((await request(app).get(`/api/courses/${draft.id}`)).status).toBe(404);
  });

  it('returns 400 for a malformed id and 404 for an unknown one', async () => {
    expect((await request(app).get('/api/courses/not-a-uuid')).status).toBe(400);
    expect(
      (await request(app).get('/api/courses/3f1c2b9e-1111-4aaa-8bbb-123456789abc')).status,
    ).toBe(404);
  });
});
