// Actions coûteuses ou qui interrompent R-Tracker : un programme qui les répète en boucle est freiné.
import type { RequestHandler } from 'express';
import { sendError } from './http';

const WINDOW_MS = 60_000;

/** Au plus `max` requêtes par minute sur la route, tous appelants confondus : il n'y a qu'une personne. */
export function rateLimit(max: number, now: () => number = Date.now): RequestHandler {
  let recent: number[] = [];
  return (_req, res, next) => {
    const time = now();
    recent = recent.filter((at) => time - at < WINDOW_MS);
    if (recent.length >= max) {
      res.setHeader('Retry-After', Math.ceil((recent[0] + WINDOW_MS - time) / 1000));
      sendError(res, 429, 'Trop de demandes en peu de temps : patientez une minute.');
      return;
    }
    recent.push(time);
    next();
  };
}
