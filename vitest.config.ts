import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@shared': fileURLToPath(new URL('./shared', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    // Les machines de la CI sont lentes : cinq secondes ne suffisent pas toujours à rejouer toutes les migrations.
    testTimeout: 20_000,
    include: ['shared/**/*.test.ts', 'server/**/*.test.ts', 'desktop/**/*.test.ts', 'src/**/*.test.ts', 'extension/**/*.test.ts', 'scripts/**/*.test.mjs'],
    coverage: {
      provider: 'v8',
      include: ['shared/**/*.ts', 'server/**/*.ts', 'desktop/**/*.ts', 'src/lib/spreadsheet.ts', 'src/lib/session.ts', 'src/lib/workbook-reader.ts', 'src/lib/filters.ts', 'src/lib/chart.ts', 'src/lib/triage.ts', 'src/lib/ai-links.ts', 'src/lib/dialogs.ts', 'src/lib/tour-position.ts', 'src/lib/tour-guard.ts', 'src/lib/wrap-text.ts', 'extension/src/offer.ts', 'src/game/{companies,quests,questions,save,address,console,bug-report}.ts', 'src/game/core/{keys,voxel,plain,bitmap,shot,mesh-data,model,colliders,nav,footing,see-through,drive,pool}.ts', 'src/game/world/{layout,terrain,roads,surfaces}.ts', 'src/game/models/showcase.ts'],
      exclude: ['**/*.test.ts', 'server/index.ts', 'server/mcp/index.ts', 'desktop/main.ts', 'desktop/cleanup-main.ts'],
      thresholds: { lines: 80, functions: 80, branches: 75, statements: 80 },
    },
  },
});
