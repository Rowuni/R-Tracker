// Serveur lancé depuis le code source (npm start, npm run app, npm run dev).
import { resolve } from 'node:path';
import { openBrowser } from './browser';
import { ROOT, databaseFile } from './config';
import { alreadyRunning, portFrom, signInLinkFor, startServer } from './start';

const PORT = portFrom(process.env);
const URL_ = `http://localhost:${PORT}`;
const OPEN = process.argv.includes('--open') && !process.argv.includes('--no-open');

try {
  const running = await startServer({
    port: PORT,
    webDir: process.env.STAGE_WEB_DIR ?? resolve(ROOT, 'dist'),
    packaged: false,
    demo: process.argv.includes('--demo'),
    disconnect: process.argv.includes('--disconnect'),
    // Tests de bout en bout et scripts : depuis le code source seulement.
    apiToken: process.env.STAGE_API_TOKEN || undefined,
  });
  if (OPEN && running.built) openBrowser(running.signInLink());
  // npm run dev : l'interface est servie par Vite, sur son propre port.
  const page = process.argv.includes('--dev') || !running.built ? 'http://127.0.0.1:5173' : running.url;
  console.info(`\n  R-Tracker : API sur ${running.url}/api\n  Interface (lien à usage unique, puis ${page}) :\n  ${running.signInLink(page)}\n  Base de données : ${running.dataFile}\n`);

  const stop = () => void running.shutdown().then(() => process.exit(0));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  process.on('SIGHUP', stop);
} catch (error) {
  const code = (error as NodeJS.ErrnoException).code;
  if (code === 'EADDRINUSE' && OPEN && (await alreadyRunning(URL_))) {
    const link = await signInLinkFor(URL_, databaseFile());
    if (link === null) {
      console.error(`Un programme répond sur ${URL_}, mais ce n’est pas R-Tracker avec ces données. Fermez-le, ou choisissez un autre port avec la variable PORT.`);
      process.exit(1);
    }
    console.info(`  R-Tracker est déjà lancé : ouverture de ${URL_}`);
    openBrowser(link);
    process.exit(0);
  }
  console.error(code === 'EADDRINUSE' ? `Le port ${PORT} est déjà utilisé par un autre programme. Choisissez-en un autre avec la variable PORT.` : error);
  process.exit(1);
}
