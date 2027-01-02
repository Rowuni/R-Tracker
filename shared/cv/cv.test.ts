import { describe, expect, it } from 'vitest';
import { DEMO_CV } from '../../server/demo-cv';
import { PIPELINE } from '../../test/fixtures';
import { DEFAULT_PROFILE, PROFILE_LIST_LIMITS, type SearchProfile } from '../profile';
import { cvReviewPrompt } from '../prompts/cv';
import { hasEmail, hasPhone, withoutContact } from './contact';
import { hasDate, withoutDates } from './dates';
import { documentText } from './docx';
import { pageText, type TextItem } from './layout';
import { cleanText, isReadable, type CvContent } from './model';
import { parseCv, type CvSection } from './parse';
import { proposeProfile, type ProposalField } from './proposals';
import { reviewCv } from './review';
import { soughtContracts, titleRole } from './title';

const profile = (changes: Partial<SearchProfile> = {}): SearchProfile => ({ ...DEFAULT_PROFILE, ...changes });
const cvOf = (text: string, changes: Partial<CvContent> = {}): CvContent => ({ fileName: 'Camille Exemple.pdf', pages: 1, columns: false, text, layout: null, ...changes });
const item = (x: number, y: number, text: string, width = text.length * 5): TextItem => ({ x, y, text, width, height: 10 });

describe('ordre de lecture d’une page', () => {
  const left = ['Contact', 'camille@example.org', 'Lyon', 'Langues', 'Anglais courant'].map((text, i) => item(40, 700 - i * 20, text));
  const right = ['Expériences', 'Stage data analyst chez Verdanta', 'Tableaux de bord de production', 'Formation', 'Master informatique'].map((text, i) => item(240, 700 - i * 20, text));

  it('lit une colonne après l’autre, sous l’en-tête', () => {
    const header = item(40, 760, 'Camille Exemple, data analyst en recherche de stage', 400);
    const { lines, columns } = pageText([...right, header, ...left]);
    expect(columns).toBe(true);
    expect(lines).toEqual([header, ...left, ...right].map((i) => i.text));
  });

  it('commence par la colonne du nom, écrit en plus grand', () => {
    const name = { ...item(240, 760, 'Camille Exemple'), height: 22 };
    expect(pageText([...left, name, ...right]).lines).toEqual([name, ...right, ...left].map((i) => i.text));
  });

  it('sépare des dates alignées à droite d’une barre latérale serrée', () => {
    const main = [700, 680, 660, 640, 620].flatMap((y) => [item(40, y, 'Une ligne d’expérience assez longue'), item(330, y, '2024 - 2025', 55)]);
    const side = left.map((i) => ({ ...i, x: 399 }));
    const { lines, columns } = pageText([...main, ...side]);
    expect(columns).toBe(true);
    expect(lines).toEqual([...Array.from({ length: 5 }, () => 'Une ligne d’expérience assez longue · 2024 - 2025'), ...left.map((i) => i.text)]);
  });

  it('ne prend pas des dates alignées à droite pour une colonne', () => {
    const rows = [700, 680, 660, 640, 620].flatMap((y) => [item(40, y, 'Une ligne d’expérience assez longue pour un CV'), item(480, y, '2024 - 2025')]);
    const { lines, columns } = pageText(rows);
    expect(columns).toBe(false);
    expect(lines).toHaveLength(5);
    expect(lines[0]).toBe('Une ligne d’expérience assez longue pour un CV · 2024 - 2025');
  });

  it('recolle les morceaux d’un même mot et sépare les mots', () => {
    expect(pageText([item(40, 700, 'Déve', 20), item(60, 700, 'loppeur', 35), item(98, 700, 'web', 15)]).lines).toEqual(['Développeur web']);
    expect(pageText([]).lines).toEqual([]);
  });
});

