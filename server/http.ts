import type { ErrorRequestHandler, Request, RequestHandler, Response } from 'express';
import { ZodError, z } from 'zod';
import { CLIENT_HEADER } from '../shared/http';
import type { Auth } from './auth';
import { translate, type Language, type Text } from '../shared/i18n';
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

function param(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '');
}

export const idOf = (req: Request): string => param(req.params.id);

export function respond<T>(handle: (req: Request) => T | Promise<T>, status = 200): RequestHandler {
  return async (req, res) => {
    sendData(res, await handle(req), status);
  };
}

const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Protège contre le DNS rebinding. */
export const localhostOnly: RequestHandler = (req, res, next) => {
  const host = (req.headers.host ?? '').replace(/:\d+$/, '').toLowerCase();
  if (!LOCAL_HOSTNAMES.has(host)) {
    sendError(res, 403, 'Accès réservé à localhost');
    return;
  }
  next();
};

/** Sans cela, n'importe quelle page pourrait écrire via un formulaire vers localhost. */
export const sameOriginOnly: RequestHandler = (req, res, next) => {
  // Origine exacte : un autre serveur local, sur un autre port, n'est pas l'interface.
  const { origin, host } = req.headers;
  if (origin !== undefined && origin !== `http://${host}`) {
    sendError(res, 403, 'Requête refusée : origine non autorisée');
    return;
  }
  next();
};

export const appClientOnly: RequestHandler = (req, res, next) => {
  if (req.headers[CLIENT_HEADER] === undefined) {
    sendError(res, 403, `API réservée à l’application (en-tête ${CLIENT_HEADER} manquant)`);
    return;
  }
  next();
};

export const clientHeader = (req: Request): string | undefined => param(req.headers[CLIENT_HEADER]);

/** L'en-tête ci-dessus arrête les sites web ; ceci identifie l'appelant (autre compte, autre programme). */
export function authenticated(auth: Auth): RequestHandler {
  return (req, res, next) => {
    if (!auth.isApp(clientHeader(req))) {
      sendError(res, 401, 'Accès non autorisé : ouvrez R-Tracker depuis le lien affiché à son démarrage.');
      return;
    }
    next();
  };
}

/** Application de bureau : ses pages ne sont servies qu'à sa fenêtre, qui signe chaque requête. */
export function appWindowOnly(auth: Auth, language: () => Language): RequestHandler {
  return (req, res, next) => {
    if (auth.isApp(clientHeader(req))) return next();
    res.setHeader('Cache-Control', 'no-store');
    res.status(403).type('text/plain').send(translate(language(), 'R-Tracker s’utilise dans sa fenêtre : ouvrez-le depuis son icône.'));
  };
}

const signInSchema = z.object({ code: z.string().max(200) });

/**
 * La page échange le code de son lien contre un jeton qu'elle garde. Pas de cookie : le navigateur
 * l'enverrait à tous les serveurs de localhost, quel que soit leur port.
 */
export function signIn(auth: Auth): RequestHandler {
  return (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const parsed = signInSchema.safeParse(req.body);
    const token = parsed.success ? auth.signIn(parsed.data.code) : null;
    if (token === null) {
      sendError(res, 401, 'Ce lien a déjà servi ou a expiré : relancez R-Tracker pour en obtenir un nouveau.');
      return;
    }
    sendData(res, { token });
  };
}

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self' data:",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');

export const securityHeaders: RequestHandler = (_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY);
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()');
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
