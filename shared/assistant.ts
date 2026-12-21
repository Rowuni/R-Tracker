export type RunStatus = 'running' | 'done' | 'failed' | 'cancelled';
export type StepKind = 'brief' | 'search' | 'read' | 'add';

export interface RunStep {
  at: string;
  kind: StepKind;
  text: string;
}

export interface SearchRun {
  id: string;
  status: RunStatus;
  startedAt: string;
  finishedAt: string | null;
  steps: readonly RunStep[];
  added: number;
  summary: string;
  error: string;
}

export interface McpLaunch {
  command: string;
  args: string[];
  env: Record<string, string>;
}

export interface AssistantState {
  cliAvailable: boolean;
  /** Exécutable qui sera lancé par la recherche. */
  cliPath: string | null;
  mcp: McpLaunch;
  /** L'IA connectée peut modifier le suivi, et pas seulement le lire et ajouter des offres. */
  mcpWrite: boolean;
  run: SearchRun | null;
}
