/** Ce que la personne tape dans la barre d'adresse du navigateur du jeu : une adresse, ou une recherche. */
export function toAddress(input: string): string | null {
  const text = input.trim();
  if (text === '') return null;
  if (/^https?:\/\//i.test(text)) return URL.canParse(text) ? new URL(text).href : null;
  const looksLikeHost = /^(?:localhost|[\w-]+(?:\.[\w-]+)+)(?::\d+)?(?:[/?#]\S*)?$/.test(text);
  if (looksLikeHost && URL.canParse(`https://${text}`)) return new URL(`https://${text}`).href;
  return `https://duckduckgo.com/?q=${encodeURIComponent(text)}`;
}

export interface Portal {
  name: string;
  url: (query: string, city: string) => string;
  color: string;
}

const q = encodeURIComponent;
/** Sites d'offres proposés aux bornes, ouverts directement sur la recherche du profil. */
export const PORTALS: readonly Portal[] = [
  { name: 'LinkedIn', color: '#0a66c2', url: (query, city) => `https://www.linkedin.com/jobs/search/?keywords=${q(query)}&location=${q(city || 'France')}` },
  { name: 'Indeed', color: '#2557a7', url: (query, city) => `https://fr.indeed.com/jobs?q=${q(query)}&l=${q(city)}` },
  // Sa page de recherche refuse les navigateurs intégrés (erreur 403) : on ouvre l'accueil.
  { name: 'Welcome to the Jungle', color: '#c98a00', url: () => 'https://www.welcometothejungle.com/fr' },
  { name: 'HelloWork', color: '#d8344a', url: (query, city) => `https://www.hellowork.com/fr-fr/emploi/recherche.html?k=${q(query)}&l=${q(city)}` },
  { name: 'France Travail', color: '#283276', url: (query) => `https://candidat.francetravail.fr/offres/recherche?motsCles=${q(query)}` },
  { name: 'APEC', color: '#0b6e99', url: (query) => `https://www.apec.fr/candidat/recherche-emploi.html/emploi?motsCles=${q(query)}` },
  { name: 'JobTeaser', color: '#00866f', url: (query) => `https://www.jobteaser.com/fr/job-offers?q=${q(query)}` },
];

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
