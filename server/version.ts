import pkg from '../package.json' with { type: 'json' };

/** Version de l'application, celle de package.json (intégrée à l'exécutable à la compilation). */
export const VERSION: string = pkg.version;

/** Dépôt GitHub « propriétaire/nom », où sont publiées les nouvelles versions. */
export function repositorySlug(url: string): string | null {
  const match = /github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(url);
  return match ? `${match[1]}/${match[2]}` : null;
}

export const REPOSITORY = repositorySlug(pkg.repository.url);
