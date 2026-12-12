#!/usr/bin/env node
// Publie l'archive de l'extension sur Edge Add-ons (API REST v1.1, clé d'API du Partner Center).
// Usage : EDGE_PRODUCT_ID=… EDGE_CLIENT_ID=… EDGE_API_KEY=… node scripts/publish-edge.mjs <archive.zip> [notes]
// L'extension doit déjà exister sur Edge Add-ons : la première version s'envoie à la main.
import { readFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const API = 'https://api.addons.microsoftedge.microsoft.com/v1/products';

/**
 * Envoie l'archive, attend qu'Edge l'ait analysée, puis soumet la version à la validation de Microsoft.
 * @param {{ productId: string, clientId: string, apiKey: string, zip: Uint8Array, notes: string,
 *   fetch?: typeof globalThis.fetch, wait?: () => Promise<unknown>, attempts?: number }} options
 */
export async function publishToEdge({ productId, clientId, apiKey, zip, notes, fetch = globalThis.fetch, wait = () => sleep(10_000), attempts = 60 }) {
  const base = `${API}/${encodeURIComponent(productId)}`;
  const auth = { Authorization: `ApiKey ${apiKey}`, 'X-ClientID': clientId };

  /** Lance une opération ; Edge renvoie son identifiant dans l'en-tête Location. */
  async function start(path, body, contentType) {
    const res = await fetch(`${base}${path}`, { method: 'POST', headers: { ...auth, 'Content-Type': contentType }, body });
    if (res.status !== 202) throw new Error(`Edge Add-ons a répondu ${res.status} à POST ${path} : ${await res.text()}`);
    // Un identifiant seul, ou une adresse qui se termine par lui.
    const operation = res.headers.get('Location')?.split('/').pop();
    if (!operation) throw new Error(`Edge Add-ons n'a pas renvoyé d'opération pour POST ${path}`);
    return operation;
  }

  /** Attend la fin d'une opération : réussie, ou une erreur avec les explications d'Edge. */
  async function finish(path) {
    for (let i = 0; i < attempts; i++) {
      const res = await fetch(`${base}${path}`, { headers: auth });
      if (!res.ok) throw new Error(`Edge Add-ons a répondu ${res.status} à GET ${path}`);
      const { status, message, errors } = await res.json();
      if (status === 'Succeeded') return;
      if (status === 'Failed') {
        const details = (errors ?? []).map((e) => e.message).filter(Boolean).join(' ; ');
        throw new Error(details ? `${message} (${details})` : message);
      }
      await wait();
    }
    throw new Error(`Opération Edge toujours en cours après ${attempts} vérifications : ${path}`);
  }

  const upload = await start('/submissions/draft/package', zip, 'application/zip');
  await finish(`/submissions/draft/package/operations/${upload}`);
  const submission = await start('/submissions', JSON.stringify({ notes }), 'application/json');
  await finish(`/submissions/operations/${submission}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [zipPath, notes = ''] = process.argv.slice(2);
  const { EDGE_PRODUCT_ID, EDGE_CLIENT_ID, EDGE_API_KEY } = process.env;
  if (!zipPath || !EDGE_PRODUCT_ID || !EDGE_CLIENT_ID || !EDGE_API_KEY) {
    console.error('Usage : EDGE_PRODUCT_ID=… EDGE_CLIENT_ID=… EDGE_API_KEY=… node scripts/publish-edge.mjs <archive.zip> [notes]');
    process.exit(1);
  }
  await publishToEdge({ productId: EDGE_PRODUCT_ID, clientId: EDGE_CLIENT_ID, apiKey: EDGE_API_KEY, zip: readFileSync(zipPath), notes });
  console.info('✓ Version envoyée à Edge Add-ons : elle sera en ligne après la validation de Microsoft.');
}
