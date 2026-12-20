// Serveur lancé depuis le code source (npm start, npm run app, npm run dev).
import { resolve } from 'node:path';
import { openBrowser } from './browser';
import { ROOT } from './config';
import { alreadyRunning, portFrom, startServer } from './start';

const PORT = portFrom(process.env);
const URL_ = `http://localhost:${PORT}`;
const OPEN = process.argv.includes('--open') && !process.argv.includes('--no-open');

try {
  const running = await startServer({
    port: PORT,
    webDir: process.env.STAGE_WEB_DIR ?? resolve(ROOT, 'dist'),
    packaged: false,
    demo: process.argv.includes('--demo'),
  });
  if (OPEN && running.built) openBrowser(running.url);
  const ui = running.built ? `Interface : ${running.url}` : 'Interface : http://localhost:5173 (npm run dev)';
  console.info(`\n  R-Tracker : API sur ${running.url}/api\n  ${ui}\n  Base de données : ${running.dataFile}\n`);

  const stop = () => void running.shutdown().then(() => process.exit(0));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  process.on('SIGHUP', stop);
} catch (error) {
  const code = (error as NodeJS.ErrnoException).code;
  if (code === 'EADDRINUSE' && OPEN && (await alreadyRunning(URL_))) {
    console.info(`  R-Tracker est déjà lancé : ouverture de ${URL_}`);
    openBrowser(URL_);
    process.exit(0);
  }
  console.error(code === 'EADDRINUSE' ? `Le port ${PORT} est déjà utilisé par un autre programme. Choisissez-en un autre avec la variable PORT.` : error);
  process.exit(1);
}
