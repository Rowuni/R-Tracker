import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { setTimeout as setTimeoutAsync } from 'node:timers/promises';
import type { McpLaunch, RunStatus, SearchRun } from '../../shared/assistant';
import { HttpError, RuleError } from '../errors';
import { windowsProgram } from '../windows';
import { findClaude, mcpConfig, searchArguments, toInvocation } from './claude-cli';
import { parseStreamLine, type StreamEvent } from './stream';

const TIMEOUT_MS = 20 * 60 * 1000;
const MAX_STEPS = 200;
const MAX_STDERR = 2000;
const MAX_SUMMARY = 4000;
const KILL_DELAY_MS = 5000;

export interface SearchRunnerOptions {
  /** Serveur MCP restreint que l'agent doit lancer ; null si la base n'est pas un fichier partageable. */
  mcp: McpLaunch | null;
  locate?: () => string | null;
}

/** Tue aussi les processus enfants (le serveur MCP, ou Claude derrière un raccourci .cmd). */
function killTree(child: ChildProcess): void {
  if (child.pid === undefined || child.exitCode !== null || child.signalCode !== null) return;
  if (process.platform === 'win32') {
    spawnSync(windowsProgram('System32\\taskkill.exe'), ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
    return;
  }
  signalGroup(child.pid, 'SIGTERM');
  // Un processus qui ignore SIGTERM empêcherait toute nouvelle recherche.
  const force = setTimeout(signalGroup, KILL_DELAY_MS, child.pid, 'SIGKILL');
  force.unref();
  child.once('close', () => clearTimeout(force));
}

/** Signal à tout le groupe ; un groupe déjà terminé n'est pas une erreur. */
export function signalGroup(pid: number, signal: NodeJS.Signals): void {
  try {
    process.kill(-pid, signal);
  } catch (error) {
    // ESRCH : déjà terminé. EPERM : macOS le renvoie quand le groupe ne compte plus que des processus terminés.
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== 'ESRCH' && code !== 'EPERM') throw error;
  }
}

function childEnv(): NodeJS.ProcessEnv {
  // Permet de lancer une recherche quand l'application a elle-même été démarrée depuis Claude Code.
  const { CLAUDECODE: _nested, ...env } = process.env;
  return env;
}

/**
 * Dernier chemin trouvé, revérifié d'un seul accès disque : l'état de l'assistant est relu toutes les 1,5 s
 * pendant une recherche, inutile de reparcourir tout le PATH à chaque fois.
 */
function rememberClaude(): () => string | null {
  let last: string | null = null;
  return () => (last !== null && existsSync(last) ? last : (last = findClaude()));
}

export function createSearchRunner({ mcp, locate = rememberClaude() }: SearchRunnerOptions) {
  let run: SearchRun | null = null;
  let child: ChildProcess | null = null;

  const update = (patch: Partial<SearchRun>): void => {
    if (run) run = { ...run, ...patch };
  };

  const finish = (status: RunStatus, patch: Partial<SearchRun> = {}): void => {
    if (run?.status === 'running') update({ status, finishedAt: new Date().toISOString(), ...patch });
  };

  const apply = (event: StreamEvent): void => {
    if (run?.status !== 'running') return;
    if (event.type === 'added') update({ added: run.added + event.count });
    else if (event.type === 'result') {
      const text = event.text.slice(0, MAX_SUMMARY);
      finish(event.ok ? 'done' : 'failed', event.ok ? { summary: text } : { error: text || 'Claude Code a interrompu la recherche.' });
    }
    else update({ steps: [...run.steps, { at: new Date().toISOString(), kind: event.kind, text: event.text }].slice(-MAX_STEPS) });
  };

  function launch(file: string, config: McpLaunch, prompt: string): void {
    const folder = mkdtempSync(join(tmpdir(), 'r-tracker-'));
    const configFile = join(folder, 'mcp.json');
    const proc = (() => {
      try {
        writeFileSync(configFile, mcpConfig(config), { mode: 0o600 });
        const { file: command, args, verbatim } = toInvocation(file, searchArguments(configFile));
        return spawn(command, args, {
          cwd: folder,
          env: childEnv(),
          stdio: ['pipe', 'pipe', 'pipe'],
          windowsHide: true,
          windowsVerbatimArguments: verbatim,
          detached: process.platform !== 'win32',
        });
      } catch (error) {
        rmSync(folder, { recursive: true, force: true }); // la configuration MCP ne doit pas traîner
        throw error;
      }
    })();
    child = proc;
    const runId = run?.id;
    const isCurrent = () => run?.id === runId;
    let stderr = '';

    const timer = setTimeout(() => {
      if (isCurrent()) finish('failed', { error: 'Recherche interrompue : plus de 20 minutes sans conclusion.' });
      killTree(proc);
    }, TIMEOUT_MS);

    createInterface({ input: proc.stdout }).on('line', (line) => {
      if (isCurrent()) parseStreamLine(line).forEach(apply);
    });
    proc.stderr.on('data', (chunk: Buffer) => {
      stderr = (stderr + chunk.toString()).slice(-MAX_STDERR);
    });
    proc.stdin.on('error', (error) => console.error('[recherche] Envoi du prompt impossible :', error.message));
    proc.on('error', (error) => {
      if (isCurrent()) finish('failed', { error: `Claude Code n’a pas pu démarrer : ${error.message}` });
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      rmSync(folder, { recursive: true, force: true, maxRetries: 3 });
      if (child === proc) child = null;
      if (isCurrent()) finish('failed', { error: stderr.trim() || `Claude Code s’est arrêté sans résultat (code ${code}).` });
    });
    proc.stdin.end(prompt);
  }

  return {
    isAvailable: (): boolean => mcp !== null && locate() !== null,
    current: (): SearchRun | null => run,

    /** searchId : recherche où ranger les offres, quelle que soit celle ouverte ensuite. */
    start(prompt: string, searchId?: string): SearchRun {
      if (run?.status === 'running' || child !== null) throw new HttpError(409, 'Une recherche est déjà en cours');
      if (mcp === null) throw new RuleError('La recherche intégrée nécessite une base enregistrée dans un fichier');
      const file = locate();
      if (file === null) throw new RuleError('Claude Code est introuvable sur cette machine');
      run = {
        id: randomUUID(), status: 'running', startedAt: new Date().toISOString(), finishedAt: null,
        steps: [], added: 0, summary: '', error: '',
      };
      try {
        launch(file, searchId === undefined ? mcp : { ...mcp, args: [...mcp.args, `--search=${searchId}`] }, prompt);
      } catch (error) {
        console.error('[recherche]', error);
        finish('failed', { error: 'La recherche n’a pas pu démarrer : vérifiez l’espace disque et le dossier temporaire.' });
      }
      return run;
    },

    cancel(): SearchRun | null {
      finish('cancelled');
      if (child) killTree(child);
      return run;
    },

    /** Arrête tout avant de quitter, et laisse le temps de nettoyer le dossier temporaire. */
    async dispose(): Promise<void> {
      const proc = child;
      if (proc === null) return;
      const closed = once(proc, 'close');
      this.cancel();
      await Promise.race([closed, setTimeoutAsync(KILL_DELAY_MS + 1000, undefined, { ref: false })]);
    },
  };
}

export type SearchRunner = ReturnType<typeof createSearchRunner>;
