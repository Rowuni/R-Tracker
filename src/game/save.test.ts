import { describe, expect, it, vi } from 'vitest';
import { PORTALS, samePage, toAddress } from './address';
import { DEFAULT_KEYS } from './core/keys';
import { ROCKETS, WARES, buy, endTrial, hatUnlocked, keepWhereabouts, loadSave, parseSave, purse, restartSave, startTrial, updateSave, type WareId } from './save';
import { sumTally } from './tally';

describe('partie enregistrée', () => {
  it('commence avec des valeurs par défaut', () => {
    expect(parseSave(null)).toMatchObject({ view: 'follow', hat: 'none', time: 'cycle', met: false, position: null, ducklings: [] });
  });

  it.each(['{abîmé', '12', 'null', '"texte"', '[]'])('recommence quand la partie est illisible : %s', (raw) => {
    expect(parseSave(raw)).toEqual(parseSave(null));
  });

  it('garde ce qui dort au garage, sauf un véhicule qui n’existe pas', () => {
    expect(parseSave(JSON.stringify({ plan: 4, garage: 5 })).garage).toBe(5);
    expect(parseSave(JSON.stringify({ plan: 4, garage: 99 })).garage).toBeNull();
  });

  it('commence à compter dans une partie d’avant, et complète les compteurs qui manquent', () => {
    expect(parseSave(JSON.stringify({ plan: 4 }))).toMatchObject({ tally: { walked: 0, seconds: 0 }, visited: {} });
    const save = parseSave(JSON.stringify({ plan: 4, tally: { walked: 812.4 }, visited: { 1: ['talweg'] } }));
    expect(save).toMatchObject({ tally: { walked: 812.4, driven: 0 }, visited: { 1: ['talweg'] } });
    expect(parseSave(JSON.stringify({ plan: 4, tally: { walked: 'loin' }, hat: 'cap' }))).toMatchObject({ tally: { walked: 0 }, hat: 'cap' });
  });

  it('ajoute les derniers pas à ceux déjà enregistrés', () => {
    startTrial();
    const engine = { outside: { x: 1, z: 2, yaw: 0 }, takeTally: () => sumTally({ walked: 40, jumps: 1 }) };
    keepWhereabouts(engine);
    keepWhereabouts(engine);
    expect(loadSave()).toMatchObject({ position: { x: 1, z: 2 }, tally: { walked: 80, jumps: 2 } });
    endTrial();
  });

  it('ne perd que les champs abîmés', () => {
    const save = parseSave(JSON.stringify({ plan: 4, view: 'iso', hat: 'inconnu', lots: { 1: { talweg: 4 } }, position: { x: 'loin' }, grapes: { day: '2026-11-12', found: [2], total: 9 } }));
    expect(save).toMatchObject({ view: 'iso', hat: 'none', lots: { 1: { talweg: 4 } }, position: null, grapes: { total: 9 } });
  });

  it('reprend le compte des mandarines d’une ancienne partie', () => {
    const mandarins = { day: '2026-11-12', found: [2], total: 9 };
    expect(parseSave(JSON.stringify({ mandarins })).grapes).toEqual(mandarins);
    expect(parseSave(JSON.stringify({ mandarins, grapes: { ...mandarins, total: 12 } })).grapes.total).toBe(12);
  });

  it('garde l’objectif suivi et la taille du plan, sinon les valeurs de départ', () => {
    expect(parseSave(JSON.stringify({ tracked: 'apply', minimap: 'large' }))).toMatchObject({ tracked: 'apply', minimap: 'large' });
    expect(parseSave(JSON.stringify({ tracked: 'inconnu', minimap: 'géant' }))).toMatchObject({ tracked: null, minimap: 'small' });
  });

  it('redistribue les adresses quand les rues changent, sans déshabiller le renard une seconde fois', () => {
    const save = parseSave(JSON.stringify({ plan: 3, lots: { 1: { ici: 12 } }, position: { x: 400, z: -300, yaw: 1 }, scarf: 'france', hat: 'cap' }));
    expect(save).toMatchObject({ plan: 4, lots: {}, sizes: {}, position: null, scarf: 'france', hat: 'cap' });
  });

  it('redistribue les adresses et déshabille le renard quand la ville change de plan, sans rien lui reprendre', () => {
    const old = { plan: 2, lots: { 1: { ici: 12 } }, position: { x: 400, z: -300, yaw: 1 }, scarf: 'france', hat: 'cap', coat: 'silver', owned: ['coat-silver'], rockets: 4 };
    const save = parseSave(JSON.stringify(old));
    expect(save).toMatchObject({ lots: {}, position: null, scarf: 'none', hat: 'none', coat: 'fox', owned: ['coat-silver'], rockets: 4 });
    // Une seule fois : ensuite, adresses et tenue sont gardées.
    const worn = { ...save, lots: { 1: { ici: 3 } }, scarf: 'france' };
    expect(parseSave(JSON.stringify(worn))).toMatchObject({ lots: { 1: { ici: 3 } }, scarf: 'france' });
  });

  it('commence sans rien sur soi', () => {
    expect(parseSave(null)).toMatchObject({ scarf: 'none', hat: 'none', coat: 'fox' });
  });

  it('retire un chapeau qui n’a pas été offert', () => {
    expect(parseSave(JSON.stringify({ plan: 4, hat: 'mandarin' })).hat).toBe('none');
    expect(parseSave(JSON.stringify({ plan: 4, hat: 'mandarin', gift: true })).hat).toBe('mandarin');
  });
});

