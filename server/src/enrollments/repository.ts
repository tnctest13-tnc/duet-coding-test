import type { Queryable } from '../db/pool.js';

export interface RosterEntry {
  studentId: string;
  name: string;
  email: string;
  enrolledAt: string;
}

export async function insertEnrollment(db: Queryable, courseId: string, studentId: string) {
  await db.query('INSERT INTO enrollments (course_id, student_id) VALUES ($1, $2)', [
    courseId,
    studentId,
  ]);
}

/** Returns true when a row was removed. */
export async function deleteEnrollment(
  db: Queryable,
  courseId: string,
  studentId: string,
): Promise<boolean> {
  const result = await db.query(
    'DELETE FROM enrollments WHERE course_id = $1 AND student_id = $2',
    [courseId, studentId],
  );
  return (result.rowCount ?? 0) > 0;
}

export async function listRoster(db: Queryable, courseId: string): Promise<RosterEntry[]> {
  const { rows } = await db.query<{
    student_id: string;
    name: string;
    email: string;
    created_at: Date;
  }>(
    `SELECT e.student_id, u.name, u.email, e.created_at
       FROM enrollments e
       JOIN users u ON u.id = e.student_id
      WHERE e.course_id = $1
      ORDER BY e.created_at, u.name`,
    [courseId],
  );
  return rows.map((row) => ({
    studentId: row.student_id,
    name: row.name,
    email: row.email,
    enrolledAt: row.created_at.toISOString(),
  }));
}
