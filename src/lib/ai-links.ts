import type { McpLaunch } from '@shared/assistant';
import { t } from '@/lib/i18n';

/** Au-delà, certains navigateurs et serveurs tronquent ou refusent l'adresse : on se contente du presse-papiers. */
const MAX_URL_LENGTH = 7500;

export interface ChatTarget {
  id: 'claude' | 'chatgpt';
  label: string;
  home: string;
  withPrompt: (encoded: string) => string;
}

export const CHAT_TARGETS: readonly ChatTarget[] = [
  { id: 'claude', label: t('Claude'), home: 'https://claude.ai/new', withPrompt: (q) => `https://claude.ai/new?q=${q}` },
  { id: 'chatgpt', label: t('ChatGPT'), home: 'https://chatgpt.com/', withPrompt: (q) => `https://chatgpt.com/?q=${q}` },
];

/** Adresse ouvrant une conversation préremplie, ou la page d'accueil si le prompt est trop long. */
export function chatUrl(target: ChatTarget, prompt: string): { url: string; prefilled: boolean } {
  const url = target.withPrompt(encodeURIComponent(prompt));
  return url.length <= MAX_URL_LENGTH ? { url, prefilled: true } : { url: target.home, prefilled: false };
}

const NAME = 'r-tracker';

/** Commande à coller dans un terminal pour déclarer le serveur dans Claude Code. */
export function claudeCodeCommand({ command, args, env }: McpLaunch): string {
  const variables = Object.entries(env).map(([key, value]) => `-e "${key}=${value}"`);
  return ['claude mcp add', NAME, '--scope user', ...variables, '--', ...[command, ...args].map((a) => `"${a}"`)].join(' ');
}

/** Bloc à fusionner dans claude_desktop_config.json. */
export function claudeDesktopConfig({ command, args, env }: McpLaunch): string {
  const server = Object.keys(env).length > 0 ? { command, args, env } : { command, args };
  return JSON.stringify({ mcpServers: { [NAME]: server } }, null, 2);
}

/** Bloc à ajouter à ~/.codex/config.toml. Les chaînes JSON sont des chaînes TOML valides. */
export function codexConfig({ command, args, env }: McpLaunch): string {
  const lines = [`[mcp_servers.${NAME}]`, `command = ${JSON.stringify(command)}`, `args = [${args.map((a) => JSON.stringify(a)).join(', ')}]`];
  const variables = Object.entries(env).map(([key, value]) => `${key} = ${JSON.stringify(value)}`);
  return [...lines, ...(variables.length > 0 ? ['', `[mcp_servers.${NAME}.env]`, ...variables] : [])].join('\n');
}