describe('chapeaux', () => {
  const start = { level: 1, grapes: 0, ducklings: 0, gift: false, owned: [] };
  it('se gagnent par le niveau, les raisins, les canetons ou le sage', () => {
    expect(hatUnlocked('none', start)).toBe(true);
    expect(hatUnlocked('mandarin', start)).toBe(false);
    expect(hatUnlocked('mandarin', { ...start, gift: true })).toBe(true);
    expect(hatUnlocked('crown', start)).toBe(false);
    expect(hatUnlocked('crown', { ...start, level: 10 })).toBe(true);
    expect(hatUnlocked('flower', { ...start, grapes: 10 })).toBe(true);
    expect(hatUnlocked('pirate', { ...start, ducklings: 4 })).toBe(false);
    expect(hatUnlocked('pirate', { ...start, ducklings: 5 })).toBe(true);
    expect(hatUnlocked('propeller', { ...start, level: 99, grapes: 999 })).toBe(false);
    expect(hatUnlocked('propeller', { ...start, owned: ['hat-propeller'] })).toBe(true);
  });
});

describe('marché aux raisins', () => {
  const ware = (id: WareId) => WARES.find((w) => w.id === id)!;
  const rich = (total: number) => ({ ...parseSave(null), grapes: { day: '', found: [], total } });

  it('vend une écharpe, la noue, et garde le total ramassé', () => {
    const before = rich(8);
    const after = { ...before, ...buy(before, ware('scarf-red')) };
    expect(after).toMatchObject({ scarf: 'red', owned: ['scarf-red'], spent: 5, grapes: { total: 8 } });
    expect(purse(after)).toBe(3);
  });

  it('refuse ce qui est trop cher ou déjà acheté', () => {
    expect(buy(rich(4), ware('scarf-red'))).toBeNull();
    expect(buy({ ...rich(50), owned: ['scarf-red'] }, ware('scarf-red'))).toBeNull();
  });

  it('vend la casquette à hélice, la coiffe, et la garde au rechargement', () => {
    const before = rich(31);
    const after = { ...before, ...buy(before, ware('hat-propeller')) };
    expect(after).toMatchObject({ hat: 'propeller', owned: ['hat-propeller'] });
    expect(parseSave(JSON.stringify(after)).hat).toBe('propeller');
    expect(parseSave(JSON.stringify({ ...after, owned: [] })).hat).toBe('none');
  });

  it('vend les fusées par trois, autant de fois qu’on veut', () => {
    const before = rich(10);
    const once = { ...before, ...buy(before, ware('rocket')) };
    const twice = { ...once, ...buy(once, ware('rocket')) };
    expect(twice).toMatchObject({ owned: [], rockets: ROCKETS * 2 });
    expect(purse(twice)).toBe(8);
  });
});

