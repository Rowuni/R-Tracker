import { test as base, expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { CLIENT_HEADER } from '../shared/http';
import { DEFAULT_COLUMNS } from '../shared/pipeline';
import { DEFAULT_PROFILE, type SearchProfile } from '../shared/profile';
import { DEFAULT_SETTINGS } from '../shared/schema';

/** `request` s'annonce comme l'interface ; la page, elle, n'a aucun en-tête ajouté par le test. */
export const test = base.extend({
  request: async ({ playwright, baseURL }, use) => {
    const context = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { [CLIENT_HEADER]: '1' } });
    await use(context);
    await context.dispose();
  },
});

/** Repart d'une application neuve : aucune candidature, colonnes et profil d'origine. */
export async function resetData(request: APIRequestContext): Promise<void> {
  const empty = {
    version: 2, exportedAt: new Date().toISOString(), applications: [], events: [],
    columns: DEFAULT_COLUMNS, profile: DEFAULT_PROFILE, settings: DEFAULT_SETTINGS,
  };
  const res = await request.post('/api/backup/restore', { data: empty });
  expect(res.ok(), await res.text()).toBeTruthy();
}

export async function createApplication(request: APIRequestContext, data: Record<string, unknown>): Promise<string> {
  const res = await request.post('/api/applications', { data });
  expect(res.ok()).toBeTruthy();
  return (await res.json()).data.id as string;
}

export async function setProfile(request: APIRequestContext, changes: Partial<SearchProfile>): Promise<void> {
  const res = await request.put('/api/profile', { data: { ...DEFAULT_PROFILE, ...changes } });
  expect(res.ok()).toBeTruthy();
}

export async function statusOf(request: APIRequestContext, id: string): Promise<string> {
  return (await (await request.get(`/api/applications/${id}`)).json()).data.status as string;
}

/** Colonne du pipeline. */
export function column(page: Page, label: string): Locator {
  return page.getByRole('region', { name: label, exact: true });
}
