import { Link } from 'react-router';
import { api } from '../api/client';
import { CourseCard } from '../components/CourseCard';
import { ErrorMessage, Loading } from '../components/ErrorMessage';
import { useAsync } from '../useAsync';

export function MyCoursesPage() {
  const [state] = useAsync(() => api.myEnrollments(), []);
  return (
    <section>
      <h1>My courses</h1>
      {state.status === 'loading' && <Loading />}
      {state.status === 'error' && <ErrorMessage error={state.error} />}
      {state.status === 'ready' &&
        (state.data.length === 0 ? (
          <p className="empty">
            You have not enrolled in any courses yet. <Link to="/">Browse the catalog</Link>.
          </p>
        ) : (
          <ul className="grid" aria-label="Enrolled courses">
            {state.data.map((c) => (
              <CourseCard key={c.id} course={c} />
            ))}
          </ul>
        ))}
    </section>
  );
}
