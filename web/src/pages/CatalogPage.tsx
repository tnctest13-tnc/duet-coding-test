import { useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router';
import { api } from '../api/client';
import { CourseCard } from '../components/CourseCard';
import { ErrorMessage, Loading } from '../components/ErrorMessage';
import { useAsync } from '../useAsync';

const PAGE_SIZE = 12;

export function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [draft, setDraft] = useState(search);

  const [state] = useAsync(() => api.listCourses({ search, page, pageSize: PAGE_SIZE }), [
    search,
    page,
  ]);

  function onSearch(event: FormEvent) {
    event.preventDefault();
    const next = new URLSearchParams();
    if (draft.trim()) next.set('q', draft.trim());
    setParams(next);
  }

  function goTo(p: number) {
    const next = new URLSearchParams(params);
    next.set('page', String(p));
    setParams(next);
  }

  const totalPages = state.status === 'ready' ? Math.ceil(state.data.total / PAGE_SIZE) : 0;

  return (
    <section>
      <div className="page-head">
        <h1>Course catalog</h1>
        <form className="search" role="search" onSubmit={onSearch}>
          <label htmlFor="catalog-search" className="visually-hidden">
            Search courses
          </label>
          <input
            id="catalog-search"
            type="search"
            placeholder="Search courses"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            maxLength={100}
          />
          <button type="submit" className="btn">
            Search
          </button>
        </form>
      </div>

      {state.status === 'loading' && <Loading label="Loading courses…" />}
      {state.status === 'error' && <ErrorMessage error={state.error} />}
      {state.status === 'ready' &&
        (state.data.courses.length === 0 ? (
          <p className="empty">
            {search ? `No courses match “${search}”.` : 'No courses have been published yet.'}
          </p>
        ) : (
          <>
            <ul className="grid" aria-label="Courses">
              {state.data.courses.map((c) => (
                <CourseCard key={c.id} course={c} />
              ))}
            </ul>
            {totalPages > 1 && (
              <nav className="pager" aria-label="Pagination">
                <button className="btn" disabled={page <= 1} onClick={() => goTo(page - 1)}>
                  Previous
                </button>
                <span className="muted">
                  Page {page} of {totalPages}
                </span>
                <button
                  className="btn"
                  disabled={page >= totalPages}
                  onClick={() => goTo(page + 1)}
                >
                  Next
                </button>
              </nav>
            )}
          </>
        ))}
    </section>
  );
}
