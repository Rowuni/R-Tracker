import { describe, expect, it } from 'vitest';
import { TRIAL_KINDS } from '@shared/trials';
import { COMMANDS, COMMAND_INFO, TRIAL_INFO, complete, findSeason, findSong, findTrial, parseCommand } from './console';
import { CITY_SONGS } from './core/hours';

describe('console', () => {
  it.each([
    ['FPS', 'fps'], ['  Stats ', 'stats'], ['noclip', 'noclip'], ['Débloquer', 'unlock'], ['?', 'help'], ['/aide', 'help'], ['où', 'where'], ['voiture camaro', 'car'], ['tuto', 'tour'], ['recommencer oui', 'restart'],
  ])('comprend « %s »', (line, id) => {
    expect(parseCommand(line)?.id).toBe(id);
  });

  it('sépare le nom de la suite, et lit les nombres à la française', () => {
    expect(parseCommand('tp 12 -4,5')).toEqual({ id: 'tp', argument: '12 -4,5', numbers: [12, -4.5] });
    expect(parseCommand('tp Boréal Labs')).toEqual({ id: 'tp', argument: 'Boréal Labs', numbers: [] });
  });

  it.each(['', '   ', 'rien', 'fpss'])('ne reconnaît pas « %s »', (line) => {
    expect(parseCommand(line)).toBeNull();
  });

  it('trouve une base par son nom, dans les deux langues', () => {
    expect(findTrial('2500')).toBe('large');
    expect(findTrial('Vierge')).toBe('empty');
    expect(findTrial('rejected')).toBe('closed');
    expect(findTrial('inconnue')).toBeNull();
  });

  it('reconnaît un moment de la journée, avec ou sans accent', () => {
    expect(['Matin', 'après-midi', 'soirée', 'soir', 'NUIT', 'evening'].map(findSong)).toEqual((['morning', 'afternoon', 'evening', 'evening', 'night', 'evening'] as const).map((period) => CITY_SONGS[period]));
    expect(['', 'ville', 'midi'].map(findSong)).toEqual([null, null, null]);
  });

  it('reconnaît un lieu qui a sa musique', () => {
    expect(['maison', 'emploi', 'Mairie', 'poste', 'café', 'atelier'].map((name) => findSong(name)?.name)).toEqual([undefined, undefined, 'Mairie', undefined, undefined, undefined]);
  });

  it('reconnaît une saison dans les deux langues', () => {
    expect(['Hiver', 'printemps', 'été', 'ete', 'autumn', 'fall', 'mousson', ''].map(findSeason)).toEqual(['winter', 'spring', 'summer', 'summer', 'autumn', 'autumn', null, null]);
  });

  it('complète une commande ou une base', () => {
    expect(complete('noc')).toBe('noclip');
    expect(complete('vit')).toBe('vitesse ');
    expect(complete('base ent')).toBe('base entretiens');
    expect(complete('zzz')).toBeNull();
    expect(complete('tp ent')).toBeNull();
  });

  it('ne donne pas deux sens au même nom', () => {
    const commands = COMMANDS.flatMap((id) => [...new Set(COMMAND_INFO[id].names)]);
    const bases = TRIAL_KINDS.flatMap((kind) => [...new Set(TRIAL_INFO[kind].names)]);
    expect(new Set(commands).size).toBe(commands.length);
    expect(new Set(bases).size).toBe(bases.length);
  });
});
