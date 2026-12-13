import { execFile } from 'node:child_process';
import { readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, parse } from 'node:path';
import { RuleError } from '../errors';
import { expectedHash, sha256, untarFile, unzipFile } from './release-archive';

/** Archive publiée pour chaque système (voir .github/workflows/release.yml). */
const RELEASE_ASSETS: Readonly<Record<string, string>> = {
  'win32-x64': 'r-tracker-windows-x64.zip',
  'darwin-arm64': 'r-tracker-macos-arm64.tar.gz',
  'linux-x64': 'r-tracker-linux-x64.tar.gz',
};
const SUMS_FILE = 'SHA256SUMS.txt';
const MAX_ARCHIVE_BYTES = 400 * 1024 * 1024;
const MAX_SUMS_BYTES = 64 * 1024;
/** Une connexion lente peut mettre plusieurs minutes pour une cinquantaine de mégaoctets. */
const DOWNLOAD_TIMEOUT_MS = 15 * 60_000;
/** Le premier lancement d'un nouveau programme peut attendre l'antivirus. */
const PROBE_TIMEOUT_MS = 60_000;

export function releaseAsset(platform: NodeJS.Platform, arch: string): string | null {
  return RELEASE_ASSETS[`${platform}-${arch}`] ?? null;
}

/** Nom de l'exécutable dans l'archive, quel que soit le nom que l'utilisateur lui a donné ensuite. */
const programName = (platform: NodeJS.Platform): string => (platform === 'win32' ? 'r-tracker.exe' : 'r-tracker');

/** Fichiers posés à côté de l'exécutable : la nouvelle version avant l'échange, l'ancienne après. */
export function neighbours(execPath: string): { next: string; previous: string } {
  const { dir, name, ext } = parse(execPath);
  return { next: join(dir, `${name}.new${ext}`), previous: join(dir, `${name}.old${ext}`) };
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Version annoncée par un exécutable (--version) ; échoue s'il ne se lance pas. */
function probeVersion(file: string): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(file, ['--version'], { timeout: PROBE_TIMEOUT_MS, windowsHide: true, encoding: 'utf8' }, (error, stdout) => {
      if (error) reject(error);
      else resolve(stdout.trim());
    });
  });
}

export interface InstallerDeps {
  /** Dépôt GitHub « propriétaire/nom » ; null : pas de version publiée à installer. */
  repo: string | null;
  /** Exécutable en cours ; null : lancé depuis le code source, que git pull met à jour. */
  execPath: string | null;
  platform: NodeJS.Platform;
  arch: string;
  fetch: typeof globalThis.fetch;
  probe?: (file: string) => Promise<string>;
}

/**
 * Installe une version publiée à la place de l'exécutable en cours. Le programme ne peut pas s'écraser pendant
 * qu'il tourne (Windows), mais il peut se renommer : il devient « .old », la nouvelle version prend son nom,
 * et le prochain démarrage efface l'ancienne. Les données, dans le profil de l'utilisateur, ne sont pas touchées.
 */
export function createInstaller({ repo, execPath, platform, arch, fetch, probe = probeVersion }: InstallerDeps) {
  const asset = releaseAsset(platform, arch);
  const supported = repo !== null && execPath !== null && asset !== null;
  let busy = false;

  async function download(url: string, limit: number): Promise<Buffer> {
    const res = await fetch(url, { headers: { 'User-Agent': 'r-tracker' }, signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
    if (!res.ok) throw new Error(`GitHub : ${res.status}`);
    if (Number(res.headers.get('content-length') ?? 0) > limit) throw new Error('Fichier trop gros');
    const body = Buffer.from(await res.arrayBuffer());
    if (body.length > limit) throw new Error('Fichier trop gros');
    return body;
  }

  /** L'exécutable de la version, vérifié avec l'empreinte publiée à côté. */
  async function fetchProgram(version: string, file: string): Promise<Buffer> {
    const base = `https://github.com/${repo}/releases/download/v${encodeURIComponent(version)}/`;
    let sums: Buffer;
    let archive: Buffer;
    try {
      [sums, archive] = await Promise.all([download(base + SUMS_FILE, MAX_SUMS_BYTES), download(base + file, MAX_ARCHIVE_BYTES)]);
    } catch {
      throw new RuleError('Téléchargement impossible : êtes-vous connecté à Internet ?');
    }
    const expected = expectedHash(sums.toString('utf8'), file);
    if (expected === null || sha256(archive) !== expected) {
      throw new RuleError('Le fichier téléchargé ne correspond pas à celui publié : rien n’a été installé.');
    }
    try {
      return file.endsWith('.zip') ? unzipFile(archive, programName(platform)) : untarFile(archive, programName(platform));
    } catch {
      throw new RuleError('Archive illisible : rien n’a été installé.');
    }
  }

  /** Échange les deux programmes ; en cas d'échec, l'ancien reprend sa place. */
  function swap(current: string, next: string, previous: string): void {
    let backup = previous;
    try {
      rmSync(previous, { force: true });
    } catch {
      // encore ouvert (serveur MCP lancé par l'ancienne version) : un autre nom, effacé plus tard
      const { dir, name, ext } = parse(current);
      backup = join(dir, `${name}.old-${Date.now()}${ext}`);
    }
    const failed = (): never => {
      rmSync(next, { force: true });
      throw new RuleError('Impossible de remplacer le programme ({0}) : téléchargez la nouvelle version à la main.', current);
    };
    try {
      renameSync(current, backup);
    } catch {
      failed();
    }
    try {
      renameSync(next, current);
    } catch {
      renameSync(backup, current);
      failed();
    }
  }

  return {
    supported,

    async install(version: string): Promise<{ version: string }> {
      if (!supported || execPath === null || asset === null) {
        throw new RuleError('L’installation automatique n’est possible qu’avec l’exécutable : téléchargez la nouvelle version.');
      }
      if (busy) throw new RuleError('Une installation est déjà en cours.');
      busy = true;
      let installed = false;
      try {
        const program = await fetchProgram(version, asset);
        const { next, previous } = neighbours(execPath);
        try {
          writeFileSync(next, program, { mode: 0o755 });
        } catch {
          rmSync(next, { force: true });
          throw new RuleError('Impossible d’écrire dans le dossier de R-Tracker ({0}) : téléchargez la nouvelle version à la main.', dirname(execPath));
        }
        let announced: string | null = null;
        try {
          announced = await probe(next);
        } catch {
          // traité ci-dessous
        }
        if (announced !== version) {
          rmSync(next, { force: true });
          throw new RuleError('La nouvelle version ne démarre pas sur cet ordinateur : rien n’a été changé.');
        }
        swap(execPath, next, previous);
        installed = true;
        return { version };
      } finally {
        // Installée : l'application redémarre, une seconde installation n'a plus lieu d'être.
        if (!installed) busy = false;
      }
    },

    /** Efface ce qu'une installation a laissé : l'ancienne version, une nouvelle interrompue. */
    cleanup(): void {
      if (execPath === null) return;
      const { dir, name, ext } = parse(execPath);
      const leftover = new RegExp(`^${escapeRegExp(name)}\\.(?:old(?:-\\d+)?|new)${escapeRegExp(ext)}$`, 'i');
      let files: string[];
      try {
        files = readdirSync(dir);
      } catch {
        return;
      }
      for (const file of files.filter((f) => leftover.test(f))) {
        try {
          rmSync(join(dir, file), { force: true });
        } catch {
          // encore ouvert : ce sera pour le prochain démarrage
        }
      }
    },
  };
}

export type Installer = ReturnType<typeof createInstaller>;
