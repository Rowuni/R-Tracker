import { Router } from 'express';
import { columnCreateSchema, columnDeleteSchema, columnOrderSchema, columnPatchSchema, noAnswerSchema } from '../../shared/schema';
import { idOf, respond } from '../http';
import type { PipelineService } from '../services/pipeline-service';

export function pipelineRouter(service: PipelineService): Router {
  const router = Router();
  router.get('/columns', respond(() => service.list()));
  router.post('/columns', respond((req) => service.create(columnCreateSchema.parse(req.body)), 201));
  router.put('/columns/order', respond((req) => service.reorder(columnOrderSchema.parse(req.body).ids)));
  router.patch('/columns/:id', respond((req) => service.update(idOf(req), columnPatchSchema.parse(req.body))));
  router.post('/columns/:id/delete', respond((req) => service.remove(idOf(req), columnDeleteSchema.parse(req.body).moveTo)));
  router.post('/no-answer', respond((req) => service.classifyUnanswered(noAnswerSchema.parse(req.body).ids)));
  return router;
}
