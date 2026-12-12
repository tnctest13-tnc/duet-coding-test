/**
 * The test database URL. Tests wipe this database, so we refuse to run
 * against anything whose name does not end in "_test".
 */
export function testDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error(
      'TEST_DATABASE_URL is not set. Point it at a disposable PostgreSQL 16 database ' +
        'whose name ends in "_test" (see README "Running the tests").',
    );
  }
  const dbName = new URL(url).pathname.replace(/^\//, '');
  if (!dbName.endsWith('_test')) {
    throw new Error(`Refusing to run tests against database "${dbName}": name must end in "_test".`);
  }
  return url;
}
