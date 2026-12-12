#!/usr/bin/env node
// Serveur MCP de R-Tracker (stdio). Les clients le lancent depuis n'importe quel dossier :
// tsx est donc chargé relativement à ce fichier, pas au dossier courant.
import { register } from 'tsx/esm/api';

register();
await import('../server/mcp/index.ts');
