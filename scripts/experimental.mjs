// Pour .github/workflows/experimental.yml. « version 12 » : numéro à donner au paquet ; « tag » : étiquette, d'après EXPERIMENTAL_CODE.
import { readFileSync } from 'node:fs';
import { tagPrefix } from '../server/services/experimental.ts';

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const [command, run] = process.argv.slice(2);

if (command === 'version') {
  // Après la version publiée, avant la suivante : celle-ci sera proposée aux testeurs comme à tout le monde.
  const [major, minor, patch] = version.split('-')[0].split('.').map(Number);
  console.info(`${major}.${minor}.${patch + 1}-beta.${Number(run)}`);
} else if (command === 'tag') {
  const code = process.env.EXPERIMENTAL_CODE?.trim();
  if (!code) throw new Error('Le secret EXPERIMENTAL_CODE est vide : ajoutez-le dans Settings › Secrets and variables › Actions.');
  console.info(`${tagPrefix(code)}${version}`);
} else {
  throw new Error('Usage : experimental.mjs version <numéro> | tag');
}
