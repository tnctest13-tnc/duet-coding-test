import { Link, Route, Routes } from 'react-router';
import { Layout } from './components/Layout';
import { RequireRole } from './components/RequireRole';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { CatalogPage } from './pages/CatalogPage';
import { CourseDetailPage } from './pages/CourseDetailPage';
import { MyCoursesPage } from './pages/MyCoursesPage';
import { EditCoursePage, NewCoursePage, TeachingPage } from './pages/TeachingPages';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<CatalogPage />} />
        <Route path="courses/:id" element={<CourseDetailPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route
          path="my-courses"
          element={
            <RequireRole role="student">
              <MyCoursesPage />
            </RequireRole>
          }
        />
        <Route
          path="teaching"
          element={
            <RequireRole role="instructor">
              <TeachingPage />
            </RequireRole>
          }
        />
        <Route
          path="teaching/new"
          element={
            <RequireRole role="instructor">
              <NewCoursePage />
            </RequireRole>
          }
        />
        <Route
          path="teaching/:id/edit"
          element={
            <RequireRole role="instructor">
              <EditCoursePage />
            </RequireRole>
          }
        />
        <Route
          path="*"
          element={
            <section>
              <h1>Page not found</h1>
              <p>
                <Link to="/">Go to the catalog</Link>
              </p>
            </section>
          }
        />
      </Route>
    </Routes>
  );
}
