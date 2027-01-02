import { describe, expect, it } from 'vitest';
import { issueUrl, mailUrl, reportText, systemName, type BugReport } from './bug-report';

const report: BugReport = { what: ' Le renard & le pont ', version: '3.1.0', system: 'Windows, Electron 45', details: '60 FPS' };

describe('signaler un bug', () => {
  it('remplit le formulaire GitHub du dépôt', () => {
    const url = new URL(issueUrl(report));
    expect(url.pathname).toMatch(/\/issues\/new$/);
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ template: 'bug_report.yml', what: 'Le renard & le pont', version: '3.1.0', system: 'Windows, Electron 45', logs: '60 FPS' });
  });

  it('prépare un e-mail lisible', () => {
    const url = new URL(mailUrl(report));
    expect(url.protocol).toBe('mailto:');
    expect(url.searchParams.get('body')).toBe(reportText(report));
  });

  it('raccourcit un très long texte', () => {
    expect(issueUrl({ ...report, what: 'a'.repeat(9000) }).length).toBeLessThan(3000);
  });

  it.each([
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) r-tracker/3.1.0 Chrome/142.0.0.0 Electron/45.0.0 Safari/537.36', 'Windows, Electron 45'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0', 'Windows, Edge 142'],
    ['Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0', 'Linux, Firefox 145'],
    ['', ''],
  ])('résume le système', (agent, name) => {
    expect(systemName(agent)).toBe(name);
  });
});
