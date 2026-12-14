export interface PageSnapshot {
  url: string;
  title: string;
  jsonLd: string[];
  meta: Record<string, string>;
  h1: string;
  site: { title: string; company: string; location: string; workplace: string; description: string };
  selection: string;
}

/** Envoyée seule dans la page : ne doit rien utiliser du reste du module. */
export function collectPage(): PageSnapshot {
  const SELECTORS = {
    title: [
      '.job-details-jobs-unified-top-card__job-title h1',
      '.job-details-jobs-unified-top-card__job-title',
      '.jobs-unified-top-card__job-title',
      '.top-card-layout__title',
      '[data-testid="jobsearch-JobInfoHeader-title"]',
      'h1.jobsearch-JobInfoHeader-title',
    ],
    company: [
      '.job-details-jobs-unified-top-card__company-name a',
      '.job-details-jobs-unified-top-card__company-name',
      '.jobs-unified-top-card__company-name',
      '.topcard__org-name-link',
      '[data-testid="inlineHeader-companyName"]',
      '[data-company-name="true"]',
    ],
    location: [
      '.job-details-jobs-unified-top-card__primary-description-container .tvm__text',
      '.job-details-jobs-unified-top-card__bullet',
      '.topcard__flavor--bullet',
      '[data-testid="inlineHeader-companyLocation"]',
      '[data-testid="job-location"]',
    ],
    workplace: [
      '.job-details-fit-level-preferences button',
      '.job-details-jobs-unified-top-card__workplace-type',
      '[data-testid="remote-attribute"]',
    ],
    description: ['#job-details', '.jobs-description__content', '.show-more-less-html__markup', '#jobDescriptionText'],
  };
  const text = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const first = (selectors: string[]) => {
    for (const selector of selectors) {
      const value = text(document.querySelector(selector));
      if (value) return value;
    }
    return '';
  };
  const meta: Record<string, string> = {};
  for (const el of Array.from(document.querySelectorAll('meta[property], meta[name]'))) {
    const key = el.getAttribute('property') ?? el.getAttribute('name') ?? '';
    const content = el.getAttribute('content') ?? '';
    if (/^(og:|twitter:title|description$)/.test(key) && content) meta[key] = content;
  }
  const canonical = document.querySelector('link[rel="canonical"]')?.getAttribute('href');
  if (canonical) meta.canonical = canonical;

  return {
    url: location.href,
    title: document.title,
    jsonLd: Array.from(document.querySelectorAll('script[type="application/ld+json"]')).map((s) => s.textContent ?? ''),
    meta,
    h1: text(document.querySelector('h1')),
    site: {
      title: first(SELECTORS.title),
      company: first(SELECTORS.company),
      location: first(SELECTORS.location),
      workplace: first(SELECTORS.workplace),
      description: first(SELECTORS.description).slice(0, 20_000),
    },
    selection: String(window.getSelection() ?? '').trim().slice(0, 5_000),
  };
}
