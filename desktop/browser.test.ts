import { describe, expect, it } from 'vitest';
import { BROWSER_PARTITION } from '../shared/browser';
import { browserUserAgent, guestAllowed, guestPreferences, isWebUrl, withoutPasskeys } from './browser';

describe('navigateur du jeu', () => {
  it('n’ouvre que des pages web, dans sa propre session', () => {
    expect(guestAllowed({ src: 'https://example.com/offre', partition: BROWSER_PARTITION })).toBe(true);
    expect(guestAllowed({ src: 'about:blank', partition: BROWSER_PARTITION })).toBe(true);
    expect(guestAllowed({ src: 'https://example.com/offre', partition: '' })).toBe(false);
    expect(guestAllowed({ src: 'https://example.com/offre' })).toBe(false);
    for (const src of ['file:///C:/Windows/win.ini', 'javascript:alert(1)', 'data:text/html,x', '', undefined]) {
      expect(guestAllowed({ src, partition: BROWSER_PARTITION })).toBe(false);
    }
  });

  it('impose ses protections, quoi que demande la page', () => {
    const imposed = guestPreferences({ preload: 'C:/piege.js', preloadURL: 'file:///piege.js', nodeIntegration: true, contextIsolation: false, sandbox: false, webSecurity: false, partition: 'autre' });
    expect(imposed).toMatchObject({ nodeIntegration: false, contextIsolation: true, sandbox: true, webSecurity: true, partition: BROWSER_PARTITION });
    expect(imposed).not.toHaveProperty('preload');
    expect(imposed).not.toHaveProperty('preloadURL');
  });

  it('n’annonce aucune clé d’accès, même si le site en demande', () => {
    expect(guestPreferences({ disableBlinkFeatures: '' })).toMatchObject({ disableBlinkFeatures: 'WebAuth' });
    const refused = 'publickey-credentials-get=(), publickey-credentials-create=()';
    expect(withoutPasskeys()).toEqual({ 'Permissions-Policy': [refused] });
    expect(withoutPasskeys({ 'content-type': ['text/html'], 'permissions-policy': ['camera=()', 'publickey-credentials-get=*'] }))
      .toEqual({ 'content-type': ['text/html'], 'Permissions-Policy': [`camera=(), publickey-credentials-get=*, ${refused}`] });
  });

  it('se présente comme Chrome', () => {
    expect(browserUserAgent('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) R-Tracker/3.1.0 Chrome/140.0.0.0 Electron/45.8.2 Safari/537.36'))
      .toBe('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36');
  });

  it('reconnaît une adresse web', () => {
    expect(isWebUrl('http://example.com')).toBe(true);
    expect(isWebUrl('mailto:rh@example.com')).toBe(false);
    expect(isWebUrl('n’importe quoi')).toBe(false);
  });
});
