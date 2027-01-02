import pkg from '../../package.json' with { type: 'json' };

export const REPOSITORY_URL = pkg.repository.url.replace(/^git\+/, '').replace(/\.git$/, '');

export const VERSION: string = pkg.version;

export const CONTACT_EMAIL = 'contactrowuni@gmail.com';

export const repositoryFile = (path: string): string => `${REPOSITORY_URL}/blob/main/${path}`;
