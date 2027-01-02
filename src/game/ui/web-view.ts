import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { BROWSER_PARTITION } from '@shared/browser';

/** Vue web d'Electron, absente des types du DOM. */
export interface WebView extends HTMLElement {
  loadURL(url: string): Promise<void>;
  getURL(): string;
  goBack(): void;
  goForward(): void;
  canGoBack(): boolean;
  canGoForward(): boolean;
  reload(): void;
  stop(): void;
  executeJavaScript(code: string): Promise<unknown>;
}

export function hasBrowser(): boolean {
  return typeof (document.createElement('webview') as Partial<WebView>).loadURL === 'function';
}

/** La page où l'on s'était arrêté, retrouvée à la borne suivante. */
let last: string | null = null;
export const lastAddress = (): string | null => last;

export interface Navigation {
  url: string;
  title: string;
  loading: boolean;
  back: boolean;
  forward: boolean;
  error: string | null;
  /** Première page affichée : l'adresse de l'annonce, une fois les redirections suivies. */
  landing: string;
}
const IDLE: Navigation = { landing: '', url: '', title: '', loading: false, back: false, forward: false, error: null };

/** Une navigation interrompue par une autre n'est pas une erreur. */
const ABORTED = -3;

/** Une page web dans le décor : `setHost` dit où la poser, et `state` où elle en est. */
export function useWebView(address: string | null) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const view = useRef<WebView | null>(null);
  const [state, setState] = useState<Navigation>(IDLE);
  const destination = useEffectEvent(() => address);

  useEffect(() => {
    const start = destination();
    if (!host || start === null) return undefined;
    const element = document.createElement('webview') as WebView;
    element.setAttribute('partition', BROWSER_PARTITION);
    // Les nouvelles fenêtres sont renvoyées dans cette vue par le processus principal.
    element.setAttribute('allowpopups', 'true');
    element.setAttribute('src', start);
    element.style.cssText = 'display:flex;width:100%;height:100%';
    const refresh = () => {
      const url = element.getURL();
      if (/^https?:/.test(url)) last = url;
      setState((s) => ({ ...s, url, back: element.canGoBack(), forward: element.canGoForward() }));
    };
    element.addEventListener('did-start-loading', () => setState((s) => ({ ...s, loading: true, error: null })));
    element.addEventListener('did-stop-loading', () => setState((s) => ({ ...s, loading: false, landing: s.landing || element.getURL() })));
    element.addEventListener('did-navigate', refresh);
    element.addEventListener('did-navigate-in-page', refresh);
    element.addEventListener('page-title-updated', (e) => setState((s) => ({ ...s, title: (e as Event & { title: string }).title })));
    element.addEventListener('did-fail-load', (e) => {
      const { errorCode, errorDescription, isMainFrame } = e as Event & { errorCode: number; errorDescription: string; isMainFrame: boolean };
      if (isMainFrame && errorCode !== ABORTED) setState((s) => ({ ...s, loading: false, error: errorDescription }));
    });
    host.append(element);
    view.current = element;
    return () => {
      element.remove();
      view.current = null;
      setState(IDLE);
    };
  }, [host]);

  return { setHost, view, state };
}
