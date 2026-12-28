import pkg from '../../package.json' with { type: 'json' };

export const REPOSITORY_URL = pkg.repository.url.replace(/^git\+/, '').replace(/\.git$/, '');

export const CONTACT_EMAIL = 'contactrowuni@gmail.com';

/** Le même compte GitHub Sponsors est dans .github/FUNDING.yml et les deux README. */
export const DONATION_URL = 'https://github.com/sponsors/Rowuni';

export const repositoryFile = (path: string): string => `${REPOSITORY_URL}/blob/main/${path}`;
