import { describe, expect, it } from 'vitest';
import { DEFAULT_COLUMNS, createPipeline } from '@shared/pipeline';
import { DEFAULT_PROFILE, type SearchProfile } from '@shared/profile';
import { getPrompt } from '@shared/prompts';
import { demoBackup } from '../../server/demo';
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
    expect(chatUrl(claude, 'été & co')).toEqual({ url: 'https://claude.ai/new?q=%C3%A9t%C3%A9+%26+co', prefilled: true });
    expect(chatUrl(claude, 'x'.repeat(9000))).toEqual({ url: 'https://claude.ai/new', prefilled: false });
  });

  it('transmet le même texte malgré l’adresse raccourcie', () => {
    const text = '## Profil\n- C++ & C#, 100 % : « l’été » https://a.example/?q=1+1;b';
    expect(new URL(chatUrl(target('chatgpt'), text).url).searchParams.get('q')).toBe(text.replace('’', "'"));
  });

  it('préremplit la recherche d’un profil complet, offres suivies comprises', () => {
    const profile: SearchProfile = {
      ...DEFAULT_PROFILE, roles: ['Data engineer', 'Développeur backend'], background: 'Master 2 informatique', city: 'Lyon', transports: ['bike', 'transit'],
      maxTravelMinutes: 45, workModes: ['hybrid', 'remote'], startDate: 'Mars', duration: '6 mois', sectors: ['Énergie', 'Santé'],
    };
    const { applications } = demoBackup(new Date(2026, 11, 23));
    const context = { profile, applications, pipeline: createPipeline(DEFAULT_COLUMNS), today: '2026-12-23' };
    const prompt = getPrompt('search').build(context, { format: 'xlsx', includeKnown: true });
    expect(prompt).toContain('Déjà dans mon suivi');
    for (const id of ['chatgpt', 'claude', 'perplexity'] as const) expect(chatUrl(target(id), prompt).prefilled).toBe(true);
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
