import { test as base, expect, type APIRequestContext, type Locator, type Page } from '@playwright/test';
import { CLIENT_HEADER } from '../shared/http';
import { NEWS } from '../shared/news';
import { DEFAULT_COLUMNS } from '../shared/pipeline';
import { DEFAULT_PROFILE, type SearchProfile } from '../shared/profile';
import { DEFAULT_SETTINGS } from '../shared/schema';
import { E2E_TOKEN } from './token';

export const test = base.extend({
  // Comme après le lien à usage unique : la page a son jeton de session.
  context: async ({ context }, use) => {
    await context.addInitScript((token) => localStorage.setItem('r-tracker:session', token), E2E_TOKEN);
    await use(context);
  },
  request: async ({ playwright, baseURL }, use) => {
    const context = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { [CLIENT_HEADER]: E2E_TOKEN } });
    await use(context);
    await context.dispose();
  },
});

export async function resetData(request: APIRequestContext): Promise<void> {
  const empty = {
    version: 2, exportedAt: new Date().toISOString(), applications: [], events: [], debriefs: [], contacts: [], answers: [],
    columns: DEFAULT_COLUMNS, profile: DEFAULT_PROFILE, settings: DEFAULT_SETTINGS,
  };
  const res = await request.post('/api/backup/restore', { data: empty });
  expect(res.ok(), await res.text()).toBeTruthy();
  // La base des tests peut dater d'une version précédente.
  const seen = await request.post('/api/news/seen', { data: { ids: NEWS.map((item) => item.id) } });
  expect(seen.ok()).toBeTruthy();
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

export function column(page: Page, label: string): Locator {
  return page.getByRole('region', { name: label, exact: true });
}
