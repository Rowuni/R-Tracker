import express, { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { findDuplicates } from '../../shared/duplicates';
import { CLIENT_HEADER } from '../../shared/http';
import { localizeColumn } from '../../shared/i18n';
import { createPipeline } from '../../shared/pipeline';
import { offerUrlKey } from '../../shared/text';
import { RuleError } from '../errors';
import { appClientOnly, respond, sendData, sendError } from '../http';
import { normalizeOffers, offerInputSchema } from '../mcp/offers';
import type { Services } from '../services';
import { VERSION } from '../version';

/** Titre de l'événement de création : traduit à l'affichage comme les autres. */
const EXTENSION_ORIGIN = 'Ajoutée depuis le navigateur';
const LAST_SEEN_KEY = 'extensionLastSeen';

const EXTENSION_ORIGIN_RE = /^(?:chrome|moz|safari-web)-extension:\/\/[\w.@{}-]+$/i;

/**
 * Seule l'extension (ou un outil local sans en-tête Origin) passe : une page web ne peut ni usurper l'origine
 * d'une extension, ni ajouter l'en-tête de l'application sans y être autorisée par CORS, que l'on n'accorde
 * qu'aux extensions.
 */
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

const lookupSchema = z.object({
  company: z.string().max(200).default(''),
  position: z.string().max(300).default(''),
  url: z.string().max(2000).default(''),
});

const offerSchema = z.object({ offer: offerInputSchema });

const appliedSchema = z.object({ id: z.string().min(1).max(100) });

/** Liens d'une page de résultats (LinkedIn, Indeed…) ; plafonnés pour une page très longue. */
const trackedSchema = z.object({ urls: z.array(z.string().max(2000)).max(500) });

/**
 * API de l'extension « Ajouter à R-Tracker » : savoir si l'application tourne, repérer les offres déjà
 * suivies, ajouter une offre à trier, et passer une offre repérée à « Postulée ». Rien d'autre : ni lecture
 * des notes, ni autre modification, ni suppression.
 */
export function extensionRouter(services: Services): Router {
  const router = Router();
  router.use(extensionOnly);
  router.use(express.json({ limit: '200kb' }));

  const seen = () => services.settings.setLocal(LAST_SEEN_KEY, services.now().toISOString());
  const language = () => services.settings.get().language;
  /** Colonnes dans la langue de l'utilisateur : leurs libellés s'affichent dans l'extension. */
  const pipeline = (lang = language()) => createPipeline(services.pipeline.list().map((c) => localizeColumn(c, lang)));

  router.get('/status', respond(() => {
    seen();
    const lang = language();
    return { app: 'r-tracker', version: VERSION, language: lang, inbox: pipeline(lang).inbox.label };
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

  // Après avoir postulé sur le site : l'offre repérée avance d'elle-même, sans ouvrir l'application.
  router.post('/applied', respond((req) => {
    seen();
    const { id } = appliedSchema.parse(req.body);
    const { status } = services.applications.markApplied(id);
    return { id, status: pipeline().get(status).label };
  }));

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

/** Dernière utilisation de l'extension, pour les paramètres. */
export function extensionLastSeen(services: Services): string | null {
  return services.settings.local(LAST_SEEN_KEY, z.string(), null as string | null);
}
