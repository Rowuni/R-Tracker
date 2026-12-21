import { describe, expect, it } from 'vitest';
import { DEFAULT_BOUNDS, externalUrl, isAppUrl, withApiToken, restoreBounds, titleBarColors } from './window';

const APP = 'http://localhost:18742';

describe('navigation dans la fenêtre', () => {
  it('reste dans la fenêtre pour les pages de R-Tracker', () => {
    expect(isAppUrl(`${APP}/candidatures/12?tab=notes`, APP)).toBe(true);
    expect(isAppUrl(APP, APP)).toBe(true);
  });

  it('sort de la fenêtre pour tout autre site, port ou protocole', () => {
    expect(isAppUrl('https://www.welcometothejungle.com/fr/jobs', APP)).toBe(false);
    expect(isAppUrl('http://localhost:5173/', APP)).toBe(false);
    expect(isAppUrl('http://127.0.0.1:18742/', APP)).toBe(false);
    expect(isAppUrl('pas une adresse', APP)).toBe(false);
  });

  it('ne confie au système que les liens web et les e-mails', () => {
    expect(externalUrl('https://example.com/offre?id=1')).toBe('https://example.com/offre?id=1');
    expect(externalUrl('http://example.com')).toBe('http://example.com/');
    expect(externalUrl('mailto:rh@example.com')).toBe('mailto:rh@example.com');
    for (const url of ['file:///C:/Windows/System32/calc.exe', 'javascript:alert(1)', 'ms-settings:', 'smb://serveur/partage', '\\\\serveur\\partage', 'n’importe quoi']) {
      expect(externalUrl(url)).toBeNull();
    }
  });
});

describe('taille et position de la fenêtre', () => {
  const screen = [{ x: 0, y: 0, width: 1920, height: 1040 }];

  it('reprend la taille et la position enregistrées', () => {
    expect(restoreBounds({ x: 100, y: 50, width: 1000, height: 700, maximized: true }, screen)).toEqual({ x: 100, y: 50, width: 1000, height: 700, maximized: true });
  });

  it('recentre une fenêtre restée sur un écran débranché', () => {
    expect(restoreBounds({ x: 2500, y: 100, width: 1000, height: 700 }, screen)).toEqual({ width: 1000, height: 700, maximized: false });
    // Barre de titre au-dessus de l'écran : impossible à attraper.
    expect(restoreBounds({ x: 100, y: -500, width: 1000, height: 700 }, screen)).toEqual({ width: 1000, height: 700, maximized: false });
  });

  it('accepte une fenêtre sur un second écran', () => {
    const two = [...screen, { x: -1280, y: 0, width: 1280, height: 1000 }];
    expect(restoreBounds({ x: -1200, y: 20, width: 900, height: 600 }, two)).toMatchObject({ x: -1200, y: 20 });
  });

  it('retombe sur la taille par défaut pour un fichier absent ou abîmé', () => {
    expect(restoreBounds(undefined, screen)).toEqual(DEFAULT_BOUNDS);
    expect(restoreBounds({ width: 'grand' }, screen)).toEqual(DEFAULT_BOUNDS);
    expect(restoreBounds({ width: 10, height: 10 }, screen)).toEqual(DEFAULT_BOUNDS);
  });

  it('ne dépasse pas l’écran le plus grand', () => {
    expect(restoreBounds({ width: 5000, height: 3000 }, screen)).toEqual({ width: 1920, height: 1040, maximized: false });
  });
});

describe('couleurs de la barre de titre', () => {
  it('reprend le fond de l’interface, avec des symboles lisibles dessus', () => {
    expect(titleBarColors('#f3f4f6')).toEqual({ color: '#f3f4f6', symbolColor: '#3f3f46' });
    expect(titleBarColors('#0f1114')).toEqual({ color: '#0f1114', symbolColor: '#e4e4e7' });
  });

  it('accepte la notation courte et les majuscules', () => {
    expect(titleBarColors('#FFF')).toEqual({ color: '#ffffff', symbolColor: '#3f3f46' });
  });

  it('ignore une couleur absente ou inattendue', () => {
    expect(titleBarColors(null)).toBeNull();
    expect(titleBarColors('rouge')).toBeNull();
    expect(titleBarColors('#12345')).toBeNull();
    expect(titleBarColors('url(javascript:alert(1))')).toBeNull();
  });
});

describe('jeton de l’application', () => {
  const BASE = 'http://localhost:18742';

  it('est ajouté aux requêtes vers l’application, à la place de l’en-tête de la page', () => {
    expect(withApiToken(`${BASE}/api/settings`, { Accept: '*/*', 'X-R-Tracker': '1' }, BASE, 'secret'))
      .toEqual({ Accept: '*/*', 'x-r-tracker': 'secret' });
  });

  it('ne part jamais ailleurs', () => {
    for (const url of ['https://example.com/api', 'http://localhost:3000/api', 'http://127.0.0.1:18742/api', 'pas une adresse']) {
      expect(withApiToken(url, { 'x-r-tracker': '1' }, BASE, 'secret')).toEqual({ 'x-r-tracker': '1' });
    }
  });
});
