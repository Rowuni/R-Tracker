import { translator, type Language } from '../i18n';
import { IMPORT_FIELD_LABELS, type ImportField } from '../import/mapping';

/** En-têtes reconnus d'office par la page Importer. */
interface OutputColumn {
  field: ImportField;
  rule: string;
}

export const OFFER_COLUMNS: readonly OutputColumn[] = [
  { field: 'company', rule: 'obligatoire, nom usuel de l’entreprise' },
  { field: 'position', rule: 'intitulé exact de l’annonce' },
  { field: 'url', rule: 'adresse complète de l’annonce (https://…), pas une page de résultats' },
  { field: 'location', rule: 'ville' },
  { field: 'workMode', rule: '« Présentiel », « Hybride » ou « Télétravail »' },
  { field: 'source', rule: 'site où tu as trouvé l’annonce' },
  { field: 'salary', rule: 'telle qu’indiquée, avec l’unité (ex. 1 400 €/mois)' },
  { field: 'duration', rule: 'ex. 6 mois' },
  { field: 'startDate', rule: 'AAAA-MM-JJ ; si l’annonce dit « dès que possible » ou seulement un mois, laisse vide et écris-le dans « Notes »' },
  { field: 'deadline', rule: 'date limite pour postuler, AAAA-MM-JJ, seulement si l’annonce l’indique' },
  { field: 'interest', rule: 'nombre de 1 à 5 par pas de 0,5' },
  { field: 'tags', rule: '2 à 5 mots-clés séparés par des virgules' },
  { field: 'notes', rule: 'missions en une ou deux phrases, puis ce qui justifie la note et ce qu’il faut vérifier' },
];

export type OutputFormat = 'xlsx' | 'json';

/** `travel` : le trajet, estimé par l'IA, échappe à l'interdiction d'estimer. */
export function describeOutput(format: OutputFormat, lang: Language = 'fr', travel = false): string {
  const tr = translator(lang);
  const columnList = (name: (column: OutputColumn) => string) =>
    OFFER_COLUMNS.map((c) => tr('- {0} : {1}', name(c), tr(c.rule))).join('\n');
  const empty = travel
    ? tr('Une information absente de l’annonce reste vide : n’écris ni « N/A », ni « non précisé », ni une estimation (sauf celle du trajet, dans « Notes »).')
    : tr('Une information absente de l’annonce reste vide : n’écris ni « N/A », ni « non précisé », ni une estimation.');
  if (format === 'json') {
    return [
      tr('Réponds avec un seul bloc de code JSON : un tableau d’objets, un par offre, sans commentaire ni texte à l’intérieur du bloc.'),
      tr('Clés à utiliser :'),
      columnList((c) => `"${c.field}"`),
      empty,
    ].join('\n');
  }
  return [
    tr('Crée un fichier Excel (.xlsx) téléchargeable : une seule feuille, une offre par ligne, sans titre, cellule fusionnée ni ligne de total.'),
    tr('La première ligne contient exactement ces en-têtes :'),
    columnList((c) => tr(IMPORT_FIELD_LABELS[c.field])),
    empty,
    tr('Si tu ne peux pas créer de fichier, donne le même tableau dans un bloc de code JSON, avec ces en-têtes comme clés.'),
  ].join('\n');
}
