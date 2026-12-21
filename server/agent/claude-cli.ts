import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, join } from 'node:path';

const SERVER = 'r-tracker';
const WEB_TOOLS = 'WebSearch,WebFetch';
/**
 * Sans cela, une page piégée pourrait faire lire à l'agent une adresse de cet ordinateur ou du réseau
 * local. Claude Code compare le nom écrit dans l'adresse : un nom public qui pointe vers une adresse
 * privée n'est pas couvert.
 */
const FORBIDDEN_HOSTS = [
  // « [*] » : toute adresse IPv6 écrite en clair, bouclage et réseau local compris.
  'localhost', '*.localhost', '0.0.0.0', '127.*.*.*', '[::1]', '[*]',
  '10.*.*.*', '192.168.*.*', ...Array.from({ length: 16 }, (_, i) => `172.${16 + i}.*.*`),
  // Lien local, dont les métadonnées des hébergeurs (169.254.169.254).
  '169.254.*.*', '*.local', '*.internal', '*.lan', '*.home.arpa',
  '127.0.0.1',
];
const FORBIDDEN_TOOLS = FORBIDDEN_HOSTS.map((host) => `WebFetch(domain:${host})`);
const MCP_TOOLS = ['get_search_brief', 'add_offers'].map((name) => `mcp__${SERVER}__${name}`);

export interface Invocation {
  file: string;
  args: string[];
  /** cmd.exe : arguments déjà échappés. */
  verbatim: boolean;
}

/**
 * Lancée depuis le Finder ou à l'ouverture de session, l'application ne reçoit qu'un PATH minimal :
 * on regarde aussi où les installateurs habituels déposent Claude Code.
 */
export function usualFolders(platform: NodeJS.Platform, home: string = homedir()): string[] {
  const local = join(home, '.local', 'bin');
  if (platform === 'win32') return [local];
  return [local, '/opt/homebrew/bin', '/usr/local/bin', join(home, '.npm-global', 'bin'), join(home, '.claude', 'local')];
}

export function findClaude(env: NodeJS.ProcessEnv = process.env, platform = process.platform): string | null {
  if (env.STAGE_CLAUDE_BIN) return existsSync(env.STAGE_CLAUDE_BIN) ? env.STAGE_CLAUDE_BIN : null;
  const names = platform === 'win32' ? ['claude.exe', 'claude.cmd'] : ['claude'];
  const path = env.PATH ?? env.Path ?? '';
  const folders = [...path.split(delimiter).filter(Boolean), ...usualFolders(platform)];
  for (const folder of folders) {
    const found = names.map((name) => join(folder, name)).find((file) => existsSync(file));
    if (found) return found;
  }
  return null;
}

/** L'agent lit des pages non fiables : ni fichiers ni terminal, seulement le web et le serveur MCP restreint. */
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

/** Ce dont Claude Code a besoin pour démarrer, se connecter et lancer le serveur MCP. */
const ENV_NAMES = new Set([
  'PATH', 'PATHEXT', 'HOME', 'USERPROFILE', 'HOMEDRIVE', 'HOMEPATH', 'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA',
  'PROGRAMFILES', 'PROGRAMFILES(X86)', 'SYSTEMROOT', 'SYSTEMDRIVE', 'WINDIR', 'COMSPEC', 'TEMP', 'TMP', 'TMPDIR',
  'USER', 'USERNAME', 'LOGNAME', 'SHELL', 'LANG', 'LANGUAGE', 'TERM',
  'HTTP_PROXY', 'HTTPS_PROXY', 'NO_PROXY', 'ALL_PROXY', 'NODE_EXTRA_CA_CERTS', 'SSL_CERT_FILE', 'SSL_CERT_DIR',
  'DO_NOT_TRACK',
]);
/** DISABLE_ : refus de la télémétrie et des rapports d'erreur, à respecter. */
const ENV_PREFIXES = ['LC_', 'XDG_', 'ANTHROPIC_', 'CLAUDE_', 'DISABLE_', 'VERTEX_REGION_', 'STAGE_'];

/**
 * L'agent lit des pages non fiables et son exécutable vient du PATH : il ne reçoit pas les jetons
 * (GitHub, npm, cloud…) qui traînent dans l'environnement.
 */
export function agentEnv(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const prefixes = [
    ...ENV_PREFIXES,
    ...(env.CLAUDE_CODE_USE_BEDROCK ? ['AWS_'] : []),
    ...(env.CLAUDE_CODE_USE_VERTEX ? ['GOOGLE_', 'CLOUD_ML_'] : []),
    ...(env.CLAUDE_CODE_USE_FOUNDRY ? ['AZURE_'] : []),
  ];
  return Object.fromEntries(Object.entries(env).filter(([name]) => {
    const upper = name.toUpperCase();
    // CLAUDECODE : permet de chercher quand l'application a été démarrée depuis Claude Code.
    if (upper === 'CLAUDECODE' || upper === 'STAGE_API_TOKEN') return false;
    return ENV_NAMES.has(upper) || prefixes.some((prefix) => upper.startsWith(prefix));
  }));
}

/** cmd.exe remplace %NOM% même entre guillemets, et un retour à la ligne termine la commande. */
const CMD_UNSAFE = /%[^%]*%|[\r\n]/;

export function toInvocation(file: string, args: readonly string[]): Invocation {
  if (/\.[cm]?js$/i.test(file)) return { file: process.execPath, args: [file, ...args], verbatim: false };
  if (!/\.(cmd|bat)$/i.test(file)) return { file, args: [...args], verbatim: false };
  if ([file, ...args].some((arg) => CMD_UNSAFE.test(arg))) throw new Error('Argument refusé : cmd.exe l’interpréterait.');
  const line = [file, ...args].map((arg) => `"${arg.replaceAll('"', '""')}"`).join(' ');
  return { file: process.env.ComSpec ?? 'cmd.exe', args: ['/d', '/s', '/c', `"${line}"`], verbatim: true };
}
