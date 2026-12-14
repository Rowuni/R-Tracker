import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { adoptLegacyDatabase, databaseFile } from '../config';
import { openDatabase } from '../db';
import { createServices } from '../services';
import { createMcpServer } from './server';

// stdout est réservé au protocole.
const SEARCH_ARG = '--search=';
const searchId = process.argv.find((arg) => arg.startsWith(SEARCH_ARG))?.slice(SEARCH_ARG.length);
// Le serveur MCP peut démarrer avant l'application.
const file = databaseFile();
adoptLegacyDatabase(file);
const services = createServices({ db: openDatabase(file), searchId });
const mode = process.argv.includes('--search-only') ? 'search' : 'full';

serveStdio(() => createMcpServer(services, mode), {
  onerror: (error) => console.error('[mcp]', error),
});
