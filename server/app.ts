import { existsSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import express, { Router, type Express } from 'express';
import { createAuth, type Auth } from './auth';
import { mcpLaunch } from './config';
import { inertDesktop, type Desktop } from './desktop';
import { appClientOnly, appWindowOnly, authenticated, errorHandler, localhostOnly, notFoundApi, sameOriginOnly, securityHeaders, signIn } from './http';
import { rateLimit } from './rate-limit';
import { applicationsRouter } from './routes/applications';
import { assistantRouter } from './routes/assistant';
import { extensionRouter } from './routes/extension';
import { newsRouter } from './routes/news';
import { pipelineRouter } from './routes/pipeline';
import { progressRouter } from './routes/progress';
import { searchesRouter } from './routes/searches';
import { backupRouter, eventsRouter, profileRouter, settingsRouter, systemRouter } from './routes/system';
import { createServices, type Services, type ServicesOptions } from './services';
import { mountTrials } from './trials';

export interface AppOptions extends ServicesOptions {
  staticDir?: string;
  dbFile?: string;
  services?: Services;
  /** Jeton attendu de la fenêtre de l'application ; tiré au hasard sinon. */
  apiToken?: string;
  desktop?: (services: Services) => Desktop;
  /** Application de bureau : un navigateur n'obtient ni l'interface ni de session. */
  windowOnly?: boolean;
}

/** Tout ce qui lit ou modifie un suivi : la vraie base, ou une base d'essai. */
function dataRoutes(services: Services, desktop: Desktop, auth: Auth, dbFile: string): Router {
  const router = Router();
  router.use('/applications', applicationsRouter(services.applications));
  router.use('/events', eventsRouter(services.events, services.applications));
  router.use('/settings', settingsRouter(services.settings));
  router.use('/pipeline', pipelineRouter(services.pipeline));
  router.use('/profile', profileRouter(services.profile));
  router.use('/searches', searchesRouter(services.searches, desktop));
  router.use('/assistant', assistantRouter(services, mcpLaunch(dbFile)));
  router.use('/news', newsRouter(services.news));
  router.use('/progress', progressRouter(services.progress));
  router.use('/backup', backupRouter(services.backup, services.settings, desktop));
  router.use('/system', systemRouter(desktop, services, auth));
  return router;
}

export function createApp(options: AppOptions): Express {
  const { db, staticDir, now, dbFile = ':memory:' } = options;
  const services = options.services ?? createServices({ db, now });
  const desktop = options.desktop?.(services) ?? inertDesktop(services, dbFile);

  const auth = createAuth({ settings: services.settings, appToken: options.apiToken, now: services.now, browsers: !options.windowOnly });

  const app = express();
  app.locals.apiToken = auth.appToken;
  app.disable('x-powered-by');
  app.use(localhostOnly);
  app.use(securityHeaders);

  // L'extension a sa propre entrée, limitée à l'ajout d'offres.
  app.use('/api/extension', extensionRouter(services, auth, desktop));
  app.use('/api', sameOriginOnly);
  app.get('/api/health', (req, res) => {
    // Défi d'un second lancement, avant qu'il n'ouvre un lien (server/start.ts).
    const { nonce } = req.query;
    const proof = typeof nonce === 'string' && nonce.length <= 100 ? auth.proof(nonce) : undefined;
    res.json({ success: true, data: { status: 'ok', ...(proof && { proof }) } });
  });
  app.use('/api', appClientOnly);
  app.post('/api/session', rateLimit(30), express.json({ limit: '1kb' }), signIn(auth));
  app.use('/api', authenticated(auth));
  // Seuls l'import et la restauration reçoivent de gros volumes.
  app.use(['/api/applications/bulk', '/api/backup/restore'], express.json({ limit: '20mb' }));
  app.use('/api', express.json({ limit: '1mb' }));
  // Restauration et remise à zéro font une copie de sécurité ; les autres agissent hors de la base.
  app.post(['/api/backup/restore', '/api/backup/reset'], rateLimit(120));
  for (const path of ['/api/system/quit', '/api/system/uninstall', '/api/system/updates/install', '/api/system/updates/check', '/api/system/experimental/find', '/api/system/experimental/install', '/api/system/experimental/leave']) {
    app.post(path, rateLimit(30));
  }
  mountTrials(app, { auth, now, mount: (trial, inert, trialAuth) => dataRoutes(trial, inert, trialAuth, dbFile) });
  app.use('/api', dataRoutes(services, desktop, auth, dbFile));
  app.use('/api', notFoundApi);

  if (options.windowOnly) app.use(appWindowOnly(auth, () => services.settings.get().language));

  if (staticDir && existsSync(join(staticDir, 'index.html'))) {
    // assets/ est haché, donc immuable ; le reste est revalidé à chaque fois.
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
      // Fichier d'une ancienne version : 404, pas index.html.
      if (req.method !== 'GET' || req.path.startsWith('/assets/')) return next();
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(join(staticDir, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
