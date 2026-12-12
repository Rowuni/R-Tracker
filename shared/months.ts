/** Noms des mois en français et en anglais, sans accents, avec leurs abréviations courantes ; janvier d'abord. */
const MONTHS: readonly (readonly string[])[] = [
  ['janvier', 'janv', 'january', 'jan'], ['fevrier', 'fevr', 'fev', 'february', 'feb'], ['mars', 'march', 'mar'],
  ['avril', 'avr', 'april', 'apr'], ['mai', 'may'], ['juin', 'june', 'jun'], ['juillet', 'juil', 'july', 'jul'],
  ['aout', 'august', 'aug'], ['septembre', 'sept', 'september', 'sep'], ['octobre', 'oct', 'october'],
  ['novembre', 'nov', 'november'], ['decembre', 'dec', 'december'],
];

/** Mois (0 à 11) d'un nom en minuscules sans accents ; -1 s'il n'en est pas un. */
export const monthIndex = (name: string): number => MONTHS.findIndex((names) => names.includes(name));
