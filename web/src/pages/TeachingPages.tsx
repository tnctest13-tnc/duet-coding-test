import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api } from '../api/client';
import type { Course } from '../api/types';
import { seatsLabel } from '../components/CourseCard';
import { CourseForm } from '../components/CourseForm';
import { ErrorMessage, Loading } from '../components/ErrorMessage';
import { useAsync } from '../useAsync';

export function TeachingPage() {
  const [state, reload] = useAsync(() => api.myTeaching(), []);
  const [error, setError] = useState<unknown>(null);

  async function remove(course: Course) {
    if (!window.confirm(`Delete “${course.title}”? Enrolled students will lose access.`)) return;
    setError(null);
    try {
      await api.deleteCourse(course.id);
      reload();
    } catch (e) {
      setError(e);
    }
  }

  return (
    <section>
      <div className="page-head">
        <h1>Teaching</h1>
        <Link className="btn btn-primary" to="/teaching/new">
          New course
        </Link>
      </div>
      <ErrorMessage error={error} />
      {state.status === 'loading' && <Loading />}
      {state.status === 'error' && <ErrorMessage error={state.error} />}
      {state.status === 'ready' &&
        (state.data.length === 0 ? (
          <p className="empty">You have not created any courses yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <caption className="visually-hidden">Your courses</caption>
              <thead>
                <tr>
                  <th scope="col">Course</th>
                  <th scope="col">Status</th>
                  <th scope="col">Enrollment</th>
                  <th scope="col">
                    <span className="visually-hidden">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {state.data.map((c) => (
                  <tr key={c.id}>
                    <td data-label="Course">
                      <Link to={`/courses/${c.id}`}>{c.title}</Link>
                    </td>
                    <td data-label="Status">
                      <span className={c.status === 'published' ? 'badge badge-success' : 'badge badge-warn'}>
                        {c.status === 'published' ? 'Published' : 'Draft'}
                      </span>
                    </td>
                    <td data-label="Enrollment">{seatsLabel(c)}</td>
                    <td className="actions">
                      <Link className="btn btn-small" to={`/teaching/${c.id}/edit`}>
                        Edit
                      </Link>
                      <button
                        type="button"
                        className="btn btn-small btn-danger"
                        onClick={() => void remove(c)}
                        aria-label={`Delete ${c.title}`}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
    </section>
  );
}

export function NewCoursePage() {
  const navigate = useNavigate();
  return (
    <section className="narrow">
      <h1>New course</h1>
      <CourseForm
        submitLabel="Create course"
        onSubmit={async (input) => {
          const course = await api.createCourse(input);
          void navigate(`/teaching/${course.id}/edit`, { state: { created: true } });
        }}
      />
    </section>
  );
}

export function EditCoursePage() {
  const { id = '' } = useParams();
  const [state, reload] = useAsync(
    () => Promise.all([api.getCourse(id), api.roster(id)]),
    [id],
  );
  const [saved, setSaved] = useState(false);

  if (state.status === 'loading') return <Loading />;
  if (state.status === 'error') return <ErrorMessage error={state.error} />;
  const [course, roster] = state.data;

  return (
    <section className="narrow">
      <p>
        <Link to="/teaching">← Back to teaching</Link>
      </p>
      <h1>Edit course</h1>
      {saved && (
        <p className="alert alert-success" role="status">
          Changes saved.
        </p>
      )}
      <CourseForm
        key={course.updatedAt}
        initial={course}
        submitLabel="Save changes"
        onSubmit={async (input) => {
          setSaved(false);
          await api.updateCourse(course.id, input);
          setSaved(true);
          reload();
        }}
      />
      <h2>Enrolled students ({roster.length})</h2>
      {roster.length === 0 ? (
        <p className="empty">No students have enrolled yet.</p>
      ) : (
        <ul className="roster">
          {roster.map((s) => (
            <li key={s.studentId}>
              <strong>{s.name}</strong> <span className="muted">{s.email}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
