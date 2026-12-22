import { z } from 'zod';
import { mapRows, type ColumnMapping, type ImportField, type RowResult } from '../../shared/import/mapping';
import type { Pipeline } from '../../shared/pipeline';

export const MAX_OFFERS_PER_CALL = 25;

const optionalText = (description: string) => z.string().optional().describe(description);

/** Volontairement souple : normalisé ensuite comme un import. */
export const offerInputSchema = z.object({
  company: z.string().min(1).describe('Nom usuel de l’entreprise'),
  position: optionalText('Intitulé exact de l’annonce'),
  url: optionalText('Adresse complète de l’annonce (https://…), vérifiée'),
  location: optionalText('Ville'),
  workMode: optionalText('onsite, hybrid ou remote'),
  source: optionalText('Site où l’annonce a été trouvée'),
  salary: optionalText('Rémunération telle qu’indiquée, avec l’unité'),
  duration: optionalText('Ex. 6 mois'),
  startDate: optionalText('AAAA-MM-JJ, seulement si l’annonce donne une date précise ; sinon à écrire dans les notes'),
  deadline: optionalText('Date limite pour postuler (AAAA-MM-JJ), seulement si l’annonce l’indique'),
  interest: z.number().min(1).max(5).optional().describe('Note d’intérêt de 1 à 5, par pas de 0,5'),
  tags: z.array(z.string()).optional().describe('2 à 5 mots-clés'),
  notes: optionalText('Missions, justification de la note, points à vérifier'),
});

const FIELDS = Object.keys(offerInputSchema.shape) as ImportField[];
const IDENTITY: ColumnMapping = Object.fromEntries(FIELDS.map((f) => [f, f]));

export function normalizeOffers(offers: readonly z.infer<typeof offerInputSchema>[], pipeline: Pipeline): RowResult[] {
  return mapRows(offers, IDENTITY, { pipeline, defaultStatus: pipeline.inbox.id });
}
