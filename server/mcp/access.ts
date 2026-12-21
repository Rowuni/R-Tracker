// Ce que l'IA connectée peut modifier. Lecture seule tant que la personne n'a pas autorisé les
// modifications : un texte piégé dans une offre ne doit pas pouvoir changer le suivi.
import { z } from 'zod';
import type { SettingsRepo } from '../repos/settings-repo';

/** Réglage propre à l'ordinateur : une sauvegarde restaurée ne peut pas l'activer. */
const WRITE_KEY = 'mcpWrite';

export const mcpWriteAllowed = (settings: SettingsRepo): boolean => settings.local(WRITE_KEY, z.boolean(), false);

export function setMcpWrite(settings: SettingsRepo, allowed: boolean): void {
  settings.setLocal(WRITE_KEY, allowed);
}
