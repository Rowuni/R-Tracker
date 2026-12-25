import { Router } from 'express';
import { cvContentSchema } from '../../shared/cv/model';
import { respond } from '../http';
import type { CvRepo } from '../repos/cv-repo';

export function cvRouter(cv: CvRepo, now: () => Date): Router {
  const router = Router();
  router.get('/', respond(() => cv.get()));
  router.put('/', respond((req) => cv.set({ ...cvContentSchema.parse(req.body), importedAt: now().toISOString() })));
  router.delete('/', respond(() => cv.set(null)));
  return router;
}
