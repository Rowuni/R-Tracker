import { useSyncExternalStore } from 'react';
import { DEFAULT_DATE_FORMAT, isDateFormat, type DateFormat } from '@shared/dates';
import { t } from '@/lib/i18n';

const STORAGE_KEY = 'r-tracker:date-format';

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
    // stockage indisponible
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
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

export function useDateFormat(): [DateFormat, (format: DateFormat) => void] {
  return [useSyncExternalStore(subscribe, () => current), setDateFormat];
}
