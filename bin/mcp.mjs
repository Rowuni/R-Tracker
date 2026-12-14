#!/usr/bin/env node
// tsx est chargé depuis ce dossier : les clients MCP lancent le serveur de n'importe où.
import { register } from 'tsx/esm/api';

register();
await import('../server/mcp/index.ts');
