import { existsSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import express, { type Express } from 'express';
import { createSearchRunner, type SearchRunner } from './agent/search-runner';
import { mcpLaunch } from './config';
import { inertDesktop, type Desktop } from './desktop';
import { appClientOnly, errorHandler, localhostOnly, notFoundApi, sameOriginOnly, securityHeaders } from './http';
import { applicationsRouter } from './routes/applications';
import { assistantRouter } from './routes/assistant';
import { extensionRouter } from './routes/extension';
import { pipelineRouter } from './routes/pipeline';
import { searchesRouter } from './routes/searches';
import { backupRouter, eventsRouter, profileRouter, settingsRouter, systemRouter } from './routes/system';
import { createServices, type Services, type ServicesOptions } from './services';

export interface AppOptions extends ServicesOptions {
  /** Dossier du frontend compilé (dist/) servi en production. */
  staticDir?: string;
  /** Fichier de la base, transmis au serveur MCP. */
  dbFile?: string;
  runner?: SearchRunner;
  /** Services déjà créés (le serveur les partage avec ses tâches régulières). */
  services?: Services;
  /** Sauvegardes automatiques, notifications… ; par défaut inertes. */
  desktop?: (services: Services) => Desktop;
}

/** Lance les recherches avec un serveur MCP limité à la lecture du profil et à l'ajout d'offres. */
export function createAppRunner(dbFile: string): SearchRunner {
  const launch = mcpLaunch(dbFile);
  return createSearchRunner({
    mcp: dbFile === ':memory:' ? null : { ...launch, args: [...launch.args, '--search-only'] },
  });
}

export function createApp(options: AppOptions): Express {
  const { db, staticDir, now, dbFile = ':memory:', runner = createAppRunner(dbFile) } = options;
  const services = options.services ?? createServices({ db, now });
  const desktop = options.desktop?.(services) ?? inertDesktop(services, dbFile);

  const app = express();
  app.disable('x-powered-by');
  app.use(localhostOnly);
  app.use(securityHeaders);

  // L'extension de navigateur a sa propre porte d'entrée, limitée à l'ajout d'offres : voir extensionRouter.
  app.use('/api/extension', extensionRouter(services));
  app.use('/api', sameOriginOnly);
  app.get('/api/health', (_req, res) => {
    res.json({ success: true, data: { status: 'ok' } });
  });
  app.use('/api', appClientOnly);
  // Seuls l'import en masse et la restauration d'une sauvegarde reçoivent de gros volumes.
  app.use(['/api/applications/bulk', '/api/backup/restore'], express.json({ limit: '20mb' }));
  app.use('/api', express.json({ limit: '1mb' }));
  app.use('/api/applications', applicationsRouter(services.applications));
  app.use('/api/events', eventsRouter(services.events, services.applications));
  app.use('/api/settings', settingsRouter(services.settings));
  app.use('/api/pipeline', pipelineRouter(services.pipeline));
  app.use('/api/profile', profileRouter(services.profile));
  app.use('/api/searches', searchesRouter(services.searches, desktop));
  app.use('/api/assistant', assistantRouter({ services, runner, mcp: mcpLaunch(dbFile), desktop }));
  app.use('/api/backup', backupRouter(services.backup, services.settings, desktop));
  app.use('/api/system', systemRouter(desktop, services));
  app.use('/api', notFoundApi);

  if (staticDir && existsSync(join(staticDir, 'index.html'))) {
    // Les fichiers de assets/ portent un hachage de leur contenu : ils ne changent jamais. Le reste, dont
    // index.html qui pointe vers eux, est revalidé à chaque fois pour qu'une mise à jour soit vue tout de suite.
    const assets = resolve(staticDir, 'assets') + sep;
    app.use(
      express.static(staticDir, {
        index: 'index.html',
        setHeaders: (res, path) => {
          const hashed = path.startsWith(assets);
          res.setHeader('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache');
        },
      }),
    );
    app.use((req, res, next) => {
      // Un fichier de assets/ absent (onglet resté sur une version précédente) : 404, et non la page à sa place.
      if (req.method !== 'GET' || req.path.startsWith('/assets/')) return next();
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(join(staticDir, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
