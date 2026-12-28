import { z } from 'zod';
import { updateConfigSchema, type ReleaseInfo, type UpdateConfig, type UpdateStatus } from '../../shared/system';
import type { SettingsRepo } from '../repos/settings-repo';

const CONFIG_KEY = 'updates';
const STATE_KEY = 'updateState';
const CHECK_EVERY_MS = 7 * 24 * 60 * 60_000;
const TIMEOUT_MS = 10_000;

const stateSchema = z.object({
  checkedAt: z.string().nullable(),
  latest: z.object({ version: z.string(), url: z.string(), publishedAt: z.string().nullable() }).nullable(),
});
type State = z.infer<typeof stateSchema>;
const EMPTY_STATE: State = { checkedAt: null, latest: null };

const releaseSchema = z.object({
  tag_name: z.string(),
  // Affiché en lien : seulement une page de GitHub.
  html_url: z.string().refine((url) => url.startsWith('https://github.com/'), 'Lien de version inattendu'),
  published_at: z.string().nullable().optional(),
});

export function parseVersion(value: string): [number, number, number] | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(value.trim());
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

export function isNewer(candidate: string, current: string): boolean {
  const a = parseVersion(candidate);
  const [base, experimental] = current.split('-', 2);
  const b = parseVersion(base!);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! > b[i]!;
  // 3.1.1 remplace 3.1.1-beta.4.
  return experimental !== undefined;
}

export interface UpdateCheckerDeps {
  settings: SettingsRepo;
  current: string;
  repo: string | null;
  enabledByDefault: boolean;
  installable?: boolean;
  fetch: typeof globalThis.fetch;
  now: () => Date;
}

/** Au plus une fois par semaine, sans envoyer de donnée de l'utilisateur. */
export function createUpdateChecker({ settings, current, repo, enabledByDefault, installable = false, fetch, now }: UpdateCheckerDeps) {
  let failed = false;
  const config = (): UpdateConfig => settings.local(CONFIG_KEY, updateConfigSchema, { enabled: enabledByDefault });
  const state = (): State => settings.local(STATE_KEY, stateSchema, EMPTY_STATE);

  function status(): UpdateStatus {
    const { checkedAt, latest } = state();
    return {
      current,
      enabled: config().enabled && repo !== null,
      checkedAt,
      latest,
      available: latest !== null && isNewer(latest.version, current),
      failed,
      installable,
    };
  }

  /** Repli sans l'API (60 requêtes par heure et par IP) : la redirection donne la version. */
  async function fromReleasePage(): Promise<ReleaseInfo | null> {
    const res = await fetch(`https://github.com/${repo}/releases/latest`, {
      method: 'HEAD',
      headers: { 'User-Agent': 'r-tracker' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`GitHub : ${res.status}`);
    const tag = /^https:\/\/github\.com\/[^/]+\/[^/]+\/releases\/tag\/([^/?#]+)$/.exec(res.url)?.[1];
    return tag ? { version: decodeURIComponent(tag).replace(/^v/, ''), url: res.url, publishedAt: null } : null;
  }

  async function fetchLatest(): Promise<ReleaseInfo | null> {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'r-tracker' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.status === 404) return null; // aucune version publiée
    if (res.status === 403 || res.status === 429) return fromReleasePage();
    if (!res.ok) throw new Error(`GitHub : ${res.status}`);
    const release = releaseSchema.parse(await res.json());
    return { version: release.tag_name.replace(/^v/, ''), url: release.html_url, publishedAt: release.published_at ?? null };
  }

  return {
    status,

    configure(patch: Partial<UpdateConfig>): UpdateStatus {
      settings.setLocal(CONFIG_KEY, updateConfigSchema.parse({ ...config(), ...patch }));
      return status();
    },

    async check(force = false): Promise<UpdateStatus> {
      if (repo === null) return status();
      const { checkedAt } = state();
      const due = checkedAt === null || now().getTime() - new Date(checkedAt).getTime() >= CHECK_EVERY_MS;
      if (!force && (!config().enabled || !due)) return status();
      try {
        const latest = await fetchLatest();
        settings.setLocal(STATE_KEY, { checkedAt: now().toISOString(), latest });
        failed = false;
      } catch {
        failed = true;
      }
      return status();
    },
  };
}

export type UpdateChecker = ReturnType<typeof createUpdateChecker>;
