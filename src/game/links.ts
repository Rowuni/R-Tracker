/** Dans le jeu, un lien vers un site s'ouvre dans le navigateur du jeu, pas dans une autre fenêtre. */

let native: typeof window.open | null = null;

const webUrl = (url: string): string | null => (/^https?:\/\//i.test(url) && URL.canParse(url) ? url : null);

export function interceptLinks(open: (url: string) => void): () => void {
  const original = window.open;
  native = original;
  window.open = (target, name, features) => {
    const url = webUrl(String(target ?? ''));
    if (url === null) return original.call(window, target, name, features);
    open(url);
    return null;
  };
  const onClick = (e: MouseEvent) => {
    const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>('a[target="_blank"]') : null;
    const url = link && webUrl(link.href);
    if (!url || e.defaultPrevented) return;
    e.preventDefault();
    open(url);
  };
  document.addEventListener('click', onClick);
  return () => {
    window.open = original;
    native = null;
    document.removeEventListener('click', onClick);
  };
}

/** Le navigateur habituel de l'ordinateur. */
export function openOutside(url: string): void {
  (native ?? window.open).call(window, url, '_blank', 'noopener,noreferrer');
}
