/** État d'une recherche lancée depuis l'application avec Claude Code. */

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
  /** Offres effectivement ajoutées au pipeline. */
  added: number;
  /** Bilan rédigé par l'IA. */
  summary: string;
  error: string;
}

/** Commande à déclarer dans un client MCP (Claude Desktop, Claude Code, Codex…). */
export interface McpLaunch {
  command: string;
  args: string[];
  env: Record<string, string>;
}

export interface AssistantState {
  /** Claude Code est installé sur la machine. */
  cliAvailable: boolean;
  mcp: McpLaunch;
  run: SearchRun | null;
}
