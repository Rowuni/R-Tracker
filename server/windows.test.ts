import { describe, expect, it } from 'vitest';
import { windowsProgram } from './windows';

describe('programmes de Windows', () => {
  it('sont lancés par leur chemin complet', () => {
    expect(windowsProgram('System32\\reg.exe', { SystemRoot: 'C:\\Windows' })).toBe('C:\\Windows\\System32\\reg.exe');
    expect(windowsProgram('explorer.exe', { windir: 'D:\\Win' })).toBe('D:\\Win\\explorer.exe');
  });

  it('retombent sur leur nom sans dossier de Windows connu', () => {
    expect(windowsProgram('System32\\reg.exe', {})).toBe('reg.exe');
  });
});
