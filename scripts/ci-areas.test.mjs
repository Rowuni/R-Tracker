import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALL, checksFor, isFullRun, RULES, toOutputs } from './ci-areas.mjs';

const NOTHING = { lint: false, extension: false, unit: [], e2e: [], desktop: false };
const LINUX = ['ubuntu-latest'];
const checks = (...files) => checksFor(files, () => true);

describe('checksFor', () => {
  it('ne lance rien pour la documentation', () => {
    expect(checks('README.md', 'docs/en/tri.png', 'LICENSE', '.github/ISSUE_TEMPLATE/bug.yml', '.github/workflows/release.yml')).toEqual(NOTHING);
  });

  it('skills : rien pour un texte, ESLint pour un script', () => {
    expect(checks('.claude/skills/rtracker-visuel/SKILL.md')).toEqual(NOTHING);
    expect(checks('.claude/skills/rtracker-visuel/captures.mjs')).toEqual({ ...NOTHING, lint: true });
  });

  it('interface : parcours et application de bureau, tests unitaires sur un seul système', () => {
    expect(checks('src/pages/about-page.tsx')).toEqual({ lint: true, extension: false, unit: LINUX, e2e: 'all', desktop: true });
  });

  it('serveur : tests unitaires sur les trois systèmes', () => {
    expect(checks('server/repos/searches-repo.ts')).toEqual({ ...ALL, extension: false });
  });

  it('extension : ses règles et ses parcours seulement', () => {
    expect(checks('extension/src/offer.ts')).toEqual({ lint: true, extension: true, unit: LINUX, e2e: ['e2e/extension.spec.ts', 'e2e/release.spec.ts'], desktop: false });
  });

  it('application de bureau : aucun parcours dans le navigateur', () => {
    expect(checks('desktop/window.ts')).toEqual({ ...ALL, extension: false, e2e: [] });
    expect(checks('e2e/desktop/desktop.spec.ts')).toEqual({ ...NOTHING, lint: true, desktop: true });
  });

  it('parcours modifié : lui seul ; supprimé : les tests unitaires, qui vérifient les règles', () => {
    expect(checks('e2e/app.spec.ts')).toEqual({ ...NOTHING, lint: true, e2e: ['e2e/app.spec.ts'] });
    expect(checksFor(['e2e/app.spec.ts'], () => false)).toEqual({ ...NOTHING, lint: true, unit: LINUX });
  });

  it('réunit les zones, sans doublon', () => {
    expect(checks('README.md', 'e2e/release.spec.ts', 'extension/static/popup.css', 'e2e/app.spec.ts').e2e)
      .toEqual(['e2e/app.spec.ts', 'e2e/extension.spec.ts', 'e2e/release.spec.ts']);
    expect(checks('src/App.tsx', 'e2e/app.spec.ts').e2e).toBe('all');
    expect(checks('server/app.ts', 'src/App.tsx').unit).toEqual(ALL.unit);
  });

  it.each(['package.json', 'package-lock.json', '.nvmrc', 'tsconfig.json', '.github/workflows/ci.yml', 'scripts/ci-areas.mjs', 'nouveau/fichier.ts', 'e2e/$(id).spec.ts'])(
    'lance tout pour %s', (file) => expect(checks('README.md', file)).toEqual(ALL));

  it('lance tout quand la liste est vide', () => expect(checks()).toEqual(ALL));
});

describe('isFullRun', () => {
  it('ne limite que les pull requests hors de main', () => {
    expect(isFullRun({ GITHUB_EVENT_NAME: 'pull_request', GITHUB_BASE_REF: 'development' })).toBe(false);
    expect(isFullRun({ GITHUB_EVENT_NAME: 'pull_request', GITHUB_BASE_REF: 'main' })).toBe(true);
    expect(isFullRun({ GITHUB_EVENT_NAME: 'push', GITHUB_BASE_REF: '' })).toBe(true);
  });
});

describe('toOutputs', () => {
  it('donne des valeurs lisibles par le workflow', () => {
    expect(toOutputs(ALL)).toBe('lint=true\nextension=true\nunit=["ubuntu-latest","windows-latest","macos-latest"]\ne2e=true\ne2e-specs=\ndesktop=true\n');
    expect(toOutputs({ ...NOTHING, e2e: ['e2e/app.spec.ts', 'e2e/release.spec.ts'] }))
      .toBe('lint=false\nextension=false\nunit=[]\ne2e=true\ne2e-specs=e2e/app.spec.ts e2e/release.spec.ts\ndesktop=false\n');
    expect(toOutputs(NOTHING)).toContain('e2e=false\n');
  });
});

describe('règles', () => {
  const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);

  it('correspondent toutes à un fichier du dépôt', () => {
    const unused = RULES.filter(([pattern]) => !tracked.some((file) => pattern.test(file))).map(([pattern]) => String(pattern));
    expect(unused).toEqual([]);
  });

  it('nomment des parcours qui existent', () => {
    const specs = RULES.flatMap(([, needs]) => (Array.isArray(needs.e2e) ? needs.e2e : []));
    expect(specs.filter((spec) => !existsSync(spec))).toEqual([]);
  });
});
