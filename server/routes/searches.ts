import { Router } from 'express';
import { searchCreateSchema, searchDeleteSchema, searchPatchSchema } from '../../shared/searches';
import type { Desktop } from '../desktop';
import { idOf, respond } from '../http';
import type { SearchesService } from '../services/searches-service';

export function searchesRouter(service: SearchesService, desktop: Desktop): Router {
  const router = Router();
  router.get('/', respond(() => service.state()));
  router.post('/', respond((req) => service.create(searchCreateSchema.parse(req.body)), 201));
  router.patch('/:id', respond((req) => service.update(idOf(req), searchPatchSchema.parse(req.body))));
  router.post('/:id/activate', respond((req) => service.activate(idOf(req))));
  // Supprimer efface des candidatures : une copie de sécurité d'abord, si les sauvegardes automatiques sont actives.
  router.delete('/:id', respond((req) => {
    searchDeleteSchema.parse(req.body);
    desktop.autoBackup.snapshot();
    return service.remove(idOf(req));
  }));
  return router;
}
