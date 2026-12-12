import { describe, expect, it } from 'vitest';
import { publishToEdge } from './publish-edge.mjs';

const BASE = 'https://api.addons.microsoftedge.microsoft.com/v1/products/prod-1';
const options = { productId: 'prod-1', clientId: 'client', apiKey: 'secret', zip: new Uint8Array([1, 2, 3]), notes: 'Version 2.1.0', wait: async () => undefined };

/** Faux service Edge Add-ons : rejoue les réponses prévues pour chaque adresse, dans l'ordre. */
function fakeApi(routes) {
  const calls = [];
  const fetch = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? 'GET', headers: init.headers, body: init.body });
    const queue = routes[`${init.method ?? 'GET'} ${url}`];
    const next = queue?.shift();
    if (!next) throw new Error(`appel inattendu : ${init.method ?? 'GET'} ${url}`);
    return new Response(next.body === undefined ? null : JSON.stringify(next.body), { status: next.status, headers: next.headers });
  };
  return { fetch, calls };
}

describe('publishToEdge', () => {
  it('envoie l’archive, attend son traitement, puis publie avec les notes', async () => {
    const api = fakeApi({
      [`POST ${BASE}/submissions/draft/package`]: [{ status: 202, headers: { Location: 'op-up' } }],
      [`GET ${BASE}/submissions/draft/package/operations/op-up`]: [{ status: 200, body: { status: 'InProgress' } }, { status: 200, body: { status: 'Succeeded' } }],
      [`POST ${BASE}/submissions`]: [{ status: 202, headers: { Location: `${BASE}/submissions/operations/op-pub` } }],
      [`GET ${BASE}/submissions/operations/op-pub`]: [{ status: 200, body: { status: 'Succeeded' } }],
    });
    await publishToEdge({ ...options, fetch: api.fetch });

    const [upload, , , publish] = api.calls;
    expect(upload.headers).toMatchObject({ Authorization: 'ApiKey secret', 'X-ClientID': 'client', 'Content-Type': 'application/zip' });
    expect(upload.body).toEqual(options.zip);
    expect(JSON.parse(publish.body)).toEqual({ notes: 'Version 2.1.0' });
    expect(api.calls).toHaveLength(5);
  });

  it('échoue avec le message d’Edge quand l’archive est refusée', async () => {
    const api = fakeApi({
      [`POST ${BASE}/submissions/draft/package`]: [{ status: 202, headers: { Location: 'op-up' } }],
      [`GET ${BASE}/submissions/draft/package/operations/op-up`]: [
        { status: 200, body: { status: 'Failed', message: 'Package invalide', errors: [{ message: 'manifest.json : version déjà utilisée' }] } },
      ],
    });
    await expect(publishToEdge({ ...options, fetch: api.fetch })).rejects.toThrow('Package invalide (manifest.json : version déjà utilisée)');
  });

  it('échoue clairement quand la clé est refusée', async () => {
    const api = fakeApi({ [`POST ${BASE}/submissions/draft/package`]: [{ status: 401 }] });
    await expect(publishToEdge({ ...options, fetch: api.fetch })).rejects.toThrow('Edge Add-ons a répondu 401');
  });

  it('abandonne après un nombre limité de vérifications', async () => {
    const pending = Array.from({ length: 5 }, () => ({ status: 200, body: { status: 'InProgress' } }));
    const api = fakeApi({
      [`POST ${BASE}/submissions/draft/package`]: [{ status: 202, headers: { Location: 'op-up' } }],
      [`GET ${BASE}/submissions/draft/package/operations/op-up`]: pending,
    });
    await expect(publishToEdge({ ...options, fetch: api.fetch, attempts: 5 })).rejects.toThrow('toujours en cours');
  });
});
