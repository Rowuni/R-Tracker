import pkg from '../../package.json' with { type: 'json' };

export const REPOSITORY_URL = pkg.repository.url.replace(/^git\+/, '').replace(/\.git$/, '');

export const CONTACT_EMAIL = 'contactrowuni@gmail.com';

/** Le même identifiant Ko-fi est dans .github/FUNDING.yml et les deux README. */
export const DONATION_URL = 'https://ko-fi.com/A-REMPLACER';

export const repositoryFile = (path: string): string => `${REPOSITORY_URL}/blob/main/${path}`;
