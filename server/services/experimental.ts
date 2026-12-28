import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { ExperimentalStatus } from '../../shared/system';
import { NotFoundError, RuleError } from '../errors';
import type { SettingsRepo } from '../repos/settings-repo';

const CODE_KEY = 'experimentalCode';
const TIMEOUT_MS = 10_000;

/** Commence toute étiquette de version expérimentale. Le code n'y paraît pas, seulement son empreinte. */
export function tagPrefix(code: string): string {
  const normalized = code.trim().normalize('NFC').toLowerCase();
  return `beta-${createHash('sha256').update(`r-tracker:${normalized}`).digest('hex').slice(0, 16)}-`;
}

export const isExperimental = (version: string): boolean => version.includes('-');

const releasesSchema = z.array(z.object({ tag_name: z.string(), draft: z.boolean().default(false) }));

export interface ExperimentalVersion {
  version: string;
  tag: string;
}

interface ExperimentalDeps {
  settings: SettingsRepo;
  current: string;
  repo: string | null;
  installable: boolean;
  fetch: typeof globalThis.fetch;
}

/** Versions d'essai, publiées à part : un code en donne une, sans qu'elle soit proposée aux autres. */
export function createExperimental({ settings, current, repo, installable, fetch }: ExperimentalDeps) {
  const remembered = (): string | null => settings.local(CODE_KEY, z.string().nullable(), null);

  return {
    status(): ExperimentalStatus {
      return { available: installable && repo !== null, current, active: isExperimental(current), remembered: remembered() !== null };
    },

    /** Sans code : celui de la version expérimentale déjà installée. */
    async find(typed?: string): Promise<ExperimentalVersion & { code: string }> {
      const code = typed ?? remembered();
      if (code === null) throw new RuleError('Tapez le code reçu.');
      let tags: string[];
      try {
        const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=100`, {
          headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'r-tracker' },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!res.ok) throw new Error(`GitHub : ${res.status}`);
        // De la plus récente à la plus ancienne.
        tags = releasesSchema.parse(await res.json()).filter(({ draft }) => !draft).map(({ tag_name }) => tag_name);
      } catch (error) {
        console.error('[version expérimentale]', error);
        throw new RuleError('Impossible de vérifier pour le moment : êtes-vous connecté à Internet ?');
      }
      const prefix = tagPrefix(code);
      const tag = tags.find((name) => name.startsWith(prefix));
      if (tag === undefined) throw new NotFoundError('Aucune version ne correspond à ce code.');
      return { version: tag.slice(prefix.length), tag, code };
    },

    remember: (code: string): void => settings.setLocal(CODE_KEY, code),
    forget: (): void => settings.setLocal(CODE_KEY, null),
  };
}

export type Experimental = ReturnType<typeof createExperimental>;
