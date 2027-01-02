/** Ce que la personne tape dans la barre d'adresse du navigateur du jeu : une adresse, ou une recherche. */
export function toAddress(input: string): string | null {
  const text = input.trim();
  if (text === '') return null;
  if (/^https?:\/\//i.test(text)) return URL.canParse(text) ? new URL(text).href : null;
  const looksLikeHost = /^(?:localhost|[\w-]+(?:\.[\w-]+)+)(?::\d+)?(?:[/?#]\S*)?$/.test(text);
  if (looksLikeHost && URL.canParse(`https://${text}`)) return new URL(`https://${text}`).href;
  return `https://duckduckgo.com/?q=${encodeURIComponent(text)}`;
}

/** Paramètres de suivi : ils changent d'une visite à l'autre sans changer de page. */
const TRACKING = /^(?:utm_\w+|gclid|fbclid|trk|trackingId|refId)$/i;

function pageKey(url: string): string | null {
  if (!/^https?:/i.test(url) || !URL.canParse(url)) return null;
  const { hostname, pathname, searchParams } = new URL(url);
  const params = [...searchParams].filter(([name]) => !TRACKING.test(name)).map((pair) => pair.join('=')).sort();
  return `${hostname.replace(/^www\./, '')}${pathname.replace(/\/+$/, '')}?${params.join('&')}`;
}

/** Vrai si les deux adresses mènent à la même page, aux paramètres de suivi près. */
export function samePage(a: string, b: string): boolean {
  const key = pageKey(a);
  return key !== null && key === pageKey(b);
}
