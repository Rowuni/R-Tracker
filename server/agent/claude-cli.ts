import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';

const SERVER = 'r-tracker';
const WEB_TOOLS = 'WebSearch,WebFetch';
/** L'agent n'a rien à faire sur la machine : sans cela, une page piégée pourrait lui faire lire une interface locale. */
const FORBIDDEN_TOOLS = ['localhost', '127.0.0.1', '0.0.0.0', '[::1]'].map((host) => `WebFetch(domain:${host})`);
const MCP_TOOLS = ['get_search_brief', 'add_offers'].map((name) => `mcp__${SERVER}__${name}`);

export interface Invocation {
  file: string;
  args: string[];
  /** cmd.exe : arguments déjà échappés, à transmettre tels quels. */
  verbatim: boolean;
}

/** Chemin de Claude Code : STAGE_CLAUDE_BIN, puis PATH, puis l'emplacement de l'installeur officiel. */
export function findClaude(env: NodeJS.ProcessEnv = process.env, platform = process.platform): string | null {
  if (env.STAGE_CLAUDE_BIN) return existsSync(env.STAGE_CLAUDE_BIN) ? env.STAGE_CLAUDE_BIN : null;
  const names = platform === 'win32' ? ['claude.exe', 'claude.cmd'] : ['claude'];
  const path = env.PATH ?? env.Path ?? '';
  const folders = [...path.split(delimiter).filter(Boolean), join(homedir(), '.local', 'bin')];
  for (const folder of folders) {
    const found = names.map((name) => join(folder, name)).find((file) => existsSync(file));
    if (found) return found;
  }
  return null;
}

/**
 * Arguments du mode non interactif. L'agent lit des pages web non fiables : il n'a ni accès aux fichiers,
 * ni terminal, ni réglages personnels, seulement le web et deux outils du serveur MCP restreint.
 */
export function searchArguments(mcpConfigFile: string): string[] {
  return [
    '--print',
    '--output-format', 'stream-json',
    '--verbose',
    '--tools', WEB_TOOLS,
    '--allowedTools', [WEB_TOOLS, ...MCP_TOOLS].join(','),
    '--disallowedTools', FORBIDDEN_TOOLS.join(','),
    '--permission-mode', 'dontAsk',
    '--strict-mcp-config',
    '--mcp-config', mcpConfigFile,
    '--setting-sources', '',
    '--disable-slash-commands',
    '--no-session-persistence',
  ];
}

export function mcpConfig(launch: { command: string; args: string[]; env: Record<string, string> }): string {
  return JSON.stringify({ mcpServers: { [SERVER]: launch } });
}

/** Adapte le lancement au type d'exécutable (script Node, raccourci .cmd de npm, binaire). */
export function toInvocation(file: string, args: readonly string[]): Invocation {
  if (/\.[cm]?js$/i.test(file)) return { file: process.execPath, args: [file, ...args], verbatim: false };
  if (!/\.(cmd|bat)$/i.test(file)) return { file, args: [...args], verbatim: false };
  const line = [file, ...args].map((arg) => `"${arg.replaceAll('"', '""')}"`).join(' ');
  return { file: process.env.ComSpec ?? 'cmd.exe', args: ['/d', '/s', '/c', `"${line}"`], verbatim: true };
}
