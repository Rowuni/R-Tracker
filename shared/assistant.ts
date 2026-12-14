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
  mcp: McpLaunch;
  run: SearchRun | null;
}
