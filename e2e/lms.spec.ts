import { expect, test, type Page } from '@playwright/test';

const PASSWORD = 'correct-horse-battery';

/** Unique per test and per project so the shared database never collides. */
function uniqueEmail(label: string, testId: string) {
  return `${label}-${testId}-${Date.now()}@example.test`;
}

async function register(
  page: Page,
  user: { name: string; email: string; role: 'student' | 'instructor' },
) {
  await page.goto('/register');
  await page.getByLabel('Full name').fill(user.name);
  await page.getByLabel('Email').fill(user.email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page
    .getByLabel(user.role === 'instructor' ? 'Teach (instructor)' : 'Learn (student)')
    .check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByTestId('current-user')).toContainText(user.name);
}

async function signOut(page: Page) {
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
}

test('instructor publishes a course; students enroll until it is full', async ({
  page,
}, testInfo) => {
  const id = testInfo.testId.slice(0, 8) + testInfo.project.name.slice(0, 3);
  const courseTitle = `Playwright Basics ${id} ${Date.now()}`;

  // Instructor creates a published course with one seat.
  await register(page, { name: 'Ivy Instructor', email: uniqueEmail('ivy', id), role: 'instructor' });
  await expect(page.getByRole('heading', { name: 'Teaching' })).toBeVisible();
  await page.getByRole('link', { name: 'New course' }).click();
  await page.getByLabel('Title').fill(courseTitle);
  await page.getByLabel('Description').fill('Browser testing from first principles.');
  await page.getByLabel('Capacity (optional)').fill('1');
  await page.getByLabel('Visibility').selectOption('published');
  await page.getByRole('button', { name: 'Create course' }).click();
  await expect(page.getByRole('heading', { name: 'Edit course' })).toBeVisible();
  await expect(page.getByText('No students have enrolled yet.')).toBeVisible();
  await signOut(page);

  // First student finds it through search and enrolls.
  await register(page, { name: 'Sam Student', email: uniqueEmail('sam', id), role: 'student' });
  await page.getByRole('link', { name: 'Catalog', exact: true }).click();
  await page.getByLabel('Search courses').fill(courseTitle);
  await page.getByRole('button', { name: 'Search' }).click();
  await page.getByRole('link', { name: courseTitle }).click();
  await expect(page.getByText('1 of 1 seats left')).toBeVisible();
  await page.getByRole('button', { name: 'Enroll' }).click();
  await expect(page.getByText('You are enrolled in this course.')).toBeVisible();
  await page.getByRole('link', { name: 'My courses' }).click();
  await expect(page.getByRole('link', { name: courseTitle })).toBeVisible();

  // Sessions survive a reload (cookie-based).
  await page.reload();
  await expect(page.getByTestId('current-user')).toContainText('Sam Student');
  await signOut(page);

  // Second student sees the course is full.
  await register(page, { name: 'Pat Pupil', email: uniqueEmail('pat', id), role: 'student' });
  await page.goto('/');
  await page.getByLabel('Search courses').fill(courseTitle);
  await page.getByRole('button', { name: 'Search' }).click();
  await page.getByRole('link', { name: courseTitle }).click();
  await expect(page.getByRole('button', { name: 'Course full' })).toBeDisabled();
});

test('instructor sees the roster and can unpublish a course', async ({ page }, testInfo) => {
  const id = testInfo.testId.slice(0, 8) + testInfo.project.name.slice(0, 3);
  const courseTitle = `Roster Course ${id} ${Date.now()}`;
  const instructorEmail = uniqueEmail('ian', id);

  await register(page, { name: 'Ian Instructor', email: instructorEmail, role: 'instructor' });
  await page.getByRole('link', { name: 'New course' }).click();
  await page.getByLabel('Title').fill(courseTitle);
  await page.getByLabel('Visibility').selectOption('published');
  await page.getByRole('button', { name: 'Create course' }).click();
  await expect(page.getByRole('heading', { name: 'Edit course' })).toBeVisible();
  await signOut(page);

  await register(page, { name: 'Rita Reader', email: uniqueEmail('rita', id), role: 'student' });
  await page.goto('/');
  await page.getByLabel('Search courses').fill(courseTitle);
  await page.getByRole('button', { name: 'Search' }).click();
  await page.getByRole('link', { name: courseTitle }).click();
  await page.getByRole('button', { name: 'Enroll' }).click();
  await expect(page.getByText('You are enrolled in this course.')).toBeVisible();
  await signOut(page);

  await page.goto('/login');
  await page.getByLabel('Email').fill(instructorEmail);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Teaching' })).toBeVisible();
  const row = page.getByRole('row').filter({ hasText: courseTitle });
  await expect(row).toContainText('1 enrolled');
  await row.getByRole('link', { name: 'Edit' }).click();
  await expect(page.getByText('Rita Reader')).toBeVisible();

  await page.getByLabel('Visibility').selectOption('draft');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByText('Changes saved.')).toBeVisible();
  await signOut(page);

  // Drafts disappear from the public catalog.
  await page.getByLabel('Search courses').fill(courseTitle);
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText(`No courses match “${courseTitle}”.`)).toBeVisible();
});

test('access control and error messages in the browser', async ({ page }, testInfo) => {
  const id = testInfo.testId.slice(0, 8) + testInfo.project.name.slice(0, 3);

  // Anonymous visitors are sent to sign in.
  await page.goto('/teaching');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();

  // Wrong password shows a generic message.
  await page.getByLabel('Email').fill(uniqueEmail('ghost', id));
  await page.getByLabel('Password').fill('not-the-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toHaveText('Invalid email or password');

  // Short passwords are rejected before submission.
  await page.goto('/register');
  await page.getByLabel('Full name').fill('Short Pw');
  await page.getByLabel('Email').fill(uniqueEmail('short', id));
  await page.getByLabel('Password').fill('short');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Password must be at least 10 characters')).toBeVisible();

  // Students cannot reach instructor pages, and the API refuses them too.
  await register(page, { name: 'Stu Dent', email: uniqueEmail('stu', id), role: 'student' });
  await page.goto('/teaching/new');
  await expect(page.getByRole('heading', { name: 'Not available' })).toBeVisible();
  const status = await page.evaluate(async () => {
    const res = await fetch('/api/courses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Sneaky' }),
    });
    return res.status;
  });
  expect(status).toBe(403);

  // The session cookie is not readable from JavaScript.
  expect(await page.evaluate(() => document.cookie)).not.toContain('lms_session');
});

test('layout works without horizontal scrolling', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Course catalog' })).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
});
