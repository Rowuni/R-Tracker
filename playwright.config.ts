import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { defineConfig } from '@playwright/test';
import { E2E_TOKEN } from './e2e/token';

const PORT = 3199;

/** Version compilée, base jetable et faux Claude Code. Sous Windows, Edge évite de télécharger un navigateur. */
export default defineConfig({
  testDir: 'e2e',
  // Application de bureau : playwright.desktop.config.ts.
  testIgnore: 'desktop/**',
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
      STAGE_NOTIFICATIONS: 'off',
      STAGE_API_TOKEN: E2E_TOKEN,
    },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
