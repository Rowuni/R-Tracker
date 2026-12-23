import { Router } from 'express';
import {
  applicationCreateInputSchema,
  applicationPatchInputSchema,
  bulkCreateSchema,
  bulkDeleteSchema,
  bulkUpdateSchema,
  eventInputSchema,
} from '../../shared/schema';
import { idOf, respond } from '../http';
import type { ApplicationsService } from '../services/applications-service';

export function applicationsRouter(service: ApplicationsService): Router {
  const router = Router();
  router.get('/', respond(() => service.list()));
  router.post('/', respond((req) => service.create(applicationCreateInputSchema.parse(req.body)), 201));
  router.post('/bulk', respond((req) => {
    const { applications, skipDuplicates } = bulkCreateSchema.parse(req.body);
    return service.bulkCreate(applications, skipDuplicates);
  }, 201));
  router.post('/bulk-delete', respond((req) => ({ deleted: service.bulkDelete(bulkDeleteSchema.parse(req.body).ids) })));
  router.post('/bulk-update', respond((req) => {
    const { ids, patch } = bulkUpdateSchema.parse(req.body);
    return { updated: service.bulkUpdate(ids, patch) };
  }));
  router.get('/:id', respond((req) => service.get(idOf(req))));
  router.patch('/:id', respond((req) => service.update(idOf(req), applicationPatchInputSchema.parse(req.body))));
  router.delete('/:id', respond((req) => {
    service.remove(idOf(req));
    return { deleted: true };
  }));
  router.post('/:id/events', respond((req) => service.addEvent(idOf(req), eventInputSchema.parse(req.body)), 201));
  return router;
}
