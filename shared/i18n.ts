import { EN } from './i18n-en';

/** Le texte français sert de clé ; absent du dictionnaire, il reste en français. */
export const LANGUAGES = ['fr', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

export type TextArg = string | number | boolean | null | undefined;

export interface Text {
  key: string;
  args: (string | number)[];
}

/** hasOwn : une colonne nommée « constructor » ne doit pas lire une propriété d'objet. */
export function englishOf(key: string): string {
  return Object.hasOwn(EN, key) ? EN[key]! : key;
}

export function translate(lang: Language, key: string, ...args: TextArg[]): string {
  const text = lang === 'fr' ? key : englishOf(key);
  if (args.length === 0) return text;
  return text.replace(/\{(\d+)\}/g, (_, i: string) => {
    const value = args[Number(i)];
    return value === null || value === undefined || value === false ? '' : String(value);
  });
}

export function translator(lang: Language = 'fr') {
  return (key: string, ...args: TextArg[]) => translate(lang, key, ...args);
}

export function localizeColumn<C extends { label: string; description: string }>(column: C, lang: Language): C {
  return lang === 'fr' ? column : { ...column, label: translate(lang, column.label), description: translate(lang, column.description) };
}

export { EN };
