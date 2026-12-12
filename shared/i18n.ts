import { EN } from './i18n-en';

/**
 * Traductions partagées par l'interface et le serveur. Le texte français sert de clé :
 * une phrase absente du dictionnaire reste simplement en français.
 */
export const LANGUAGES = ['fr', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];

export type TextArg = string | number | boolean | null | undefined;

/** Phrase traduite au moment de l'afficher : le modèle français (la clé) et les valeurs à y placer. */
export interface Text {
  key: string;
  args: (string | number)[];
}

/**
 * Traduction anglaise d'un texte, ou le texte lui-même. Seules les clés propres au dictionnaire comptent :
 * un nom de colonne comme « constructor » ou « toString » ne doit pas tomber sur une propriété d'objet.
 */
export function englishOf(key: string): string {
  return Object.hasOwn(EN, key) ? EN[key]! : key;
}

/** Texte dans la langue voulue ; {0}, {1}… sont remplacés par les arguments (false, null, undefined : rien). */
export function translate(lang: Language, key: string, ...args: TextArg[]): string {
  const text = lang === 'fr' ? key : englishOf(key);
  if (args.length === 0) return text;
  return text.replace(/\{(\d+)\}/g, (_, i: string) => {
    const value = args[Number(i)];
    return value === null || value === undefined || value === false ? '' : String(value);
  });
}

/** Traducteur lié à une langue, pour les modules qui produisent beaucoup de texte (prompts). */
export function translator(lang: Language = 'fr') {
  return (key: string, ...args: TextArg[]) => translate(lang, key, ...args);
}

/** Colonne de l'utilisateur : ses libellés par défaut suivent la langue, ses noms personnalisés restent tels quels. */
export function localizeColumn<C extends { label: string; description: string }>(column: C, lang: Language): C {
  return lang === 'fr' ? column : { ...column, label: translate(lang, column.label), description: translate(lang, column.description) };
}

export { EN };
