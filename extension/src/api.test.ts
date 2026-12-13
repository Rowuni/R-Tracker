import { describe, expect, it } from 'vitest';
import { isJobBoardHost, isLocalBase } from './api';

describe('garde-fous de l’extension', () => {
  it('ne parle qu’à une application sur cet ordinateur', () => {
    expect(isLocalBase('http://localhost:18742')).toBe(true);
    expect(isLocalBase('http://127.0.0.1')).toBe(true);
    expect(isLocalBase('https://pirate.example')).toBe(false);
    expect(isLocalBase('http://localhost.pirate.example')).toBe(false);
    expect(isLocalBase('http://localhost:18742/chemin')).toBe(false);
  });

  it('ne transmet que les liens des sites pris en charge', () => {
    expect(['www.linkedin.com', 'fr.linkedin.com', 'fr.indeed.com', 'www.welcometothejungle.com'].every(isJobBoardHost)).toBe(true);
    expect(['pirate.example', 'linkedin.com.pirate.example', 'notlinkedin.com'].some(isJobBoardHost)).toBe(false);
  });
});