describe('texte d’un document Word', () => {
  it('garde paragraphes, tabulations et caractères spéciaux', () => {
    const xml = '<w:p><w:r><w:t>R&amp;D</w:t><w:tab/><w:t xml:space="preserve">&#233;t&#xE9; </w:t></w:r></w:p><w:p><w:t>&inconnu;</w:t></w:p>';
    expect(documentText(xml)).toEqual({ text: 'R&D été \n&inconnu;\n', columns: false, hidden: [] });
  });

  it('ne lit qu’une fois une zone de texte, et la signale', () => {
    const box = '<w:txbxContent><w:p><w:t>Contact</w:t></w:p></w:txbxContent>';
    const { text, columns } = documentText(`<mc:AlternateContent><mc:Choice>${box}</mc:Choice><mc:Fallback>${box}</mc:Fallback></mc:AlternateContent>`);
    expect(text.match(/Contact/g)).toHaveLength(1);
    expect(columns).toBe(true);
  });

  it('reconnaît colonnes et tableaux de mise en page, pas un cadre à une cellule', () => {
    const cell = (text: string) => `<w:tc><w:p><w:t>${text}</w:t></w:p></w:tc>`;
    expect(documentText(`<w:tbl><w:tr>${cell('a')}${cell('b')}</w:tr></w:tbl>`).columns).toBe(true);
    expect(documentText(`<w:tbl><w:tr>${cell('a')}${cell(' ')}</w:tr></w:tbl>`).columns).toBe(false);
    expect(documentText('<w:sectPr><w:cols w:space="708" w:num="2"/></w:sectPr>').columns).toBe(true);
  });
});

describe('nettoyage', () => {
  it('retire icônes, caractères invisibles et lignes vides', () => {
    expect(cleanText('\uE001 camille@example.org\n\n • \n  Ly\u00ADon  ')).toBe('camille@example.org\nLyon');
  });

  it('refuse un scan et une police illisible', () => {
    expect(isReadable('Page 1')).toBe(false);
    expect(isReadable('\uE001\uE002\uE003 mot '.repeat(30))).toBe(false);
    expect(isReadable('un mot après un autre '.repeat(10))).toBe(true);
  });
});

describe('rubriques', () => {
  const sectionOf = (text: string): CvSection | null => {
    const [line] = parseCv({ text });
    return line.heading ? line.section : null;
  };

  it.each<[string, CvSection]>([
    ['EXPÉRIENCES PROFESSIONNELLES', 'experience'], ['Parcours professionnel', 'experience'], ['Work Experience', 'experience'], ['Stages et alternances', 'experience'],
    ['Parcours académique', 'education'], ['Formation et diplômes :', 'education'], ['Education', 'education'],
    ['Compétences professionnelles', 'skills'], ['Technical skills', 'skills'], ['Savoir-faire', 'skills'],
    ['Langues', 'languages'], ['À propos de moi', 'profile'], ['Centres d’intérêt', 'other'],
    ['Langues étrangères', 'languages'], ['Langues vivantes', 'languages'], ['Compétences linguistiques', 'languages'], ['Études supérieures', 'education'], ['Diplômes obtenus', 'education'], ['Expérience en entreprise', 'experience'],
    ['Expérience professionnelle (2 ans)', 'experience'], ['Qualifications', 'education'], ['Stack technique', 'skills'], ['Parcours', 'experience'],
    ['E X P É R I E N C E S', 'experience'], ['P R O J E T S', 'projects'],
  ])('reconnaît « %s »', (text, section) => expect(sectionOf(text)).toBe(section));

  it.each(['Formation Python avancée', 'Projet de fin d’études avec Acme', 'Camille Exemple', 'A B C D E F', 'Professionnel'])('ne prend pas « %s » pour un titre', (text) => {
    expect(sectionOf(text)).toBeNull();
  });

  it('lit une rubrique écrite sur une seule ligne, puis reprend la précédente', () => {
    const lines = parseCv({ text: 'Expériences\nLangues : anglais, espagnol\nVente, Acme' });
    expect(lines.map((line) => line.section)).toEqual(['experience', 'languages', 'experience']);
  });
});

