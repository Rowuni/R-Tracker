import type { Express } from 'express';
import request from 'supertest';
import { CLIENT_HEADER } from '../shared/http';

export function apiClient(app: Express) {
  return request.agent(app).set(CLIENT_HEADER, app.locals.apiToken as string);
}
