import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EN, englishOf, localizeColumn, translate } from './i18n';
import { IMPORT_FIELD_LABELS } from './import/mapping';
import { DEFAULT_COLUMNS, GROUP_LABELS, LEGACY_COLUMNS, PHASE_META, SUGGESTED_COLUMNS, TONE_LABELS } from './pipeline';
import { COMPANY_TYPE_LABELS, CONTRACT_LABELS, CRITERION_LABELS, IMPORTANCE_LABELS } from './profile';
import { PROMPTS } from './prompts';
import { EVENT_TYPE_LABELS } from './schema';
import { WORK_MODE_LABELS } from './work';

const ROOT = resolve(import.meta.dirname, '..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.test\./.test(name) ? [path] : [];
  });
}

const unescape = (s: string) => s.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\'/g, "'").replace(/\\\\/g, '\\');
const STRING = String.raw`'((?:[^'\\\n]|\\.)*)'`;

function matches(text: string, pattern: string): string[] {
  return [...text.matchAll(new RegExp(pattern, 'g'))].flatMap((m) => m.slice(1).filter((g) => g !== undefined).map(unescape));
}

/** Toutes les clés que l'application peut demander au dictionnaire. */
function requiredKeys(): Set<string> {
  const keys = new Set<string>();
  const add = (...values: string[]) => values.filter((v) => v.trim() !== '').forEach((v) => keys.add(v));

  for (const file of sourceFiles(join(ROOT, 'src'))) {
    const text = readFileSync(file, 'utf8');
    add(...matches(text, String.raw`\b(?:t|tx|tl)\(\s*${STRING}`));
    // pluralize(n, 'candidature'[, 'candidatures'])
    add(...matches(text, String.raw`pluralize\([^,]+,\s*${STRING}(?:,\s*${STRING})?\)`));
  }
  // Prompts : textes passés à tr() ou à lines(tr, …), et constantes de texte.
  for (const file of sourceFiles(join(ROOT, 'shared', 'prompts'))) {
    const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    add(...matches(text, String.raw`\btr\(\s*${STRING}`));
    add(...matches(text, STRING).filter((s) => /\p{L}{2,}[\s’]+\p{L}/u.test(s) && !s.startsWith('Prompt inconnu')));
  }
  for (const file of sourceFiles(join(ROOT, 'shared'))) {
    // tr('…'), et les phrases traduites à l'affichage ({ key: '…', args }, voir Text).
    add(...matches(readFileSync(file, 'utf8'), String.raw`\b(?:tr\(|key:)\s*${STRING}`));
  }
  for (const file of sourceFiles(join(ROOT, 'server'))) {
    const text = readFileSync(file, 'utf8');
    add(...matches(text, String.raw`new (?:RuleError|NotFoundError)\(\s*${STRING}`));
    // Notifications : textes passés au traducteur (t ou tr). Les données d'exemple ont leur propre dictionnaire.
    if (!/demo/.test(file)) add(...matches(text, String.raw`\b(?:t|tr)\(\s*${STRING}`));
  }
  for (const file of ['schema.ts', 'profile.ts', 'pipeline.ts'].map((f) => join(ROOT, 'shared', f))) {
    add(...matches(readFileSync(file, 'utf8'), String.raw`(?:\.(?:min|max|regex|refine|url|email)\([^'\n]*|message:\s*)${STRING}`));
  }

  const labelSets = [WORK_MODE_LABELS, EVENT_TYPE_LABELS, IMPORT_FIELD_LABELS, GROUP_LABELS, TONE_LABELS, CONTRACT_LABELS,
    COMPANY_TYPE_LABELS, CRITERION_LABELS, IMPORTANCE_LABELS];
  for (const set of labelSets) add(...Object.values<string>(set));
  for (const meta of Object.values(PHASE_META)) add(meta.label, meta.hint);
  for (const column of [...DEFAULT_COLUMNS, ...SUGGESTED_COLUMNS, ...LEGACY_COLUMNS]) add(column.label, column.description);
  for (const prompt of PROMPTS) add(prompt.title, prompt.description);
  // Titres d'événements écrits par le serveur.
  add('Candidature ajoutée', 'Importée', 'Ajoutée par une IA', 'Ajoutée depuis le navigateur');
  return keys;
}

const placeholders = (s: string) => [...s.matchAll(/\{(\d+)\}/g)].map((m) => m[1]).sort().join(',');

describe('traduction anglaise', () => {
  const keys = requiredKeys();

  it('couvre tous les textes de l’interface, des prompts et des libellés partagés', () => {
    const missing = [...keys].filter((key) => !Object.hasOwn(EN, key)).sort();
    expect(missing).toEqual([]);
  });

  it('garde les mêmes emplacements {0}, {1}… que le français', () => {
    const broken = Object.entries(EN).filter(([fr, en]) => placeholders(fr) !== placeholders(en)).map(([fr]) => fr);
    expect(broken).toEqual([]);
  });

  it('remplace les emplacements et retombe sur le français pour un texte inconnu', () => {
    expect(translate('fr', 'Semaine du {0} au {1}', '3 mars', '9 mars')).toBe('Semaine du 3 mars au 9 mars');
    expect(translate('en', 'Semaine du {0} au {1}', '3 Mar', '9 Mar')).toBe('Week of 3 Mar to 9 Mar');
    expect(translate('en', 'Texte inconnu {0}', 1)).toBe('Texte inconnu 1');
    expect(translate('en', '{0}{1}', 'a', false)).toBe('a');
  });

  it('laisse tels quels les noms qui ressemblent à des propriétés d’objet (colonne « constructor »)', () => {
    for (const name of ['constructor', 'toString', 'valueOf', '__proto__', 'hasOwnProperty']) {
      expect(translate('en', name)).toBe(name);
      expect(englishOf(name)).toBe(name);
    }
    expect(localizeColumn({ label: 'toString', description: 'constructor' }, 'en')).toEqual({ label: 'toString', description: 'constructor' });
  });
});
