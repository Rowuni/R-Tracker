import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';

type UrlChanges = Readonly<Record<string, string | null>>;

/** Sans abonnement à l'URL, pour ne pas redessiner la page appelante. */
export function useUrlUpdate(): (changes: UrlChanges, options?: { replace: boolean }) => void {
  const navigate = useNavigate();
  return useCallback((changes, options) => {
    const next = new URLSearchParams(window.location.search);
    for (const [key, value] of Object.entries(changes)) {
      if (value === null) next.delete(key);
      else next.set(key, value);
    }
    const search = next.toString();
    // Chemin absolu, sinon résolu depuis la route appelante.
    void navigate({ pathname: window.location.pathname, search: search ? `?${search}` : '' }, { preventScrollReset: true, ...options });
  }, [navigate]);
}

/** Onglet ou choix gardé dans l'adresse ; la valeur par défaut n'y figure pas. */
export function useUrlChoice<T extends string>(key: string, choices: readonly T[], fallback: T): [T, (value: T) => void] {
  const [params] = useSearchParams();
  const update = useUrlUpdate();
  const raw = params.get(key);
  const value = choices.find((choice) => choice === raw) ?? fallback;
  return [value, (next) => update({ [key]: next === fallback ? null : next }, { replace: true })];
}

const TYPING_DELAY = 250;

/**
 * Texte gardé dans l'adresse, écrit une fois la frappe terminée : le champ n'attend jamais la navigation.
 * La troisième valeur l'écrit tout de suite. À appeler quand le champ perd le focus : ouvrir une fiche ajoute
 * une étape à l'historique, et « Retour » doit retrouver le filtre.
 */
export function useUrlText(key: string): [string, (text: string) => void, () => void] {
  const [params] = useSearchParams();
  const update = useUrlUpdate();
  const url = params.get(key) ?? '';
  const [state, setState] = useState({ text: url, seen: url, written: url });
  const timer = useRef<number | undefined>(undefined);
  const pending = useRef<string | null>(null);
  const written = useRef(url);
  // L'adresse a changé sans passer par ce champ : lien du menu, retour en arrière.
  if (url !== state.seen) setState({ text: url === state.written ? state.text : url, seen: url, written: url });

  useEffect(() => {
    // Une frappe en attente ne réécrit pas un filtre qui vient d'être effacé ailleurs.
    if (url !== written.current) {
      window.clearTimeout(timer.current);
      pending.current = null;
    }
    written.current = url;
  }, [url]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const flush = () => {
    const text = pending.current;
    if (text === null) return;
    window.clearTimeout(timer.current);
    pending.current = null;
    written.current = text;
    setState((prev) => ({ ...prev, written: text }));
    update({ [key]: text === '' ? null : text }, { replace: true });
  };
  const setText = (text: string) => {
    setState((prev) => ({ ...prev, text }));
    pending.current = text;
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(flush, TYPING_DELAY);
  };
  return [state.text, setText, flush];
}
