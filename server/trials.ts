// Bases d'essai de la console du jeu : en mémoire, à part de la vraie base, une seule à la fois.
import { randomUUID } from 'node:crypto';
import { Router, type Express, type RequestHandler } from 'express';
import { z } from 'zod';
import { LANGUAGES } from '../shared/i18n';
import { TRIAL_HEADER, TRIAL_KINDS, type Trial } from '../shared/trials';
import type { Auth } from './auth';
import { openDatabase, type Db } from './db';
import { inertDesktop } from './desktop';
import { notFoundApi, respond, sendError } from './http';
import { rateLimit } from './rate-limit';
import { createServices } from './services';
import { trialBackup } from './trial-data';

const startSchema = z.object({ kind: z.enum(TRIAL_KINDS), language: z.enum(LANGUAGES) });

/** Ce qui agit hors de la base : dossier de sauvegarde, notifications, mises à jour, arrêt. */
const OUTSIDE = /^\/(?:backup\/auto|system|assistant\/mcp-access)(?:\/|$)/;
const insideOnly: RequestHandler = (req, res, next) => {
  if (req.method !== 'GET' && OUTSIDE.test(req.path)) sendError(res, 409, 'Indisponible avec une base d’essai. Revenez d’abord à vos données.');
  else next();
};

export interface TrialsOptions {
  auth: Auth;
  now?: () => Date;
  /** Les mêmes routes de données que la vraie base, sur d'autres services. */
  mount: (services: ReturnType<typeof createServices>, desktop: ReturnType<typeof inertDesktop>, auth: Auth) => Router;
}

export function mountTrials(app: Express, { auth, now = () => new Date(), mount }: TrialsOptions): void {
  let current: { trial: Trial; db: Db; router: Router } | null = null;
  const stop = () => {
    current?.db.close();
    current = null;
  };

  const routes = Router();
  routes.post('/', rateLimit(30), respond((req) => {
    const { kind, language } = startSchema.parse(req.body);
    const db = openDatabase(':memory:');
    const services = createServices({ db, now });
    const { applications } = services.backup.restore(trialBackup(kind, now(), language));
    // Seulement une fois la nouvelle prête : un échec laisse l'essai en cours intact.
    stop();
    const trial: Trial = { id: randomUUID(), kind, applications };
    current = { trial, db, router: Router().use(insideOnly, mount(services, inertDesktop(services), auth), notFoundApi) };
    return trial;
  }, 201));
  routes.delete('/', respond(() => {
    stop();
    return { stopped: true };
  }));
  app.use('/api/trials', routes);

  // Une requête d'essai ne doit jamais atteindre la vraie base, même si l'essai est terminé.
  app.use('/api', (req, res, next) => {
    const wanted = req.headers[TRIAL_HEADER];
    if (wanted === undefined) next();
    else if (current && wanted === current.trial.id) current.router(req, res, next);
    else sendError(res, 410, 'Cette base d’essai est fermée.');
  });
}
