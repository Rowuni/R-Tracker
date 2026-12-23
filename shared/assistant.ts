export interface McpLaunch {
  command: string;
  args: string[];
  env: Record<string, string>;
}

export interface AssistantState {
  mcp: McpLaunch;
  /** L'IA connectée peut modifier le suivi, et pas seulement le lire et ajouter des offres. */
  mcpWrite: boolean;
}
