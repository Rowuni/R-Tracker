import express, { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { findDuplicates } from '../../shared/duplicates';
import { CLIENT_HEADER } from '../../shared/http';
import { localizeColumn } from '../../shared/i18n';
import { createPipeline } from '../../shared/pipeline';
import { offerUrlKey } from '../../shared/text';
import type { Auth } from '../auth';
import type { Desktop } from '../desktop';
import { RuleError } from '../errors';
import { appClientOnly, clientHeader, respond, sendData, sendError } from '../http';
import { normalizeOffers, offerInputSchema } from '../mcp/offers';
import type { Services } from '../services';
import { VERSION } from '../version';

const EXTENSION_ORIGIN = 'Ajoutée depuis le navigateur';
const LAST_SEEN_KEY = 'extensionLastSeen';

const EXTENSION_ORIGIN_RE = /^(?:chrome|moz|safari-web)-extension:\/\/[\w.@{}-]+$/i;

/** Seules les extensions passent : une page web ne peut pas usurper leur origine. */
const extensionOnly: RequestHandler = (req, res, next) => {
  const { origin } = req.headers;
  if (origin !== undefined && !EXTENSION_ORIGIN_RE.test(origin)) {
    sendError(res, 403, 'Requête refusée : origine non autorisée');
    return;
  }
  if (origin !== undefined) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Headers', `Content-Type, ${CLIENT_HEADER}`);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST');
    res.setHeader('Vary', 'Origin');
  }
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  appClientOnly(req, res, next);
};

/** L'origine ne dit pas quelle extension appelle : seul le code d'appairage le prouve. */
function paired(auth: Auth): RequestHandler {
  return (req, res, next) => {
    if (!auth.isExtension(clientHeader(req))) {
      sendError(res, 401, 'Extension non appairée : copiez le code affiché dans R-Tracker, Paramètres › Extension de navigateur.');
      return;
    }
    next();
  };
}

const lookupSchema = z.object({
  company: z.string().max(200).default(''),
  position: z.string().max(300).default(''),
  location: z.string().max(500).default(''),
  url: z.string().max(2000).default(''),
});

const offerSchema = z.object({ offer: offerInputSchema });

const appliedSchema = z.object({ id: z.string().min(1).max(100) });

const openSchema = z.object({ page: z.enum(['pipeline', 'tri']), app: z.string().min(1).max(100).optional() });

const trackedSchema = z.object({ urls: z.array(z.string().max(2000)).max(500) });

/** API volontairement limitée : ni lecture des notes et contacts, ni suppression. */
export function extensionRouter(services: Services, auth: Auth, desktop: Desktop): Router {
  const router = Router();
  router.use(extensionOnly, paired(auth));
  router.use(express.json({ limit: '200kb' }));

  const seen = () => services.settings.setLocal(LAST_SEEN_KEY, services.now().toISOString());
  const language = () => services.settings.get().language;
  const pipeline = (lang = language()) => createPipeline(services.pipeline.list().map((c) => localizeColumn(c, lang)));

  router.get('/status', respond(() => {
    seen();
    const lang = language();
    return { app: 'r-tracker', version: VERSION, language: lang, inbox: pipeline(lang).inbox.label };
  }));

  // Application de bureau : sa fenêtre s'ouvre ; un onglet du navigateur n'y aurait pas accès.
  router.post('/open', respond((req) => {
    const { page, app } = openSchema.parse(req.body);
    return { opened: desktop.show(app === undefined ? `/${page}` : `/${page}?app=${encodeURIComponent(app)}`) };
  }));

  router.post('/lookup', respond((req) => {
    const draft = lookupSchema.parse(req.body);
    const columns = pipeline();
    const matches = findDuplicates(draft, services.applications.list()).map(({ application, reason }) => ({
      id: application.id,
      company: application.company,
      position: application.position,
      status: columns.get(application.status).label,
      reason,
      canApply: columns.phaseOf(application.status) === 'prospect',
    }));
    return { matches };
  }));

  router.post('/tracked', respond((req) => {
    const { urls } = trackedSchema.parse(req.body);
    const columns = pipeline();
    const byKey = new Map(services.applications.list().map((a) => [offerUrlKey(a.url), a] as const).filter(([key]) => key !== ''));
    const tracked = [...new Set(urls)].flatMap((url) => {
      const application = byKey.get(offerUrlKey(url));
      return application
        ? [{ url, id: application.id, company: application.company, status: columns.get(application.status).label }]
        : [];
    });
    return { tracked };
  }));

  router.post('/applied', respond((req) => {
    seen();
    const { id } = appliedSchema.parse(req.body);
    const { status } = services.applications.markApplied(id);
    return { id, status: pipeline().get(status).label };
  }));

  // Écrites pour être collées dans un formulaire : c'est la seule donnée du suivi que l'extension lit.
  router.get('/answers', respond(() => ({ answers: services.answers.list() })));

  router.post('/offers', (req, res) => {
    seen();
    const { offer } = offerSchema.parse(req.body);
    const [row] = normalizeOffers([offer], services.pipeline.current());
    if (!row?.data) throw new RuleError('Offre invalide : vérifiez l’entreprise et le lien de l’annonce.');
    const { created, duplicates } = services.applications.addOffers([row.data], EXTENSION_ORIGIN);
    sendData(res, { created: created[0] ?? null, duplicate: duplicates.length > 0 }, created.length > 0 ? 201 : 200);
  });

  return router;
}

export function extensionLastSeen(services: Services): string | null {
  return services.settings.local(LAST_SEEN_KEY, z.string(), null as string | null);
}
