import { useSyncExternalStore } from 'react';
import { DEFAULT_DATE_FORMAT, isDateFormat, type DateFormat } from '@shared/dates';
import { t } from '@/lib/i18n';

/** Format de saisie des dates, propre à ce navigateur comme la langue et le thème. */
const STORAGE_KEY = 'r-tracker:date-format';

/** Le modèle de chaque format, dans la langue de l'interface (AAAA/MM/JJ, YYYY/MM/DD…). */
export const DATE_FORMAT_PATTERNS: Record<DateFormat, string> = {
  ymd: t('AAAA/MM/JJ'),
  dmy: t('JJ/MM/AAAA'),
  mdy: t('MM/JJ/AAAA'),
};

function read(): DateFormat {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return isDateFormat(stored) ? stored : DEFAULT_DATE_FORMAT;
  } catch {
    return DEFAULT_DATE_FORMAT;
  }
}

let current: DateFormat = typeof localStorage === 'undefined' ? DEFAULT_DATE_FORMAT : read();
const listeners = new Set<() => void>();

function setDateFormat(format: DateFormat): void {
  current = format;
  try {
    localStorage.setItem(STORAGE_KEY, format);
  } catch {
    // stockage indisponible : le choix vaut pour cette session
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Changé dans un autre onglet : celui-ci suit.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY) return;
    current = read();
    listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** Le format choisi, et de quoi le changer : tous les champs de date ouverts suivent aussitôt. */
export function useDateFormat(): [DateFormat, (format: DateFormat) => void] {
  return [useSyncExternalStore(subscribe, () => current), setDateFormat];
}
