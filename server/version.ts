import pkg from '../package.json' with { type: 'json' };

export const VERSION: string = pkg.version;

export function repositorySlug(url: string): string | null {
  const match = /github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(url);
  return match ? `${match[1]}/${match[2]}` : null;
}

export const REPOSITORY = repositorySlug(pkg.repository.url);
