import { Router } from 'express';
import { respond } from '../http';
import type { Services } from '../services';

export function progressRouter(progress: Services['progress']): Router {
  const router = Router();
  router.get('/', respond(() => progress.get()));
  return router;
}
