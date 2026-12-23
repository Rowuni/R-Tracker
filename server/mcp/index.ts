import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { adoptLegacyDatabase, databaseFile } from '../config';
import { openDatabase } from '../db';
import { createServices } from '../services';
import { createMcpServer } from './server';

// Le serveur MCP peut démarrer avant l'application.
const file = databaseFile();
adoptLegacyDatabase(file);
const services = createServices({ db: openDatabase(file) });

// stdout est réservé au protocole.
serveStdio(() => createMcpServer(services), {
  onerror: (error) => console.error('[mcp]', error),
});
