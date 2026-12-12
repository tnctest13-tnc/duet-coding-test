import { Link } from 'react-router';
import type { Course } from '../api/types';

export function seatsLabel(course: Pick<Course, 'capacity' | 'enrolledCount'>): string {
  if (course.capacity === null) return `${course.enrolledCount} enrolled`;
  const left = Math.max(course.capacity - course.enrolledCount, 0);
  return left === 0 ? 'Full' : `${left} of ${course.capacity} seats left`;
}

export function CourseCard({ course }: { course: Course }) {
  return (
    <li className="card course-card">
      <h2 className="card-title">
        <Link to={`/courses/${course.id}`}>{course.title}</Link>
      </h2>
      <p className="muted">by {course.instructor.name}</p>
      {course.description && <p className="card-body clamp">{course.description}</p>}
      <p className="card-meta">
        <span>{seatsLabel(course)}</span>
        {course.status === 'draft' ? (
          <span className="badge badge-warn">Unpublished</span>
        ) : (
          course.isEnrolled && <span className="badge badge-success">Enrolled</span>
        )}
      </p>
    </li>
  );
}