describe('dates et coordonnées', () => {
  it.each([
    ['Stage data, Acme, avril à août 2025', 'Stage data, Acme'], ['2022 - 2025 : Licence de biologie', 'Licence de biologie'],
    ['Vendeuse (depuis mars 2023)', 'Vendeuse'], ['Data analyst, 01/2024 - aujourd’hui', 'Data analyst'], ['Intern, Sept. 2024 to present', 'Intern'],
  ])('retire la date de « %s »', (text, rest) => {
    expect(hasDate(text)).toBe(true);
    expect(withoutDates(text)).toBe(rest);
  });

  it('ne touche ni une ville ni un nombre', () => {
    expect(withoutDates('Marseille, équipe de 12 personnes')).toBe('Marseille, équipe de 12 personnes');
    expect(hasDate('1500 clients')).toBe(false);
  });

  it('distingue un téléphone d’une période', () => {
    expect(['06 00 00 00 00', '+33 6 00 00 00 00', '+33 (0)6.00.00.00.00', '0600000000'].every(hasPhone)).toBe(true);
    expect(['2022 - 2025', '01/2024 - 06/2025', '69003 Lyon'].some(hasPhone)).toBe(false);
  });

  it.each([
    '01.2024-06.2025', '09-2023 06-2024', '01.09.2024-30.06.2025', '01-09-2024 30-06-2025', '01-2024\n03-2025', '2024-06-15 2025-01-10', '09/2024 - 06/2025', '01/23 06/24',
  ])('ne prend pas la période %j pour un téléphone', (period) => {
    expect(hasPhone(period)).toBe(false);
    const text = `Expériences\nStage data, Acme, ${period}`;
    expect(withoutContact(text)).toBe(text);
  });

  it('une période écrite avec des points ne fausse ni les remarques ni le profil', () => {
    const cv = cvOf('Camille Exemple\nData analyst\ncamille@example.org\nExpériences\nStage data analyst, Verdanta, 01.2024-06.2024\nFormation\nMaster informatique, 09.2023-06.2025\nCompétences\nPython');
    expect(reviewCv(cv, profile()).issues.find((issue) => issue.id === 'contact')?.title.key).toBe('Téléphone introuvable');
    expect(proposeProfile(cv, profile()).find((p) => p.field === 'background')?.values).toEqual(['Master informatique, Stage data analyst, Verdanta. Compétences : Python']);
  });

  it.each([
    '0470/12.34.56', '0470/12 34 56', '0470 12 34 56', '+32 470/12.34.56', '+32 (0)470/12.34.56', '02/123.45.67', '04/123 45 67',
    'Rue des Essais 12', 'Rue des Essais 12 bte 3', 'Chaussée de l’Exemple 120B', 'Avenue de l’Essai, 45', 'Teststraat 12', 'Exemplelaan 8 bus 4',
  ])('retire le format belge « %s » du haut du CV', (contact) => expect(withoutContact(`Camille Exemple\n${contact}\nLiège`)).toBe('Camille Exemple\nLiège'));

  it('garde le code postal et la ville après une adresse, avec ou sans virgule', () => {
    for (const address of ['12 rue des Essais 69003 Lyon', '12 rue des Essais - 69003 Lyon', '12 rue du 8 mai 1945 69003 Lyon']) {
      expect(withoutContact(`Camille Exemple\n${address}`)).toBe('Camille Exemple\n69003 Lyon');
    }
    expect(withoutContact('Camille Exemple\nRue des Essais 12, 1000 Bruxelles')).toBe('Camille Exemple\n1000 Bruxelles');
  });

  it('ne prend pas une rue citée dans une expérience pour une adresse belge', () => {
    const text = 'Expériences\nAnimation de rue en 2024\nVente avenue des Essais 12';
    expect(withoutContact(text)).toBe(text);
  });

  it('retire les coordonnées sans perdre le reste', () => {
    const text = 'Camille Exemple\ncamille@example.org | 06 00 00 00 00\n12 rue des Essais, 69003 Lyon\nhttps://exemple.example/camille\nData analyst, Acme';
    expect(withoutContact(text)).toBe('Camille Exemple\n69003 Lyon\nData analyst, Acme');
  });

  it.each([
    '(+33) 6 00 00 00 00', '06/00/00/00/00', '+1 (514) 555-0100', '514-555-0100', '0033 6 00 00 00 00', 'camille.exemple@\nexample.org', 'camille.exemple\n@example.org',
    'camille@example.\norg', 'camille-exemple.fr', 'camille.github.io', 'behance.net/camille', '15 résidence des Lilas', '12 B rue des Essais', '12 bd des Essais', '221B Baker Street', '8 cité des Fleurs',
  ])('retire « %s » du haut du CV', (contact) => expect(withoutContact(`Camille Exemple\n${contact}\nLyon`)).toBe('Camille Exemple\nLyon'));

  it('laisse les expériences entières', () => {
    const text = 'Expériences\nAnimation de 20 cours de sport par semaine\nAdministration de 3 BD Oracle et 2 MySQL\nBudget +15 000 000 €\nDéveloppeuse chez Booking.com, ASP.NET et Node.js\nDu 01/09/2024 au 30/06/2025';
    expect(withoutContact(text)).toBe(text);
    expect(withoutContact('Camille Exemple\nDéveloppeuse ASP.NET')).toContain('ASP.NET');
  });

  it('reste rapide sur un texte sans espace', () => {
    const start = performance.now();
    const text = 'a'.repeat(50_000);
    expect(hasEmail(text)).toBe(false);
    reviewCv(cvOf(text), profile());
    withoutContact(text);
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

describe('titre et contrat', () => {
  it.each([
    ['Camille Exemple\nData analyst', 'Data analyst'], ['Camille Exemple\nStage en développement web - 6 mois', 'Développement web'],
    ['Camille Exemple\nAlternante chargée de communication', 'Chargée de communication'],
  ])('lit le métier dans %j', (text, role) => expect(titleRole(parseCv({ text }))).toBe(role));

  it('ne devine pas un métier absent', () => {
    expect(titleRole(parseCv({ text: 'Camille Exemple\nÉtudiante en master\nLyon' }))).toBeNull();
    expect(titleRole(parseCv({ text: 'Expériences\nData analyst, Acme' }))).toBeNull();
  });

  it('ne lit que le contrat recherché', () => {
    expect(soughtContracts('Je recherche un stage de 6 mois')).toEqual(['internship']);
    expect(soughtContracts('En quête d’un CDI ou d’un CDD')).toEqual(['permanent', 'fixed_term']);
    expect(soughtContracts('Un stage de 4 mois chez Acme')).toEqual([]);
  });
});

describe('remarques', () => {
  const idsOf = (cv: CvContent, changes: Partial<SearchProfile> = {}) => reviewCv(cv, profile(changes)).issues.map((issue) => issue.id);

  it('signalent et situent ce qui est à revoir dans le CV d’exemple', () => {
    const { lines, issues, strengths } = reviewCv(DEMO_CV.fr, profile({ roles: ['Data engineer'] }));
    expect(issues.map((issue) => issue.id)).toEqual(['columns', 'role', 'figures', 'personal', 'cliches']);
    const marked = (id: string) => issues.find((issue) => issue.id === id)?.marks.map(({ line, from, to }) => lines[line].text.slice(from, to));
    expect(marked('role')).toEqual(['Data analyst']);
    expect(marked('figures')).toEqual(['Expériences']);
    expect(marked('personal')).toEqual(['24 ans']);
    expect(marked('cliches')).toEqual(['dynamique', 'motivée']);
    expect(strengths.map((s) => s.key)).toContain('Rubriques reconnues');
  });

  it('sont les mêmes en anglais', () => {
    expect(idsOf(DEMO_CV.en, { roles: ['Data engineer'] })).toEqual(idsOf(DEMO_CV.fr, { roles: ['Data engineer'] }));
  });

  it('disent ce qui manque dans un CV presque vide', () => {
    const { issues } = reviewCv(cvOf('Camille Exemple\nExpériences\nVente en boulangerie'), profile(), 'en');
    expect(issues.map((issue) => issue.id)).toEqual(['sections', 'contact', 'title', 'dates', 'short']);
    expect(issues[0].advice.args).toEqual(['Education, Skills']);
  });

  it('acceptent une forme voisine du métier recherché', () => {
    expect(idsOf(cvOf('Développeuse back-end'), { roles: ['Développeur backend'] })).not.toContain('role');
    expect(idsOf(cvOf('Assistante RH'), { roles: ['Comptable', 'Assistant RH'] })).not.toContain('role');
  });

  it('reconnaissent un métier en sigles, mot entier', () => {
    expect(idsOf(cvOf('Designer UI / UX'), { roles: ['UI/UX'] })).not.toContain('role');
    expect(idsOf(cvOf('Marché aux fleurs'), { roles: ['RH'] })).toContain('role');
  });

  it('ne confondent pas l’âge et les années d’expérience', () => {
    expect(idsOf(cvOf('10 ans d’expérience'))).not.toContain('personal');
    for (const text of ['Comptable, 15 ans en cabinet', 'Plus de 10 ans dans la vente', 'Expérience : 12 ans']) expect(idsOf(cvOf(text))).not.toContain('personal');
    for (const text of ['Célibataire', 'Permis B, 25 ans', 'Âge : 31 ans', 'Mariée, deux enfants', '24 years old']) expect(idsOf(cvOf(text))).toContain('personal');
  });

  it('ne prennent pas le prénom Marie pour une situation familiale', () => {
    for (const name of ['Marie Exemple', 'Jean-Marie Exemple', 'MARIE EXEMPLE']) expect(idsOf(cvOf(`${name}\nData analyst`))).not.toContain('personal');
  });

  it('comptent « 2000 clients » comme un résultat, pas une année seule', () => {
    const experience = (line: string) => cvOf(`Expériences\nVente chez Acme\nAccueil du public\n${line}`);
    expect(idsOf(experience('Gestion de 2000 clients'))).not.toContain('figures');
    expect(idsOf(experience('En 2024 dans le Rhône'))).toContain('figures');
  });

  it('jugent la longueur aux pages, ou aux mots pour un document Word', () => {
    const long = 'mot '.repeat(1200);
    expect(idsOf(cvOf(long, { pages: 3 }))).toContain('length');
    expect(idsOf(cvOf(long, { pages: 2 }))).toContain('two-pages');
    expect(idsOf(cvOf(long, { pages: 1 }))).not.toEqual(expect.arrayContaining(['length']));
    expect(idsOf(cvOf(long, { pages: null }))).toContain('length');
  });
});

describe('profil proposé', () => {
  const byField = (cv: CvContent, current: SearchProfile, lang: 'fr' | 'en' = 'fr') =>
    new Map(proposeProfile(cv, current, lang).map((proposal) => [proposal.field, proposal] as const));

  it('remplit un profil vide', () => {
    const proposals = byField(DEMO_CV.fr, profile({ contracts: [] }));
    expect([...proposals.keys()]).toEqual<ProposalField[]>(['roles', 'contracts', 'background', 'languages', 'city']);
    expect([...proposals.values()].every((p) => p.effect === 'fill')).toBe(true);
    expect(proposals.get('roles')?.changes).toEqual({ roles: ['Data analyst'] });
    expect(proposals.get('contracts')?.changes).toEqual({ contracts: ['internship'] });
    expect(proposals.get('languages')?.changes).toEqual({ languages: ['Français', 'Anglais', 'Espagnol'] });
    expect(proposals.get('city')?.changes).toEqual({ city: 'Lyon' });
    expect(proposals.get('background')?.values[0]).toBe('Master 2 informatique, Université fictive de Lyon, Stage data analyst, Verdanta. Compétences : Python, SQL, pandas, Power BI, Excel, Git, Docker');
  });

  it('complète les listes, remplace les textes et le dit', () => {
    const proposals = byField(DEMO_CV.fr, profile({ roles: ['Data engineer'], city: 'Paris', languages: ['English', 'Français', 'Espagnol'] }));
    expect(proposals.get('roles')).toMatchObject({ effect: 'add', current: ['Data engineer'], changes: { roles: ['Data engineer', 'Data analyst'] } });
    expect(proposals.get('city')).toMatchObject({ effect: 'replace', current: ['Paris'] });
    expect(proposals.get('languages')).toMatchObject({ effect: 'same', changes: {} });
    expect(proposals.get('contracts')).toMatchObject({ effect: 'same', changes: {} });
  });

  it('ne lit pas une ville après une année', () => {
    expect(byField(cvOf('Camille\nDisponible en 2027 Stage'), profile()).has('city')).toBe(false);
  });

  it('dit que la liste est pleine plutôt que « déjà dans votre profil »', () => {
    const roles = Array.from({ length: PROFILE_LIST_LIMITS.items }, (_, i) => `Métier ${i}`);
    expect(byField(DEMO_CV.fr, profile({ roles })).get('roles')).toMatchObject({ effect: 'full', values: ['Data analyst'], changes: {} });
  });

  it('n’a plus rien à proposer une fois appliqué', () => {
    const applied = Object.assign(profile(), ...proposeProfile(DEMO_CV.fr, profile()).map((p) => p.changes)) as SearchProfile;
    expect(proposeProfile(DEMO_CV.fr, applied).every((p) => p.effect === 'same')).toBe(true);
  });

  it('écrit les langues dans celle de l’interface', () => {
    expect(byField(DEMO_CV.fr, profile(), 'en').get('languages')?.values).toEqual(['French', 'English', 'Spanish']);
  });

  it('lit la ville avec ou sans code postal, jamais dans une expérience', () => {
    expect(byField(cvOf('Camille\n38000 GRENOBLE CEDEX 1'), profile()).get('city')?.values).toEqual(['Grenoble']);
    expect(byField(cvOf('Camille\nNantes | Permis B'), profile()).get('city')?.values).toEqual(['Nantes']);
    expect(byField(cvOf('Camille\nExpériences\nVente\nNantes'), profile()).has('city')).toBe(false);
  });

  it.each([
    ['69003 Lyon camille@example.org 06 00 00 00 00', 'Lyon'], ['69003 Lyon Permis B', 'Lyon'], ['01000 Bourg-en-Bresse', 'Bourg-en-Bresse'],
    ['12 rue des Essais 69003 Lyon', 'Lyon'], ['12 rue des Essais - 69003 Lyon', 'Lyon'], ['1000 Bruxelles', 'Bruxelles'], ['Rue des Essais 12, 4000 Liège', 'Liège'],
    ['B-1348 Louvain-la-Neuve', 'Louvain-la-Neuve'], ['2000 Antwerpen', 'Antwerpen'], ['85000 La Roche sur Yon, France', 'La Roche sur Yon'], ['51150 Tours-sur-Marne', 'Tours-sur-Marne'], ['95880 Enghien-les-Bains', 'Enghien-les-Bains'],
  ])('dans « %s », ne garde que la ville', (line, city) => {
    expect(byField(cvOf(`Camille\n${line}`), profile()).get('city')?.values).toEqual([city]);
  });

  it('ne met ni e-mail ni téléphone dans le profil, et respecte sa taille', () => {
    const skills = Array.from({ length: 80 }, (_, i) => `Compétence ${i}`).join(', ');
    const text = `Camille\nFormation\n${'Master de recherche '.repeat(20)}\nExpériences\ncamille@example.org\nVente chez Acme\nCompétences\n${skills}`;
    const background = byField(cvOf(text), profile()).get('background')?.values[0] ?? '';
    expect(background).not.toContain('@');
    expect(background.length).toBeLessThanOrEqual(500);
  });

  it('ne propose rien quand rien n’est reconnu', () => {
    expect(proposeProfile(cvOf('Un texte sans rapport'), profile())).toEqual([]);
  });
});

describe('prompt de relecture', () => {
  const build = (cv: CvContent, lang: 'fr' | 'en') => cvReviewPrompt(cv).build(
    { profile: profile({ roles: ['Data engineer'] }), applications: [], pipeline: PIPELINE, today: '2026-12-25', lang }, { format: 'json', includeKnown: false },
  );

  it('contient le CV et le métier visé, sans coordonnées', () => {
    const prompt = build(DEMO_CV.fr, 'fr');
    expect(prompt).toContain('Data engineer');
    expect(prompt).toContain('Création de tableaux de bord');
    expect(prompt).toContain('une seule colonne');
    expect(prompt).not.toMatch(/camille@example\.org|06 00 00 00 00/);
  });

  it('existe en anglais', () => {
    const prompt = build({ ...DEMO_CV.en, columns: false }, 'en');
    expect(prompt).toContain('## My CV');
    expect(prompt).not.toMatch(/Mon CV|single column/);
  });
});
