import { Fragment, createElement, type ReactNode } from 'react';
import { EN, LANGUAGES, englishOf, translate, type Language, type Text, type TextArg } from '@shared/i18n';

/** Langue fixée au chargement : t() peut servir dans des constantes de module. */

export { LANGUAGES, type Language };

export const LANGUAGE_META: Record<Language, { label: string; locale: string }> = {
  fr: { label: 'Français', locale: 'fr-FR' },
  en: { label: 'English', locale: 'en-GB' },
};

const STORAGE_KEY = 'r-tracker:lang';

function detect(): Language {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'fr' || stored === 'en') return stored;
  } catch {
    // stockage indisponible
  }
  if (typeof window === 'undefined') return 'fr'; // tests et outils hors navigateur
  const preferred = navigator.languages ?? [navigator.language];
  const first = preferred.find((l) => /^(fr|en)\b/i.test(l));
  return first?.toLowerCase().startsWith('en') ? 'en' : 'fr';
}

export const LANG: Language = detect();
export const LOCALE = LANGUAGE_META[LANG].locale;

if (typeof document !== 'undefined') document.documentElement.lang = LANG;

/** Recharge la page : les textes calculés au démarrage suivent. */
export function setLanguage(lang: Language): void {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // la langue détectée restera
  }
  window.location.reload();
}

function lookup(key: string): string {
  return LANG === 'fr' ? key : englishOf(key);
}

export function t(key: string, ...args: TextArg[]): string {
  return translate(LANG, key, ...args);
}

export function tx(key: string, ...args: ReactNode[]): ReactNode {
  const parts = lookup(key).split(/\{(\d+)\}/);
  return createElement(
    Fragment,
    null,
    ...parts.map((part, i) => (i % 2 === 0 ? part : createElement(Fragment, { key: i }, args[Number(part)]))),
  );
}

export function tl(label: string): string {
  return lookup(label);
}

export function tt({ key, args }: Text): string {
  return t(key, ...args.map((arg) => (typeof arg === 'string' ? tl(arg) : arg)));
}

export function plural(count: number, singular: string, pluralForm?: string): string {
  if (LANG === 'fr') return `${count} ${count > 1 ? (pluralForm ?? `${singular}s`) : singular}`;
  const one = lookup(singular);
  const many = pluralForm === undefined ? (Object.hasOwn(EN, `${singular}s`) ? EN[`${singular}s`]! : `${one}s`) : lookup(pluralForm);
  return `${count} ${count === 1 ? one : many}`;
}

