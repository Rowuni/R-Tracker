import { Router } from 'express';
import type { ZodType } from 'zod';
import { answerInputSchema, contactInputSchema, debriefCreateSchema, debriefInputSchema } from '../../shared/schema';
import { idOf, respond } from '../http';
import type { AnswersService, ContactsService, DebriefsService } from '../services/notebook-service';

interface Records<C, U, R> {
  list(): unknown;
  create(input: C): R;
  update(id: string, input: U): R;
  remove(id: string): void;
}

function recordsRouter<C, U, R>(service: Records<C, U, R>, create: ZodType<C>, update: ZodType<U>): Router {
  const router = Router();
  router.get('/', respond(() => service.list()));
  router.post('/', respond((req) => service.create(create.parse(req.body)), 201));
  router.put('/:id', respond((req) => service.update(idOf(req), update.parse(req.body))));
  router.delete('/:id', respond((req) => {
    service.remove(idOf(req));
    return { deleted: true };
  }));
  return router;
}

export const debriefsRouter = (service: DebriefsService): Router => recordsRouter(service, debriefCreateSchema, debriefInputSchema);

export const answersRouter = (service: AnswersService): Router => recordsRouter(service, answerInputSchema, answerInputSchema);

export function contactsRouter(service: ContactsService): Router {
  const router = recordsRouter(service, contactInputSchema, contactInputSchema);
  router.post('/import', respond(() => service.importFromApplications()));
  return router;
}
