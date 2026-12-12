import { LOCALE } from '@/lib/i18n';
import { IMPORT_FIELDS } from '@shared/import/mapping';
import { applicationFieldsSchema, type Application, type ApplicationData, type ApplicationPatch } from '@shared/schema';
import type { FormErrors } from '@/components/applications/application-form';

/** Extrait uniquement les champs éditables (sans id, dates techniques, événements). */
export function toApplicationData(app: ApplicationData): ApplicationData {
  return Object.fromEntries(IMPORT_FIELDS.map((field) => [field, app[field]])) as unknown as ApplicationData;
}

export function sameData(a: ApplicationData, b: ApplicationData): boolean {
  return JSON.stringify(toApplicationData(a)) === JSON.stringify(toApplicationData(b));
}

/** Champs de `next` qui diffèrent de `base` : seul ce patch est envoyé au serveur. */
export function diffData(next: ApplicationData, base: ApplicationData): ApplicationPatch {
  const patch: Record<string, unknown> = {};
  for (const field of IMPORT_FIELDS) {
    if (JSON.stringify(next[field]) !== JSON.stringify(base[field])) patch[field] = next[field];
  }
  return patch as ApplicationPatch;
}

export function validateApplication(data: ApplicationData): FormErrors {
  const result = applicationFieldsSchema.safeParse(data);
  if (result.success) return {};
  const errors: FormErrors = {};
  for (const issue of result.error.issues) {
    const key = issue.path[0] as keyof ApplicationData | undefined;
    if (key && !errors[key]) errors[key] = issue.message;
  }
  return errors;
}

const tagsByList = new WeakMap<readonly Application[], string[]>();
const NO_TAGS: string[] = [];

/** Étiquettes déjà utilisées, triées ; calculées une fois par version de la liste (appelé à chaque frappe dans la fiche). */
export function collectTags(apps: readonly Application[] | undefined): string[] {
  if (!apps) return NO_TAGS;
  let tags = tagsByList.get(apps);
  if (!tags) {
    tags = [...new Set(apps.flatMap((app) => app.tags))].sort((a, b) => a.localeCompare(b, LOCALE));
    tagsByList.set(apps, tags);
  }
  return tags;
}
