#!/usr/bin/env node
// Choisit les vérifications de la CI d'après les fichiers modifiés par une pull request (job « changes » de ci.yml).
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const LINUX = ['ubuntu-latest'];
const EVERY_OS = ['ubuntu-latest', 'windows-latest', 'macos-latest'];
const EXTENSION_SPECS = ['e2e/extension.spec.ts', 'e2e/release.spec.ts'];

/**
 * lint : types et ESLint. extension : règles de Firefox. unit : systèmes des tests unitaires.
 * e2e : parcours dans le navigateur, 'all' ou une liste. desktop : parcours de l'application de bureau.
 * @typedef {{ lint: boolean, extension: boolean, unit: string[], e2e: 'all' | string[], desktop: boolean }} Checks
 */

/** @type {Checks} */
export const ALL = { lint: true, extension: true, unit: EVERY_OS, e2e: 'all', desktop: true };

/**
 * La première règle qui correspond l'emporte. Un fichier sans règle lance tout : package.json,
 * tsconfig.json, ci.yml, ce script… et tout nouveau dossier, tant qu'il n'a pas la sienne.
 * @type {[RegExp, Partial<Checks>][]}
 */
export const RULES = [
  // Un script de skill est vérifié par ESLint, comme le reste du code.
  [/^\.claude\/.*\.mjs$/, { lint: true }],
  // Rien à tester.
  [/^(docs|archive|\.claude|\.github\/ISSUE_TEMPLATE)\//, {}],
  [/^([^/]+\.md|LICENSE|\.editorconfig|\.gitignore)$/, {}],
  [/^\.github\/(dependabot\.yml|pull_request_template\.md|workflows\/(release|codeql)\.yml)$/, {}],

  // Le code. shared/ sert aussi à l'extension ; l'application de bureau embarque l'interface et le serveur.
  [/^shared\//, { lint: true, extension: true, unit: LINUX, e2e: 'all', desktop: true }],
  [/^server\//, { lint: true, unit: EVERY_OS, e2e: 'all', desktop: true }],
  [/^src\//, { lint: true, unit: LINUX, e2e: 'all', desktop: true }],
  // Le logo de public/ donne les icônes de l'extension.
  [/^public\//, { lint: true, extension: true, unit: LINUX, e2e: 'all', desktop: true }],
  [/^(index\.html|vite\.config\.ts)$/, { lint: true, e2e: 'all', desktop: true }],
  [/^extension\//, { lint: true, extension: true, unit: LINUX, e2e: EXTENSION_SPECS }],
  [/^desktop\//, { lint: true, unit: EVERY_OS, desktop: true }],

  // Les tests. Un parcours modifié est ajouté par checksFor.
  [/^e2e\/desktop\//, { lint: true, desktop: true }],
  [/^e2e\/[\w-]+\.spec\.ts$/, { lint: true }],
  [/^e2e\/(helpers|token)\.ts$/, { lint: true, e2e: 'all', desktop: true }],
  [/^test\//, { lint: true, unit: EVERY_OS, e2e: 'all' }],
  [/^playwright\.config\.ts$/, { lint: true, e2e: 'all' }],
  [/^playwright\.desktop\.config\.ts$/, { lint: true, desktop: true }],
  [/^vitest\.config\.ts$/, { lint: true, unit: EVERY_OS }],
  [/^eslint\.config\.js$/, { lint: true }],

  // Les outils.
  [/^scripts\/build-extension\.mjs$/, { lint: true, extension: true, e2e: EXTENSION_SPECS }],
  [/^(scripts\/build-desktop\.mjs|electron-builder\.yml)$/, { lint: true, desktop: true }],
  [/^scripts\/(icons|screenshots|smoke-release|publish-edge(\.test)?|xlsx-lock\.test)\.mjs$/, { lint: true, unit: LINUX }],
  [/^tools\/publish\//, { lint: true, extension: true }],
];

/**
 * @param {string[]} files chemins modifiés, relatifs au dépôt
 * @param {(path: string) => boolean} exists un parcours supprimé ne se lance pas
 * @returns {Checks}
 */
export function checksFor(files, exists = existsSync) {
  if (files.length === 0) return ALL;
  const needs = files.map((file) => {
    const rule = RULES.find(([pattern]) => pattern.test(file));
    if (!rule) return ALL;
    const isSpec = /^e2e\/[^/]+\.spec\.ts$/.test(file);
    if (!isSpec) return rule[1];
    // Supprimé ou renommé : les tests unitaires vérifient qu'aucune règle ne le nomme encore.
    return exists(file) ? { ...rule[1], e2e: [file] } : { ...rule[1], unit: LINUX };
  });
  return {
    lint: needs.some((n) => n.lint),
    extension: needs.some((n) => n.extension),
    unit: EVERY_OS.filter((os) => needs.some((n) => n.unit?.includes(os))),
    e2e: needs.some((n) => n.e2e === 'all') ? 'all' : [...new Set(needs.flatMap((n) => n.e2e ?? []))].sort(),
    desktop: needs.some((n) => n.desktop),
  };
}

/** Tout, sauf pour une pull request de travail : main et development sont toujours vérifiées en entier. */
export function isFullRun(env) {
  return env.GITHUB_EVENT_NAME !== 'pull_request' || env.GITHUB_BASE_REF === 'main';
}

/** Lignes de GITHUB_OUTPUT. e2e-specs vide : tous les parcours. */
export function toOutputs(checks) {
  const outputs = {
    lint: checks.lint,
    extension: checks.extension,
    unit: JSON.stringify(checks.unit),
    e2e: checks.e2e.length > 0,
    'e2e-specs': checks.e2e === 'all' ? '' : checks.e2e.join(' '),
    desktop: checks.desktop,
  };
  return Object.entries(outputs).map(([name, value]) => `${name}=${value}\n`).join('');
}

/** GitHub teste la fusion de la pull request : son premier parent est la branche visée. */
function changedFiles() {
  // Sans détection des renommages, l'ancien chemin compte aussi.
  const diff = execFileSync('git', ['diff', '--name-only', '--no-renames', '-z', 'HEAD^1', 'HEAD'], { encoding: 'utf8' });
  return diff.split('\0').filter(Boolean);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const outputs = toOutputs(isFullRun(process.env) ? ALL : checksFor(changedFiles()));
  console.info(outputs);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, outputs);
}
