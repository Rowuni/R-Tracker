import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { defineConfig } from '@playwright/test';

const PORT = 3199;

/**
 * Tests E2E sur la version compilée, avec une base jetable (aucune donnée réelle touchée) et un faux Claude Code.
 * Sous Windows, Microsoft Edge est utilisé : pas de navigateur à télécharger. Ailleurs : npx playwright install chromium.
 */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: process.platform === 'win32' ? 'msedge' : undefined,
    locale: 'fr-FR',
    viewport: { width: 1440, height: 900 },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npx vite build --logLevel error && node scripts/build-extension.mjs && node --disable-warning=ExperimentalWarning --import tsx server/index.ts',
    url: `http://localhost:${PORT}/api/health`,
    env: {
      PORT: String(PORT),
      STAGE_DB: join(tmpdir(), 'r-tracker-e2e', 'e2e.db'),
      STAGE_CLAUDE_BIN: resolve('test', 'fake-claude.mjs'),
      // Pas de vraies notifications pendant les tests.
      STAGE_NOTIFICATIONS: 'off',
    },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
