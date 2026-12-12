import { Router } from 'express';
import { currentUser, requireRole } from '../auth/middleware.js';
import type { Db } from '../db/pool.js';
import { idParams, parse } from '../lib/validate.js';
import * as courses from './repository.js';
import { createCourseSchema, listCoursesQuery, updateCourseSchema } from './schemas.js';
import * as service from './service.js';

/** Routes under /api/courses. The catalog is public; everything else needs a role. */
export function coursesRouter(db: Db): Router {
  const router = Router();
  const instructorOnly = requireRole('instructor');
  const studentOnly = requireRole('student');

  router.get('/', async (req, res) => {
    const query = parse(listCoursesQuery, req.query);
    const { courses: items, total } = await courses.listPublishedCourses(db, {
      viewerId: req.user?.id ?? null,
      search: query.search,
      page: query.page,
      pageSize: query.pageSize,
    });
    res.json({ courses: items, page: query.page, pageSize: query.pageSize, total });
  });

  router.get('/:id', async (req, res) => {
    const { id } = parse(idParams, req.params);
    res.json({ course: await service.getCourse(db, id, req.user) });
  });

  router.post('/', instructorOnly, async (req, res) => {
    const input = parse(createCourseSchema, req.body);
    const course = await service.createCourse(db, currentUser(req), input);
    res.status(201).location(`/api/courses/${course.id}`).json({ course });
  });

  router.patch('/:id', instructorOnly, async (req, res) => {
    const { id } = parse(idParams, req.params);
    const input = parse(updateCourseSchema, req.body);
    res.json({ course: await service.updateCourse(db, currentUser(req), id, input) });
  });

  router.delete('/:id', instructorOnly, async (req, res) => {
    const { id } = parse(idParams, req.params);
    await service.deleteCourse(db, currentUser(req), id);
    res.status(204).end();
  });

  router.get('/:id/enrollments', instructorOnly, async (req, res) => {
    const { id } = parse(idParams, req.params);
    res.json({ students: await service.getRoster(db, currentUser(req), id) });
  });

  router.post('/:id/enrollment', studentOnly, async (req, res) => {
    const { id } = parse(idParams, req.params);
    res.status(201).json({ course: await service.enroll(db, currentUser(req), id) });
  });

  router.delete('/:id/enrollment', studentOnly, async (req, res) => {
    const { id } = parse(idParams, req.params);
    await service.unenroll(db, currentUser(req), id);
    res.status(204).end();
  });

  return router;
}

/** Routes under /api/me: the signed-in user's own lists. */
export function meRouter(db: Db): Router {
  const router = Router();

  router.get('/courses', requireRole('instructor'), async (req, res) => {
    res.json({ courses: await courses.listCoursesByInstructor(db, currentUser(req).id) });
  });

  router.get('/enrollments', requireRole('student'), async (req, res) => {
    res.json({ courses: await courses.listCoursesByStudent(db, currentUser(req).id) });
  });

  return router;
}
