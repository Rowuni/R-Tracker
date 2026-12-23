import type { McpLaunch } from '@shared/assistant';

/** Au-delà, l'adresse est tronquée : presse-papiers seulement. */
const MAX_URL_LENGTH = 7500;

export interface ChatTarget {
  id: 'chatgpt' | 'claude' | 'gemini' | 'mistral' | 'perplexity' | 'copilot';
  label: string;
  maker: string;
  home: string;
  /** Absent : le site n'accepte pas de prompt dans son adresse, ou rien de fiable ne le confirme. */
  withPrompt?: (encoded: string) => string;
  /** Sait rendre un fichier Excel ; sinon, la réponse est demandée en texte à coller. */
  excel: boolean;
}

export const CHAT_TARGETS: readonly ChatTarget[] = [
  { id: 'chatgpt', label: 'ChatGPT', maker: 'OpenAI', home: 'https://chatgpt.com/', withPrompt: (q) => `https://chatgpt.com/?q=${q}`, excel: true },
  { id: 'claude', label: 'Claude', maker: 'Anthropic', home: 'https://claude.ai/new', withPrompt: (q) => `https://claude.ai/new?q=${q}`, excel: true },
  { id: 'gemini', label: 'Gemini', maker: 'Google', home: 'https://gemini.google.com/app', excel: false },
  { id: 'mistral', label: 'Mistral', maker: 'Mistral AI', home: 'https://chat.mistral.ai/chat', excel: false },
  { id: 'perplexity', label: 'Perplexity', maker: 'Perplexity AI', home: 'https://www.perplexity.ai/', withPrompt: (q) => `https://www.perplexity.ai/?q=${q}`, excel: false },
  { id: 'copilot', label: 'Copilot', maker: 'Microsoft', home: 'https://copilot.microsoft.com/', excel: false },
];

function encodePrompt(prompt: string): string {
  const signs: Readonly<Record<string, string>> = { '%20': '+', '%2C': ',', '%3A': ':', '%2F': '/' };
  return encodeURIComponent(prompt.replaceAll('’', "'")).replace(/%(?:20|2C|3A|2F)/g, (code) => signs[code] ?? code);
}

export function chatUrl(target: ChatTarget, prompt: string): { url: string; prefilled: boolean } {
  const url = target.withPrompt?.(encodePrompt(prompt));
  return url !== undefined && url.length <= MAX_URL_LENGTH ? { url, prefilled: true } : { url: target.home, prefilled: false };
}

const NAME = 'r-tracker';

export function claudeCodeCommand({ command, args, env }: McpLaunch): string {
  const variables = Object.entries(env).map(([key, value]) => `-e "${key}=${value}"`);
  return ['claude mcp add', NAME, '--scope user', ...variables, '--', ...[command, ...args].map((a) => `"${a}"`)].join(' ');
}

export function claudeDesktopConfig({ command, args, env }: McpLaunch): string {
  const server = Object.keys(env).length > 0 ? { command, args, env } : { command, args };
  return JSON.stringify({ mcpServers: { [NAME]: server } }, null, 2);
}

export function codexConfig({ command, args, env }: McpLaunch): string {
  const lines = [`[mcp_servers.${NAME}]`, `command = ${JSON.stringify(command)}`, `args = [${args.map((a) => JSON.stringify(a)).join(', ')}]`];
  const variables = Object.entries(env).map(([key, value]) => `${key} = ${JSON.stringify(value)}`);
  return [...lines, ...(variables.length > 0 ? ['', `[mcp_servers.${NAME}.env]`, ...variables] : [])].join('\n');
}
