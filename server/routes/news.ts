import { Router } from 'express';
import { z } from 'zod';
import { NEWS, isNewsId, type NewsId } from '../../shared/news';
import { respond } from '../http';
import type { Services } from '../services';

const seenSchema = z.object({ ids: z.array(z.custom<NewsId>(isNewsId)).max(NEWS.length) });

export function newsRouter(news: Services['news']): Router {
  const router = Router();
  router.get('/', respond(() => news.pending()));
  router.post('/seen', respond((req) => news.markSeen(seenSchema.parse(req.body).ids)));
  return router;
}
