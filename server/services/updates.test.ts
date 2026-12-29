import { describe, expect, it } from 'vitest';
import { openDatabase } from '../db';
import { createSettingsRepo } from '../repos/settings-repo';
import { repositorySlug } from '../version';
import { createUpdateChecker, isNewer, parseVersion } from './updates';

describe('numéros de version', () => {
  it('compare les versions publiées, préfixe « v » compris', () => {
    expect(parseVersion('v2.10.0')).toEqual([2, 10, 0]);
    expect(parseVersion('2.1.0-beta')).toBeNull();
    expect(isNewer('v2.10.0', '2.9.3')).toBe(true);
    expect(isNewer('2.0.0', '2.0.0')).toBe(false);
    expect(isNewer('1.9.9', '2.0.0')).toBe(false);
    expect(isNewer('nightly', '2.0.0')).toBe(false);
  });

  it('propose à une version expérimentale la version publiée qui la remplace, pas celle d’avant', () => {
    expect(isNewer('3.1.1', '3.1.1-beta.4')).toBe(true);
    expect(isNewer('3.2.0', '3.1.1-beta.4')).toBe(true);
    expect(isNewer('3.1.0', '3.1.1-beta.4')).toBe(false);
  });

  it('retrouve le dépôt GitHub depuis package.json', () => {
    expect(repositorySlug('git+https://github.com/exemple/r-tracker.git')).toBe('exemple/r-tracker');
    expect(repositorySlug('git@github.com:exemple/stage.git')).toBe('exemple/stage');
    expect(repositorySlug('https://gitlab.com/exemple/stage')).toBeNull();
  });
});

describe('vérification des mises à jour', () => {
  function setup(responses: (() => Response)[], enabledByDefault = true) {
    let now = new Date('2026-12-09T10:00:00Z');
    let calls = 0;
    const checker = createUpdateChecker({
      settings: createSettingsRepo(openDatabase(':memory:')),
      current: '2.0.0',
      repo: 'exemple/stage',
      enabledByDefault,
      now: () => now,
      fetch: async () => {
        const next = responses[Math.min(calls++, responses.length - 1)]!;
        return next();
      },
    });
    return { checker, calls: () => calls, advance: (hours: number) => (now = new Date(now.getTime() + hours * 3_600_000)) };
  }
  const release = (tag: string) => () => new Response(JSON.stringify({ tag_name: tag, html_url: `https://github.com/exemple/stage/releases/tag/${tag}` }));

  it('ne demande qu’une fois par semaine', async () => {
    const { checker, calls, advance } = setup([release('v2.0.0'), release('v2.1.0')]);
    expect((await checker.check()).available).toBe(false);
    advance(6 * 24 + 23);
    await checker.check();
    expect(calls()).toBe(1);
    advance(1);
    const status = await checker.check();
    expect(calls()).toBe(2);
    expect(status).toMatchObject({ available: true, latest: { version: '2.1.0', publishedAt: null } });
  });

  it('ne demande rien si désactivé, sauf à la demande', async () => {
    const { checker, calls } = setup([release('v3.0.0')], false);
    await checker.check();
    expect(calls()).toBe(0);
    expect((await checker.check(true)).available).toBe(true);
  });

  it('reste discret sans version publiée ou sans réseau', async () => {
    const { checker, advance } = setup([
      () => new Response('{}', { status: 404 }),
      () => {
        throw new Error('hors ligne');
      },
    ]);
    expect(await checker.check()).toMatchObject({ latest: null, available: false, failed: false });
    advance(7 * 24);
    expect(await checker.check()).toMatchObject({ latest: null, available: false, failed: true });
  });
});

describe('réponse de GitHub', () => {
  it('ignore un lien qui ne mène pas à GitHub', async () => {
    const checker = createUpdateChecker({
      settings: createSettingsRepo(openDatabase(':memory:')),
      current: '2.0.0',
      repo: 'exemple/stage',
      enabledByDefault: true,
      now: () => new Date(),
      fetch: async () => new Response(JSON.stringify({ tag_name: 'v9.0.0', html_url: 'javascript:alert(1)' })),
    });
    expect(await checker.check()).toMatchObject({ latest: null, available: false, failed: true });
  });
});

describe('limite de l’API GitHub', () => {
  function setup(page: Partial<Response>) {
    const calls: string[] = [];
    const checker = createUpdateChecker({
      settings: createSettingsRepo(openDatabase(':memory:')),
      current: '2.0.0',
      repo: 'exemple/stage',
      enabledByDefault: true,
      now: () => new Date(),
      fetch: async (url) => {
        calls.push(String(url));
        if (String(url).startsWith('https://api.github.com/')) return new Response('{"message":"API rate limit exceeded"}', { status: 403 });
        return { ok: true, status: 200, ...page } as Response;
      },
    });
    return { checker, calls };
  }

  it('lit le numéro dans l’adresse de la page « dernière version »', async () => {
    const { checker, calls } = setup({ url: 'https://github.com/exemple/stage/releases/tag/v2.3.1' });
    expect(await checker.check()).toMatchObject({ available: true, failed: false, latest: { version: '2.3.1', url: 'https://github.com/exemple/stage/releases/tag/v2.3.1' } });
    expect(calls).toEqual(['https://api.github.com/repos/exemple/stage/releases/latest', 'https://github.com/exemple/stage/releases/latest']);
  });

  it('aucune version publiée : la page renvoie vers la liste, rien à signaler', async () => {
    const { checker } = setup({ url: 'https://github.com/exemple/stage/releases' });
    expect(await checker.check()).toMatchObject({ available: false, failed: false, latest: null });
  });
});
