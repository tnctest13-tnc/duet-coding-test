import { existsSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// Local convenience: put TEST_DATABASE_URL in server/.env.test (git-ignored).
if (existsSync('.env.test')) process.loadEnvFile('.env.test');

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    globalSetup: ['test/global-setup.ts'],
    // Integration tests share one disposable database, so run files one at a time.
    fileParallelism: false,
    testTimeout: 15_000,
    hookTimeout: 30_000,
  },
});
