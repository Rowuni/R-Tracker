import pkg from '../../package.json' with { type: 'json' };

/** Dépôt GitHub du projet (package.json) : licence, confidentialité, nouveautés et signalements y sont publiés. */
export const REPOSITORY_URL = pkg.repository.url.replace(/^git\+/, '').replace(/\.git$/, '');

/** Adresse publique des auteurs. */
export const CONTACT_EMAIL = 'contactrowuni@gmail.com';

/** Lien vers un fichier du dépôt, sur la branche principale. */
export const repositoryFile = (path: string): string => `${REPOSITORY_URL}/blob/main/${path}`;
