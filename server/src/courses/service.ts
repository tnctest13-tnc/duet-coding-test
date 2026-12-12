import { PG_UNIQUE_VIOLATION, isPgError, withTransaction, type Db } from '../db/pool.js';
import { HttpError, forbidden, notFound } from '../lib/errors.js';
import * as enrollments from '../enrollments/repository.js';
import type { PublicUser } from '../users/types.js';
import * as courses from './repository.js';
import type { Course, LockedCourse } from './repository.js';
import type { CreateCourseInput, UpdateCourseInput } from './schemas.js';

/**
 * Business rules for courses and enrollments. Route handlers stay thin and
 * every ownership / capacity decision lives here, inside a transaction.
 */

/** Drafts are invisible to everyone except their owner, so we 404 rather than 403. */
function assertOwner(course: LockedCourse | undefined, user: PublicUser): asserts course {
  if (!course) throw notFound('Course');
  if (course.instructorId !== user.id) {
    if (course.status === 'draft') throw notFound('Course');
    throw forbidden('You can only manage your own courses');
  }
}

/**
 * A draft is visible to its owner, and to students who enrolled before it was
 * unpublished (so their "My courses" links keep working). Everyone else gets 404.
 */
export async function getCourse(db: Db, id: string, viewer: PublicUser | undefined) {
  const course = await courses.findCourse(db, id, viewer?.id ?? null);
  if (!course) throw notFound('Course');
  const canSeeDraft = course.instructor.id === viewer?.id || course.isEnrolled;
  if (course.status === 'draft' && !canSeeDraft) throw notFound('Course');
  return course;
}

export async function createCourse(
  db: Db,
  instructor: PublicUser,
  input: CreateCourseInput,
): Promise<Course> {
  const id = await courses.insertCourse(db, instructor.id, input);
  return getCourse(db, id, instructor);
}

export async function updateCourse(
  db: Db,
  instructor: PublicUser,
  id: string,
  input: UpdateCourseInput,
): Promise<Course> {
  await withTransaction(db, async (tx) => {
    const locked = await courses.lockCourse(tx, id);
    assertOwner(locked, instructor);
    if (input.capacity !== undefined && input.capacity !== null) {
      const enrolled = await courses.countEnrollments(tx, id);
      if (input.capacity < enrolled) {
        throw new HttpError(
          409,
          'CONFLICT',
          `Capacity cannot be lower than the ${enrolled} students already enrolled`,
        );
      }
    }
    await courses.updateCourse(tx, id, input);
  });
  return getCourse(db, id, instructor);
}

export async function deleteCourse(db: Db, instructor: PublicUser, id: string): Promise<void> {
  await withTransaction(db, async (tx) => {
    assertOwner(await courses.lockCourse(tx, id), instructor);
    await courses.deleteCourse(tx, id);
  });
}

export async function getRoster(db: Db, instructor: PublicUser, id: string) {
  const course = await courses.findCourse(db, id, null);
  assertOwner(course && { ...course, instructorId: course.instructor.id }, instructor);
  return enrollments.listRoster(db, id);
}

export async function enroll(db: Db, student: PublicUser, courseId: string): Promise<Course> {
  await withTransaction(db, async (tx) => {
    // Row lock: two students racing for the last seat are serialised here.
    const locked = await courses.lockCourse(tx, courseId);
    if (!locked || locked.status !== 'published') throw notFound('Course');
    try {
      await enrollments.insertEnrollment(tx, courseId, student.id);
    } catch (error) {
      if (isPgError(error, PG_UNIQUE_VIOLATION)) {
        throw new HttpError(409, 'ALREADY_ENROLLED', 'You are already enrolled in this course');
      }
      throw error;
    }
    // Checked after the insert so "already enrolled" wins over "full";
    // throwing here rolls the insert back.
    if (locked.capacity !== null) {
      const enrolled = await courses.countEnrollments(tx, courseId);
      if (enrolled > locked.capacity) {
        throw new HttpError(409, 'COURSE_FULL', 'This course is full');
      }
    }
  });
  return getCourse(db, courseId, student);
}

export async function unenroll(db: Db, student: PublicUser, courseId: string): Promise<void> {
  const removed = await enrollments.deleteEnrollment(db, courseId, student.id);
  if (!removed) throw notFound('Enrollment');
}
