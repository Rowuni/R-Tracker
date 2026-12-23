import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * xlsx vient du site de SheetJS : ni npm audit ni Dependabot ne le surveillent. L'archive d'une
 * version donnée ne doit jamais changer. En montant de version, reporter ici la nouvelle empreinte.
 */
const PINNED = {
  version: '0.20.3',
  integrity: 'sha512-oLDq3jw7AcLqKWH2AhCpVTZl8mf6X2YReP+Neh0SJUzV/BdZYjth94tG5toiMB1PPrYtxOCfaoUCkvtuH+3AJA==',
};

const read = (name) => JSON.parse(readFileSync(new URL(`../${name}`, import.meta.url), 'utf8'));

describe('paquet xlsx hors registre npm', () => {
  it('vient du site de SheetJS, avec l’empreinte attendue pour sa version', () => {
    const url = `https://cdn.sheetjs.com/xlsx-${PINNED.version}/xlsx-${PINNED.version}.tgz`;
    expect(read('package.json').dependencies.xlsx).toBe(url);
    expect(read('package-lock.json').packages['node_modules/xlsx']).toMatchObject({ version: PINNED.version, resolved: url, integrity: PINNED.integrity });
  });
});
