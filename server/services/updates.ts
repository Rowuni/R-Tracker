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

/** Réponse de GitHub pour la dernière version publiée (brouillons et préversions exclus). */
const releaseSchema = z.object({
  tag_name: z.string(),
  // Affiché comme lien dans les paramètres : seulement une page de GitHub.
  html_url: z.string().refine((url) => url.startsWith('https://github.com/'), 'Lien de version inattendu'),
  published_at: z.string().nullable().optional(),
});

/** 1.2.3 (ou v1.2.3) en nombres ; null si ce n'est pas une version. Les préversions (1.2.3-beta) sont ignorées. */
export function parseVersion(value: string): [number, number, number] | null {
  const match = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(value.trim());
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
}

/** Vrai si `candidate` est strictement plus récente que `current`. */
export function isNewer(candidate: string, current: string): boolean {
  const a = parseVersion(candidate);
  const b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! > b[i]!;
  return false;
}

export interface UpdateCheckerDeps {
  settings: SettingsRepo;
  current: string;
  /** Dépôt GitHub « propriétaire/nom » ; null : pas de vérification possible. */
  repo: string | null;
  /** Vérification automatique par défaut : oui pour l'exécutable, non depuis le code source (git pull suffit). */
  enabledByDefault: boolean;
  /** La version trouvée peut être installée depuis l'application (voir createInstaller). */
  installable?: boolean;
  fetch: typeof globalThis.fetch;
  now: () => Date;
}

/**
 * Cherche une version plus récente sur GitHub, au plus une fois par semaine. Seul le numéro de la dernière
 * version est demandé : aucune donnée de l'utilisateur n'est envoyée.
 */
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

  /**
   * Sans l'API (limitée à 60 demandes par heure et par adresse IP, souvent partagée) : la page publique
   * « dernière version » redirige vers celle de la version, dont l'adresse donne le numéro.
   */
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

    /**
     * Vérifie si c'est le moment (activé, et plus d'une semaine depuis la dernière fois) ; `force` : à la demande,
     * depuis les paramètres, même désactivé.
     */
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
