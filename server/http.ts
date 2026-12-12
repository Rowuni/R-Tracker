import type { ErrorRequestHandler, Request, RequestHandler, Response } from 'express';
import { ZodError } from 'zod';
import { CLIENT_HEADER } from '../shared/http';
import type { Text } from '../shared/i18n';
import type { ApiResponse } from '../shared/schema';
import { HttpError } from './errors';

export function sendData<T>(res: Response, data: T, status = 200): void {
  const body: ApiResponse<T> = { success: true, data };
  res.status(status).json(body);
}

export function sendError(res: Response, status: number, message: string, details?: { path: string; message: string }[], text?: Text): void {
  const body: ApiResponse<never> = { success: false, error: { message, ...(text && { text }), ...(details && { details }) } };
  res.status(status).json(body);
}

/** Paramètre de route sous forme de chaîne (Express 5 peut typer en string | string[]). */
function param(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

/** Identifiant de la ressource visée par l'adresse (/:id). */
export const idOf = (req: Request): string => param(req.params.id);

/**
 * Route qui renvoie le résultat de `handle` dans l'enveloppe { success, data }. Une erreur, levée ou rejetée,
 * part vers errorHandler (Express 5 suit les promesses).
 */
export function respond<T>(handle: (req: Request) => T | Promise<T>, status = 200): RequestHandler {
  return async (req, res) => {
    sendData(res, await handle(req), status);
  };
}

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Protège contre le DNS rebinding : l'API n'accepte que des requêtes adressées à localhost. */
export const localhostOnly: RequestHandler = (req, res, next) => {
  const host = (req.headers.host ?? '').replace(/:\d+$/, '').toLowerCase();
  if (!LOCAL_HOSTNAMES.has(host)) {
    sendError(res, 403, 'Accès réservé à localhost');
    return;
  }
  next();
};

/**
 * Refuse les requêtes émises par un autre site ouvert dans le navigateur : sans cela, n'importe quelle page
 * pourrait modifier les données ou lancer une recherche via un simple formulaire vers localhost.
 */
export const sameOriginOnly: RequestHandler = (req, res, next) => {
  const { origin } = req.headers;
  if (origin !== undefined && !(URL.canParse(origin) && LOCAL_HOSTNAMES.has(new URL(origin).hostname))) {
    sendError(res, 403, 'Requête refusée : origine non autorisée');
    return;
  }
  next();
};

/** N'accepte que l'interface de l'application : voir CLIENT_HEADER. */
export const appClientOnly: RequestHandler = (req, res, next) => {
  if (req.headers[CLIENT_HEADER] === undefined) {
    sendError(res, 403, `API réservée à l’application (en-tête ${CLIENT_HEADER} manquant)`);
    return;
  }
  next();
};

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');

export const securityHeaders: RequestHandler = (_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  next();
};

export const notFoundApi: RequestHandler = (_req, res) => {
  sendError(res, 404, 'Route API introuvable');
};

interface BodyParserError {
  type?: string;
  status?: number;
}

export const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }));
    sendError(res, 400, 'Données invalides', details);
    return;
  }
  if (err instanceof HttpError) {
    sendError(res, err.status, err.message, undefined, err.text.args.length > 0 ? err.text : undefined);
    return;
  }
  const parserError = err as BodyParserError;
  if (parserError?.type === 'entity.parse.failed') {
    sendError(res, 400, 'Corps de requête JSON invalide');
    return;
  }
  if (parserError?.type === 'entity.too.large') {
    sendError(res, 413, 'Fichier trop volumineux');
    return;
  }
  if (parserError?.status && parserError.status >= 400 && parserError.status < 500) {
    sendError(res, parserError.status, 'Requête invalide');
    return;
  }
  console.error('[api] Erreur inattendue :', err);
  sendError(res, 500, 'Erreur interne du serveur');
};
