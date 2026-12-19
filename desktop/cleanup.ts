import { spawn } from 'node:child_process';
import { readdirSync, rmSync, rmdirSync } from 'node:fs';
import { dirname, isAbsolute, parse } from 'node:path';
import { z } from 'zod';

/**
 * Travail confié à un petit programme lancé avant l'arrêt de R-Tracker : Windows verrouille les
 * fichiers d'un programme qui tourne, y compris le profil de sa fenêtre.
 */
export interface CleanupPlan {
  /** R-Tracker : on attend qu'il se termine. */
  pid: number;
  remove: string[];
  /** Retirés seulement s'ils sont vides. */
  removeIfEmpty: string[];
  /** Lancé en dernier : le programme de désinstallation. */
  then: { command: string; args: string[] } | null;
}

/** Un chemin complet qui n'est pas la racine d'un disque : le plan vient d'un argument de ligne de commande. */
const safePath = z.string().min(1).max(1000).superRefine((path, ctx) => {
  if (!isAbsolute(path)) ctx.addIssue({ code: 'custom', message: 'Un chemin complet est attendu' });
  else if (dirname(path) === path || parse(path).root === path) ctx.addIssue({ code: 'custom', message: 'La racine d’un disque est refusée' });
});

const planSchema = z.object({
  pid: z.number().int().positive(),
  remove: z.array(safePath).max(2000),
  removeIfEmpty: z.array(safePath).max(100),
  then: z.object({ command: z.string().min(1).max(1000), args: z.array(z.string().max(1000)).max(20) }).nullable(),
});

export const encodePlan = (plan: CleanupPlan): string => Buffer.from(JSON.stringify(plan)).toString('base64url');

export function decodePlan(text: string): CleanupPlan {
  return planSchema.parse(JSON.parse(Buffer.from(text, 'base64url').toString('utf8')));
}

export interface CleanupDeps {
  alive: (pid: number) => boolean;
  sleep: (ms: number) => Promise<void>;
  remove: (path: string) => void;
  removeIfEmpty: (path: string) => void;
  launch: (command: string, args: string[]) => void;
}

export interface CleanupOptions {
  /** Au-delà, on nettoie quand même : mieux vaut un fichier qui résiste qu'un nettoyage jamais fait. */
  waitMs?: number;
  stepMs?: number;
}

export async function runCleanup(plan: CleanupPlan, deps: CleanupDeps, { waitMs = 60_000, stepMs = 200 }: CleanupOptions = {}): Promise<{ failed: string[] }> {
  for (let waited = 0; deps.alive(plan.pid) && waited < waitMs; waited += stepMs) await deps.sleep(stepMs);

  const failed: string[] = [];
  for (const path of plan.remove) {
    try {
      deps.remove(path);
    } catch {
      failed.push(path);
    }
  }
  for (const path of plan.removeIfEmpty) {
    try {
      deps.removeIfEmpty(path);
    } catch {
      failed.push(path);
    }
  }
  // Même si un fichier résiste : la personne a demandé la désinstallation.
  if (plan.then) deps.launch(plan.then.command, plan.then.args);
  return { failed };
}

/** Suppression réelle. Un antivirus ou l'indexeur Windows peut tenir un fichier un instant : on réessaie. */
export function fileDeps(): CleanupDeps {
  return {
    alive(pid) {
      try {
        process.kill(pid, 0);
        return true;
      } catch (error) {
        return (error as NodeJS.ErrnoException).code === 'EPERM';
      }
    },
    sleep: (ms) => new Promise((done) => setTimeout(done, ms)),
    remove: (path) => rmSync(path, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }),
    removeIfEmpty(path) {
      try {
        if (readdirSync(path).length === 0) rmdirSync(path);
      } catch (error) {
        // Déjà absent.
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    },
    launch: (command, args) => spawn(command, args, { detached: true, stdio: 'ignore', windowsHide: true }).unref(),
  };
}
