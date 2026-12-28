import { describe, expect, it, vi } from 'vitest';
import { openDatabase } from '../db';
import { createSettingsRepo } from '../repos/settings-repo';
import { createExperimental, tagPrefix } from './experimental';

const CODE = 'raisin-pont-42';

function setup(tags: { tag_name: string; draft?: boolean }[] | Response, current = '3.1.0') {
  const urls: string[] = [];
  const experimental = createExperimental({
    settings: createSettingsRepo(openDatabase(':memory:')), current, repo: 'exemple/stage', installable: true,
    fetch: async (url) => { urls.push(String(url)); return tags instanceof Response ? tags : new Response(JSON.stringify(tags)); },
  });
  return { experimental, urls };
}

describe('versions expérimentales', () => {
  it('tire l’étiquette du code sans le montrer, en ignorant la casse et les espaces autour', () => {
    expect(tagPrefix(CODE)).toMatch(/^beta-[0-9a-f]{16}-$/);
    expect(tagPrefix(CODE)).not.toContain('raisin');
    expect(tagPrefix(' Raisin-Pont-42 ')).toBe(tagPrefix(CODE));
    expect(tagPrefix('autre')).not.toBe(tagPrefix(CODE));
  });

  it('trouve la plus récente de ce code, jamais celle d’un autre ni un brouillon', async () => {
    const prefix = tagPrefix(CODE);
    const { experimental, urls } = setup([
      { tag_name: `${tagPrefix('autre')}3.1.1-beta.9` }, { tag_name: `${prefix}3.1.1-beta.8`, draft: true },
      { tag_name: `${prefix}3.1.1-beta.7` }, { tag_name: 'v3.1.0' }, { tag_name: `${prefix}3.1.1-beta.2` },
    ]);
    await expect(experimental.find(CODE)).resolves.toEqual({ version: '3.1.1-beta.7', tag: `${prefix}3.1.1-beta.7`, code: CODE });
    expect(urls).toEqual(['https://api.github.com/repos/exemple/stage/releases?per_page=100']);
  });

  it('refuse un code inconnu, un code absent et une panne de réseau, chacun avec sa raison', async () => {
    const { experimental, urls } = setup([{ tag_name: 'v3.1.0' }]);
    await expect(experimental.find('inconnu')).rejects.toThrow('Aucune version ne correspond à ce code.');
    await expect(experimental.find()).rejects.toThrow('Tapez le code reçu.');
    expect(urls).toHaveLength(1);
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(setup(new Response('', { status: 403 })).experimental.find(CODE)).rejects.toThrow('Impossible de vérifier');
    logged.mockRestore();
  });

  it('retient le code pour chercher la suivante, puis l’oublie', async () => {
    const { experimental } = setup([{ tag_name: `${tagPrefix(CODE)}3.1.1-beta.7` }], '3.1.1-beta.4');
    experimental.remember(CODE);
    expect(experimental.status()).toEqual({ available: true, current: '3.1.1-beta.4', active: true, remembered: true });
    await expect(experimental.find()).resolves.toMatchObject({ version: '3.1.1-beta.7' });
    experimental.forget();
    expect(experimental.status().remembered).toBe(false);
  });
});
