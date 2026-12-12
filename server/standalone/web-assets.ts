import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { getAsset } from 'node:sea';

/** Ressource embarquée : chemins relatifs de dist/ vers leur contenu en base64. */
const WEB_ASSET = 'web.json';

/**
 * Extrait l'interface embarquée dans le dossier de données, une seule fois par version,
 * pour la servir comme un dossier dist/ ordinaire.
 */
export function extractWeb(dataDir: string, version: string): string {
  const dir = join(dataDir, 'web');
  const stamp = join(dir, '.version');
  if (existsSync(stamp) && readFileSync(stamp, 'utf8') === version) return dir;
  rmSync(dir, { recursive: true, force: true });
  const files = JSON.parse(getAsset(WEB_ASSET, 'utf8')) as Record<string, string>;
  for (const [path, content] of Object.entries(files)) {
    const target = join(dir, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, Buffer.from(content, 'base64'));
  }
  writeFileSync(stamp, version);
  return dir;
}
