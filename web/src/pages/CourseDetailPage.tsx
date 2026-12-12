import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { api } from '../api/client';
import type { Course, User } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { seatsLabel } from '../components/CourseCard';
import { ErrorMessage, Loading } from '../components/ErrorMessage';
import { useAsync } from '../useAsync';

export function CourseDetailPage() {
  const { id = '' } = useParams();
  const { user } = useAuth();
  // Re-fetch when the signed-in user changes so isEnrolled stays correct.
  const [state, reload] = useAsync(() => api.getCourse(id), [id, user?.id]);

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <ErrorMessage error={state.error} />;
  const course = state.data;

  return (
    <article className="course-detail">
      <p>
        <Link to="/">← Back to catalog</Link>
      </p>
      <h1>{course.title}</h1>
      <p className="muted">
        Taught by {course.instructor.name}
        {course.status === 'draft' && <span className="badge badge-warn">Draft</span>}
      </p>
      <p className="card-meta">{seatsLabel(course)}</p>
      {course.description ? (
        <div className="prose">{course.description}</div>
      ) : (
        <p className="muted">No description yet.</p>
      )}
      <EnrollmentPanel course={course} user={user} onChange={reload} />
    </article>
  );
}

function EnrollmentPanel({
  course,
  user,
  onChange,
}: {
  course: Course;
  user: User | null | undefined;
  onChange: () => void;
}) {
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  if (user === undefined) return null;
  if (user === null) {
    return (
      <p className="panel">
        <Link to="/login" state={{ from: `/courses/${course.id}` }}>
          Sign in
        </Link>{' '}
        as a student to enroll.
      </p>
    );
  }
  if (user.role === 'instructor') {
    return course.instructor.id === user.id ? (
      <p className="panel">
        <Link className="btn" to={`/teaching/${course.id}/edit`}>
          Edit this course
        </Link>
      </p>
    ) : null;
  }

  const full = course.capacity !== null && course.enrolledCount >= course.capacity;

  async function act(action: 'enroll' | 'unenroll') {
    setBusy(true);
    setError(null);
    try {
      if (action === 'enroll') await api.enroll(course.id);
      else await api.unenroll(course.id);
      onChange();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel">
      <ErrorMessage error={error} />
      {course.isEnrolled ? (
        <>
          <p className="alert alert-success">You are enrolled in this course.</p>
          <button className="btn" disabled={busy} onClick={() => void act('unenroll')}>
            Drop course
          </button>
        </>
      ) : (
        <button
          className="btn btn-primary"
          disabled={busy || full}
          onClick={() => void act('enroll')}
        >
          {full ? 'Course full' : busy ? 'Enrolling…' : 'Enroll'}
        </button>
      )}
    </div>
  );
}
