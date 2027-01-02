import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { MAX_CVS, cvInputSchema, cvPatchSchema, type BackupCv, type StoredCv } from '../../shared/cv/model';
import { NotFoundError, RuleError } from '../errors';
import { idOf, respond } from '../http';
import type { CvRepo } from '../repos/cv-repo';

const notFound = () => new NotFoundError('CV introuvable');
const withoutPreview = ({ preview: _preview, ...cv }: BackupCv): StoredCv => cv;

export function cvsRouter(cvs: CvRepo, now: () => Date): Router {
  const router = Router();
  const read = (body: unknown, id: string, dismissed: string[] = []): BackupCv => ({ ...cvInputSchema.parse(body), id, importedAt: now().toISOString(), dismissed });
  const find = (id: string): StoredCv => {
    const cv = cvs.find(id);
    if (cv === null) throw notFound();
    return cv;
  };

  router.get('/', respond(() => cvs.list()));
  router.get('/:id/preview', respond((req) => {
    const preview = cvs.preview(idOf(req));
    if (preview === null) throw notFound();
    return preview;
  }));
  router.post('/', respond((req) => {
    const cv = read(req.body, randomUUID());
    if (cvs.count() >= MAX_CVS) throw new RuleError('Vous avez déjà {0} CV : supprimez-en un pour en ajouter un autre.', MAX_CVS);
    cvs.insert(cv);
    return withoutPreview(cv);
  }, 201));
  router.put('/:id', respond((req) => {
    // Une nouvelle version du même CV : les remarques ignorées le restent.
    const cv = read(req.body, idOf(req), find(idOf(req)).dismissed);
    cvs.update(cv);
    return withoutPreview(cv);
  }));
  router.patch('/:id', respond((req) => {
    const { dismissed } = cvPatchSchema.parse(req.body);
    if (!cvs.dismiss(idOf(req), dismissed)) throw notFound();
    return find(idOf(req));
  }));
  router.delete('/:id', respond((req) => {
    if (!cvs.delete(idOf(req))) throw notFound();
    return { deleted: true };
  }));
  return router;
}
