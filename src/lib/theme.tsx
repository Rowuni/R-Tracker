import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { t } from '@/lib/i18n';

export type ThemePreference = 'system' | 'light' | 'dark';

export const PALETTES = [
  'ardoise', 'foret', 'ocean', 'lagon', 'indigo', 'amethyste', 'framboise', 'corail', 'ambre', 'graphite',
  'nuit', 'sauge', 'olive', 'ciel', 'lavande', 'fuchsia', 'rose', 'bordeaux', 'soleil', 'cacao',
] as const;
export type Palette = (typeof PALETTES)[number];

export interface PaletteMeta {
  label: string;
  swatch: { light: string; dark: string };
}

/** Aperçu seulement ; les valeurs complètes sont dans index.css. */
export const PALETTE_META: Readonly<Record<Palette, PaletteMeta>> = {
  ardoise: { label: t('Ardoise'), swatch: { light: '#3b4a5e', dark: '#a3b3c7' } },
  foret: { label: t('Forêt'), swatch: { light: '#1f7a57', dark: '#3fa77c' } },
  ocean: { label: t('Océan'), swatch: { light: '#1d64d8', dark: '#4c8dfa' } },
  lagon: { label: t('Lagon'), swatch: { light: '#0e7480', dark: '#2fb3bf' } },
  indigo: { label: t('Indigo'), swatch: { light: '#4338ca', dark: '#8b91f7' } },
  amethyste: { label: t('Améthyste'), swatch: { light: '#7344d6', dark: '#9d7cf2' } },
  framboise: { label: t('Framboise'), swatch: { light: '#c02a5f', dark: '#ec6593' } },
  corail: { label: t('Corail'), swatch: { light: '#c0392b', dark: '#f27a6e' } },
  ambre: { label: t('Ambre'), swatch: { light: '#a14a08', dark: '#f0953a' } },
  graphite: { label: t('Graphite'), swatch: { light: '#18181b', dark: '#e4e4e7' } },
  nuit: { label: t('Nuit'), swatch: { light: '#1e3a6e', dark: '#7f9fd6' } },
  sauge: { label: t('Sauge'), swatch: { light: '#4f6b55', dark: '#a9c4ab' } },
  olive: { label: t('Olive'), swatch: { light: '#626318', dark: '#bfc058' } },
  ciel: { label: t('Ciel'), swatch: { light: '#0369a1', dark: '#38bdf8' } },
  lavande: { label: t('Lavande'), swatch: { light: '#6660a8', dark: '#c4b5fd' } },
  fuchsia: { label: t('Fuchsia'), swatch: { light: '#a21caf', dark: '#e879f9' } },
  rose: { label: t('Rose'), swatch: { light: '#a84f6e', dark: '#f3aec4' } },
  bordeaux: { label: t('Bordeaux'), swatch: { light: '#7d1d3a', dark: '#cf6480' } },
  soleil: { label: t('Soleil'), swatch: { light: '#856200', dark: '#facc15' } },
  cacao: { label: t('Cacao'), swatch: { light: '#74462a', dark: '#c99a76' } },
};

const THEME_KEY = 'r-tracker:theme';
const PALETTE_KEY = 'r-tracker:palette';

interface ThemeContextValue {
  preference: ThemePreference;
  resolved: 'light' | 'dark';
  setPreference: (value: ThemePreference) => void;
  palette: Palette;
  setPalette: (value: Palette) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStored<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const value = localStorage.getItem(key);
    return allowed.find((a) => a === value) ?? fallback;
  } catch {
    return fallback;
  }
}

function store(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // stockage indisponible
  }
}

function systemPrefersDark(): boolean {
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

/** Évite d'animer chaque élément au changement de thème. */
function withoutTransitions(apply: () => void): void {
  const root = document.documentElement;
  root.classList.add('theme-switching');
  apply();
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('theme-switching')));
}

/** Couleur du fond annoncée à l'application de bureau, qui y assortit les boutons de la fenêtre. */
function announceBackground(): void {
  const color = getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim();
  if (color === '') return;
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta === null) {
    meta = document.createElement('meta');
    meta.name = 'theme-color';
    document.head.append(meta);
  }
  meta.content = color;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>(() => readStored(THEME_KEY, ['light', 'dark', 'system'], 'system'));
  const [palette, setPaletteState] = useState<Palette>(() => readStored(PALETTE_KEY, PALETTES, 'ardoise'));
  const [systemDark, setSystemDark] = useState(systemPrefersDark);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const resolved = preference === 'system' ? (systemDark ? 'dark' : 'light') : preference;

  useEffect(() => {
    const root = document.documentElement;
    if (root.classList.contains('dark') !== (resolved === 'dark') || root.dataset.palette !== palette) {
      withoutTransitions(() => {
        root.classList.toggle('dark', resolved === 'dark');
        root.dataset.palette = palette;
      });
    }
    announceBackground();
  }, [resolved, palette]);

  const setPreference = (value: ThemePreference) => {
    setPreferenceState(value);
    store(THEME_KEY, value);
  };
  const setPalette = (value: Palette) => {
    setPaletteState(value);
    store(PALETTE_KEY, value);
  };
  return <ThemeContext.Provider value={{ preference, resolved, setPreference, palette, setPalette }}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme doit être utilisé dans <ThemeProvider>');
  return ctx;
}