describe('nouvelle partie', () => {
  it('efface les trouvailles, pas les réglages ni les adresses', () => {
    const lots = { 1: { talweg: 4 } };
    const store = new Map([['r-tracker:game', JSON.stringify({ plan: 4, lots, hat: 'cap', met: true, trained: 3, rockets: 2, music: false, grapes: { day: '', found: [], total: 40 } })]]);
    vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value) });
    restartSave();
    expect(loadSave()).toMatchObject({ lots, hat: 'none', met: false, trained: 0, rockets: 0, music: false, grapes: { total: 0 } });
    vi.unstubAllGlobals();
  });
});

describe('partie d’essai', () => {
  it('ne touche pas à la vraie partie', () => {
    const store = new Map([['r-tracker:game', JSON.stringify({ plan: 4, hat: 'cap', keys: { ...DEFAULT_KEYS, map: 'KeyP' } })]]);
    vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value) });
    updateSave({ season: 'spring', falling: false });
    startTrial();
    expect(loadSave()).toMatchObject({ hat: 'none', met: true, keys: { map: 'KeyP' }, season: 'spring', falling: false });
    updateSave({ hat: 'crown' });
    expect(loadSave().hat).toBe('crown');
    endTrial();
    expect(loadSave().hat).toBe('cap');
    vi.unstubAllGlobals();
  });
});

describe('barre d’adresse du navigateur', () => {
  it.each([
    ['example.com/offres', 'https://example.com/offres'],
    [' https://example.com/a?b=1 ', 'https://example.com/a?b=1'],
    ['http://example.com', 'http://example.com/'],
  ])('ouvre l’adresse %s', (typed, url) => {
    expect(toAddress(typed)).toBe(url);
  });

  it.each(['data engineer lyon', 'stage', 'javascript:alert(1)', 'file:///C:/Windows', 'c++ & rust'])('cherche « %s »', (typed) => {
    expect(toAddress(typed)).toBe(`https://duckduckgo.com/?q=${encodeURIComponent(typed)}`);
  });

  it('ignore une saisie vide ou une adresse impossible', () => {
    expect(toAddress('   ')).toBeNull();
    expect(toAddress('https://')).toBeNull();
  });

  it('protège les mots cherchés dans l’adresse des sites d’offres', () => {
    for (const portal of PORTALS) {
      const url = new URL(portal.url('r&d #1', 'Aix & Marseille'));
      expect(url.protocol).toBe('https:');
      expect(url.hash).toBe('');
      if (url.search !== '') expect([...url.searchParams.values()].join(' ')).toContain('r&d #1');
    }
  });
});

describe('page de l’annonce', () => {
  const offer = 'https://www.example.com/offres/42?lang=fr';
  it.each([
    'https://example.com/offres/42/?lang=fr',
    'https://www.example.com/offres/42?lang=fr&utm_source=mail#postuler',
  ])('reconnaît %s', (url) => {
    expect(samePage(url, offer)).toBe(true);
  });

  it.each(['https://www.example.com/', 'https://www.example.com/offres/43?lang=fr', 'https://autre.example/offres/42?lang=fr', '', 'about:blank'])('ne confond pas avec « %s »', (url) => {
    expect(samePage(url, offer)).toBe(false);
  });

  it('distingue deux annonces séparées par un paramètre', () => {
    expect(samePage('https://example.com/voir?id=1', 'https://example.com/voir?id=2')).toBe(false);
    expect(samePage('', '')).toBe(false);
  });
});
