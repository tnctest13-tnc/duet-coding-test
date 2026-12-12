import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createCourse, resetData, setupTestApp, signUp } from '../helpers.js';

const { app, db } = setupTestApp();

beforeEach(() => resetData(db));
afterAll(() => db.end());

describe('student enrollment', () => {
  it('enrolls a student and reflects it in the catalog and their list', async () => {
    const instructor = await signUp(app, 'instructor');
    const student = await signUp(app, 'student');
    const course = await createCourse(instructor.agent, { capacity: 10 });

    const res = await student.agent.post(`/api/courses/${course.id}/enrollment`);
    expect(res.status).toBe(201);
    expect(res.body.course).toMatchObject({ id: course.id, isEnrolled: true, enrolledCount: 1 });

    const catalog = await student.agent.get('/api/courses');
    expect(catalog.body.courses[0]).toMatchObject({ id: course.id, isEnrolled: true });
    const mine = await student.agent.get('/api/me/enrollments');
    expect(mine.body.courses.map((c: { id: string }) => c.id)).toEqual([course.id]);
  });

  it('rejects enrolling twice with 409', async () => {
    const instructor = await signUp(app, 'instructor');
    const student = await signUp(app, 'student');
    const course = await createCourse(instructor.agent, { capacity: 1 });
    await student.agent.post(`/api/courses/${course.id}/enrollment`);

    const again = await student.agent.post(`/api/courses/${course.id}/enrollment`);
    expect(again.status).toBe(409);
    // "Already enrolled" wins over "full" even though the only seat is theirs.
    expect(again.body.error.code).toBe('ALREADY_ENROLLED');
  });

  it('rejects enrollment when the course is full', async () => {
    const instructor = await signUp(app, 'instructor');
    const course = await createCourse(instructor.agent, { capacity: 1 });
    const first = await signUp(app, 'student');
    const second = await signUp(app, 'student');

    expect((await first.agent.post(`/api/courses/${course.id}/enrollment`)).status).toBe(201);
    const res = await second.agent.post(`/api/courses/${course.id}/enrollment`);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('COURSE_FULL');
  });

  it('never overfills a course when students race for the last seats', async () => {
    const instructor = await signUp(app, 'instructor');
    const course = await createCourse(instructor.agent, { capacity: 2 });
    const students = await Promise.all(Array.from({ length: 6 }, () => signUp(app, 'student')));

    const results = await Promise.all(
      students.map((s) => s.agent.post(`/api/courses/${course.id}/enrollment`)),
    );
    const statuses = results.map((r) => r.status).sort();
    expect(statuses).toEqual([201, 201, 409, 409, 409, 409]);
    const { rows } = await db.query('SELECT count(*)::int AS n FROM enrollments');
    expect(rows[0].n).toBe(2);
  });

  it('does not allow enrolling in a draft course', async () => {
    const instructor = await signUp(app, 'instructor');
    const student = await signUp(app, 'student');
    const draft = await createCourse(instructor.agent, { status: 'draft' });
    expect((await student.agent.post(`/api/courses/${draft.id}/enrollment`)).status).toBe(404);
  });

  it('only lets students enroll', async () => {
    const instructor = await signUp(app, 'instructor');
    const course = await createCourse(instructor.agent);
    expect((await instructor.agent.post(`/api/courses/${course.id}/enrollment`)).status).toBe(403);
    expect((await request(app).post(`/api/courses/${course.id}/enrollment`)).status).toBe(401);
  });

  it('lets a student drop a course, and 404s if they were not enrolled', async () => {
    const instructor = await signUp(app, 'instructor');
    const student = await signUp(app, 'student');
    const course = await createCourse(instructor.agent);
    await student.agent.post(`/api/courses/${course.id}/enrollment`);

    expect((await student.agent.delete(`/api/courses/${course.id}/enrollment`)).status).toBe(204);
    expect((await student.agent.delete(`/api/courses/${course.id}/enrollment`)).status).toBe(404);
    const mine = await student.agent.get('/api/me/enrollments');
    expect(mine.body.courses).toEqual([]);
  });

  it('keeps an unpublished course visible to students already enrolled, and only them', async () => {
    const instructor = await signUp(app, 'instructor');
    const enrolled = await signUp(app, 'student');
    const outsider = await signUp(app, 'student');
    const course = await createCourse(instructor.agent);
    await enrolled.agent.post(`/api/courses/${course.id}/enrollment`);
    await instructor.agent.patch(`/api/courses/${course.id}`).send({ status: 'draft' });

    const mine = await enrolled.agent.get('/api/me/enrollments');
    expect(mine.body.courses).toEqual([expect.objectContaining({ id: course.id, status: 'draft' })]);
    expect((await enrolled.agent.get(`/api/courses/${course.id}`)).status).toBe(200);
    expect((await outsider.agent.get(`/api/courses/${course.id}`)).status).toBe(404);
    expect((await outsider.agent.post(`/api/courses/${course.id}/enrollment`)).status).toBe(404);
    expect((await request(app).get('/api/courses')).body.total).toBe(0);
  });

  it('keeps each role out of the other role’s lists', async () => {
    const instructor = await signUp(app, 'instructor');
    const student = await signUp(app, 'student');
    expect((await student.agent.get('/api/me/courses')).status).toBe(403);
    expect((await instructor.agent.get('/api/me/enrollments')).status).toBe(403);
    expect((await request(app).get('/api/me/enrollments')).status).toBe(401);
  });
});
