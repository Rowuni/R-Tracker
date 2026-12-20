import { defineConfig } from '@playwright/test';

/** Application de bureau assemblée (npm run e2e:desktop) : chaque test lance Electron avec une base jetable. */
export default defineConfig({
  testDir: 'e2e/desktop',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list']],
  timeout: 60_000,
  use: { trace: 'retain-on-failure' },
});
