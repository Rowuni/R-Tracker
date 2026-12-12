import type { Express } from 'express';
import request from 'supertest';
import { CLIENT_HEADER } from '../shared/http';

/** Client HTTP de test qui s'annonce comme l'interface de l'application. */
export function apiClient(app: Express) {
  return request.agent(app).set(CLIENT_HEADER, '1');
}
