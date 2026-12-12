import type { Queryable } from '../db/pool.js';
import type { CourseStatus, CreateCourseInput, UpdateCourseInput } from './schemas.js';

export interface Course {
  id: string;
  title: string;
  description: string;
  capacity: number | null;
  status: CourseStatus;
  instructor: { id: string; name: string };
  enrolledCount: number;
  /** True only when the viewer is a student enrolled in this course. */
  isEnrolled: boolean;
  createdAt: string;
  updatedAt: string;
}

interface CourseRow {
  id: string;
  title: string;
  description: string;
  capacity: number | null;
  status: CourseStatus;
  instructor_id: string;
  instructor_name: string;
  enrolled_count: number;
  is_enrolled: boolean;
  created_at: Date;
  updated_at: Date;
}

function toCourse(row: CourseRow): Course {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    capacity: row.capacity,
    status: row.status,
    instructor: { id: row.instructor_id, name: row.instructor_name },
    enrolledCount: row.enrolled_count,
    isEnrolled: row.is_enrolled,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

/**
 * Shared SELECT. Parameter 1 is always the viewer's user id (or NULL when
 * anonymous) so the result can say whether that viewer is enrolled.
 */
const SELECT_COURSE = `
  SELECT c.id, c.title, c.description, c.capacity, c.status,
         c.instructor_id, u.name AS instructor_name,
         (SELECT count(*)::int FROM enrollments e WHERE e.course_id = c.id) AS enrolled_count,
         EXISTS (
           SELECT 1 FROM enrollments e WHERE e.course_id = c.id AND e.student_id = $1::uuid
         ) AS is_enrolled,
         c.created_at, c.updated_at
    FROM courses c
    JOIN users u ON u.id = c.instructor_id`;

/** Escapes LIKE wildcards so the user's search text is matched literally. */
export function likePattern(text: string): string {
  return `%${text.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
}

/** Builds the catalog WHERE clause with placeholders numbered from `firstParam`. */
function catalogFilter(search: string | undefined, firstParam: number) {
  const params: unknown[] = [];
  let sql = `c.status = 'published'`;
  if (search) {
    params.push(likePattern(search));
    const p = `$${firstParam}`;
    sql += ` AND (c.title ILIKE ${p} OR c.description ILIKE ${p})`;
  }
  return { sql, params };
}

export async function listPublishedCourses(
  db: Queryable,
  opts: { viewerId: string | null; search?: string | undefined; page: number; pageSize: number },
): Promise<{ courses: Course[]; total: number }> {
  const countFilter = catalogFilter(opts.search, 1);
  const countResult = await db.query<{ total: number }>(
    `SELECT count(*)::int AS total FROM courses c WHERE ${countFilter.sql}`,
    countFilter.params,
  );

  const filter = catalogFilter(opts.search, 2);
  const params = [opts.viewerId, ...filter.params, opts.pageSize, (opts.page - 1) * opts.pageSize];
  const { rows } = await db.query<CourseRow>(
    `${SELECT_COURSE}
      WHERE ${filter.sql}
      ORDER BY c.created_at DESC, c.id
      LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params,
  );
  return { courses: rows.map(toCourse), total: countResult.rows[0]?.total ?? 0 };
}

export async function listCoursesByInstructor(
  db: Queryable,
  instructorId: string,
): Promise<Course[]> {
  const { rows } = await db.query<CourseRow>(
    `${SELECT_COURSE} WHERE c.instructor_id = $2 ORDER BY c.created_at DESC, c.id`,
    [instructorId, instructorId],
  );
  return rows.map(toCourse);
}

export async function listCoursesByStudent(db: Queryable, studentId: string): Promise<Course[]> {
  const { rows } = await db.query<CourseRow & { enrolled_at: Date }>(
    `${SELECT_COURSE}
      JOIN enrollments mine ON mine.course_id = c.id AND mine.student_id = $1::uuid
      ORDER BY mine.created_at DESC, c.id`,
    [studentId],
  );
  return rows.map(toCourse);
}

export async function findCourse(
  db: Queryable,
  id: string,
  viewerId: string | null,
): Promise<Course | undefined> {
  const { rows } = await db.query<CourseRow>(`${SELECT_COURSE} WHERE c.id = $2`, [viewerId, id]);
  const row = rows[0];
  return row ? toCourse(row) : undefined;
}

export async function insertCourse(
  db: Queryable,
  instructorId: string,
  input: CreateCourseInput,
): Promise<string> {
  const { rows } = await db.query<{ id: string }>(
    `INSERT INTO courses (instructor_id, title, description, capacity, status)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [instructorId, input.title, input.description, input.capacity, input.status],
  );
  return rows[0]!.id;
}

export interface LockedCourse {
  instructorId: string;
  status: CourseStatus;
  capacity: number | null;
}

/** Locks the course row so concurrent enrollments and edits are serialised on it. */
export async function lockCourse(db: Queryable, id: string): Promise<LockedCourse | undefined> {
  const { rows } = await db.query<{
    instructor_id: string;
    status: CourseStatus;
    capacity: number | null;
  }>('SELECT instructor_id, status, capacity FROM courses WHERE id = $1 FOR UPDATE', [id]);
  const row = rows[0];
  return row
    ? { instructorId: row.instructor_id, status: row.status, capacity: row.capacity }
    : undefined;
}

/** Column names come from this fixed map, never from user input. */
const UPDATABLE_COLUMNS = {
  title: 'title',
  description: 'description',
  capacity: 'capacity',
  status: 'status',
} as const satisfies Record<keyof UpdateCourseInput, string>;

export async function updateCourse(db: Queryable, id: string, input: UpdateCourseInput) {
  const sets: string[] = [];
  const params: unknown[] = [id];
  for (const key of Object.keys(UPDATABLE_COLUMNS) as (keyof typeof UPDATABLE_COLUMNS)[]) {
    const value = input[key];
    if (value !== undefined) {
      params.push(value);
      sets.push(`${UPDATABLE_COLUMNS[key]} = $${params.length}`);
    }
  }
  sets.push('updated_at = now()');
  await db.query(`UPDATE courses SET ${sets.join(', ')} WHERE id = $1`, params);
}

export async function deleteCourse(db: Queryable, id: string) {
  await db.query('DELETE FROM courses WHERE id = $1', [id]);
}

export async function countEnrollments(db: Queryable, courseId: string): Promise<number> {
  const { rows } = await db.query<{ n: number }>(
    'SELECT count(*)::int AS n FROM enrollments WHERE course_id = $1',
    [courseId],
  );
  return rows[0]?.n ?? 0;
}
