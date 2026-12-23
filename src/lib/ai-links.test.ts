import { describe, expect, it } from 'vitest';
import { CHAT_TARGETS, chatUrl, claudeCodeCommand, claudeDesktopConfig, codexConfig, type ChatTarget } from './ai-links';

const LAUNCH = { command: 'C:\\Program Files\\node.exe', args: ['C:\\app\\bin\\mcp.mjs'], env: {} };
const WITH_ENV = { ...LAUNCH, env: { STAGE_DB: 'D:\\suivi.db' } };

const target = (id: ChatTarget['id']): ChatTarget => {
  const found = CHAT_TARGETS.find((item) => item.id === id);
  if (!found) throw new Error(id);
  return found;
};

describe('chatUrl', () => {
  it('ne prétend pas préremplir une IA dont le site ne le permet pas', () => {
    expect(chatUrl(target('gemini'), 'court')).toEqual({ url: 'https://gemini.google.com/app', prefilled: false });
  });

  it('ouvre toujours une adresse https', () => {
    for (const item of CHAT_TARGETS) expect(new URL(chatUrl(item, 'court').url).protocol).toBe('https:');
  });

  it('préremplit un prompt court et renonce pour un prompt trop long', () => {
    const claude = target('claude');
    expect(chatUrl(claude, 'été & co')).toEqual({ url: 'https://claude.ai/new?q=%C3%A9t%C3%A9%20%26%20co', prefilled: true });
    expect(chatUrl(claude, 'x'.repeat(9000))).toEqual({ url: 'https://claude.ai/new', prefilled: false });
  });
});

describe('configuration MCP', () => {
  it('protège les espaces et les antislashs', () => {
    expect(claudeCodeCommand(LAUNCH)).toBe('claude mcp add r-tracker --scope user -- "C:\\Program Files\\node.exe" "C:\\app\\bin\\mcp.mjs"');
    expect(JSON.parse(claudeDesktopConfig(LAUNCH)).mcpServers['r-tracker']).toEqual({ command: LAUNCH.command, args: LAUNCH.args });
    expect(codexConfig(LAUNCH)).toContain('command = "C:\\\\Program Files\\\\node.exe"');
  });

  it('transmet une base personnalisée', () => {
    expect(claudeCodeCommand(WITH_ENV)).toContain('-e "STAGE_DB=D:\\suivi.db" --');
    expect(JSON.parse(claudeDesktopConfig(WITH_ENV)).mcpServers['r-tracker'].env).toEqual(WITH_ENV.env);
    expect(codexConfig(WITH_ENV)).toContain('[mcp_servers.r-tracker.env]\nSTAGE_DB = "D:\\\\suivi.db"');
  });
});
