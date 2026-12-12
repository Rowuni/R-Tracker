import { describe, expect, it } from 'vitest';
import { makeApp } from '../test/fixtures';
import { analyzeEmail, findMeeting, parseEmail } from './email';

const EML = [
  'Return-Path: <rh@ondine-eau.fr>',
  'From: =?UTF-8?Q?Service_recrutement_Ond=C3=AEne?= <rh@ondine-eau.fr>',
  'To: moi@example.com',
  'Subject: =?UTF-8?B?Vm90cmUgY2FuZGlkYXR1cmUg4oCTIFN0YWdlIERhdGE=?=',
  'Date: Tue, 10 Nov 2026 09:15:00 +0100',
  'MIME-Version: 1.0',
  'Content-Type: multipart/alternative; boundary="b1"',
  '',
  '--b1',
  'Content-Type: text/plain; charset="utf-8"',
  'Content-Transfer-Encoding: quoted-printable',
  '',
  'Bonjour,',
  '',
  'Nous vous proposons un entretien le jeudi 12 novembre =C3=A0 14h30 en visio=',
  'conf=C3=A9rence.',
  '',
  '> message pr=C3=A9c=C3=A9dent cit=C3=A9',
  '--b1',
  'Content-Type: text/html; charset="utf-8"',
  '',
  '<p>Bonjour</p>',
  '--b1--',
].join('\r\n');

describe('parseEmail', () => {
  it('lit un fichier .eml : en-têtes encodés, partie texte, quoted-printable', () => {
    const email = parseEmail(EML);
    expect(email.from).toBe('Service recrutement Ondîne');
    expect(email.fromAddress).toBe('rh@ondine-eau.fr');
    expect(email.subject).toBe('Votre candidature – Stage Data');
    expect(email.date).toBe('2026-11-10');
    expect(email.body).toContain('le jeudi 12 novembre à 14h30 en visioconférence.');
    expect(email.body).not.toContain('message précédent');
  });

  it('lit un e-mail en base64 et en Windows-1252', () => {
    const body = Buffer.from('Réponse négative', 'latin1').toString('base64');
    const raw = `From: a@b.fr\nSubject: Re\nContent-Type: text/plain; charset=windows-1252\nContent-Transfer-Encoding: base64\n\n${body}\n`;
    expect(parseEmail(raw).body).toBe('Réponse négative');
  });

  it('lit un e-mail copié depuis une messagerie, avec ou sans en-têtes', () => {
    const pasted = 'De : Camille Martin <camille@acme.io>\nObjet : Suite de votre candidature\nDate : 3 novembre 2026\n\nBonjour,\nMerci pour votre intérêt.\n\nLe 2 nov. 2026, Moi a écrit :\nMa candidature';
    const email = parseEmail(pasted);
    expect(email).toMatchObject({ from: 'Camille Martin', fromAddress: 'camille@acme.io', subject: 'Suite de votre candidature' });
    expect(email.body).toBe('Bonjour,\nMerci pour votre intérêt.');
    expect(parseEmail('Juste un texte').body).toBe('Juste un texte');
  });
});

describe('findMeeting', () => {
  const sent = '2026-11-10';
  it('trouve une date et une heure en français ou en anglais', () => {
    expect(findMeeting('un entretien le jeudi 12 novembre à 14h30', sent)).toBe('2026-11-12T14:30');
    expect(findMeeting('rendez-vous le 03/12 à 9h', sent)).toBe('2026-12-03T09:00');
    expect(findMeeting('Are you available on November 20 at 2:15 pm?', sent)).toBe('2026-11-20T14:15');
    expect(findMeeting('an interview on 4 January at 10am', sent)).toBe('2027-01-04T10:00');
    expect(findMeeting('demain à 11h', sent)).toBe('2026-11-11T11:00');
  });

  it('garde le jour seul quand l’heure manque, et rien sans date', () => {
    expect(findMeeting('le 18 novembre', sent)).toBe('2026-11-18');
    expect(findMeeting('Merci pour votre candidature', sent)).toBeNull();
  });
});

describe('analyzeEmail', () => {
  const ondine = makeApp({ company: 'Ondine Eau', position: 'Stage Data', status: 'applied', url: 'https://www.welcometothejungle.com/fr/jobs/1' });
  const acme = makeApp({ company: 'Acme', status: 'applied', contactEmail: 'camille@acme.io' });
  const other = makeApp({ company: 'Basalte', status: 'applied' });
  const apps = [other, ondine, acme];

  it('reconnaît une invitation à un entretien et l’entreprise d’après le domaine de l’expéditeur', () => {
    const analysis = analyzeEmail(parseEmail(EML), apps, '2026-11-10');
    expect(analysis).toMatchObject({ kind: 'interview', applicationId: ondine.id, eventType: 'interview', date: '2026-11-12T14:30', phase: 'interview' });
    expect(analysis.title).toBe('Votre candidature – Stage Data');
  });

  it('reconnaît un refus, même s’il parle d’entretiens', () => {
    const email = parseEmail('From: Camille <camille@acme.io>\nSubject: Votre candidature\n\nMalheureusement, à l’issue des entretiens, nous ne donnerons pas suite.');
    expect(analyzeEmail(email, apps, '2026-11-10')).toMatchObject({ kind: 'rejection', applicationId: acme.id, eventType: 'email', phase: 'rejected' });
  });

  it('reconnaît un test technique et une proposition, en anglais aussi', () => {
    const test = parseEmail('Subject: Next step\n\nPlease complete this coding challenge for Basalte within 5 days.');
    expect(analyzeEmail(test, apps, '2026-11-10')).toMatchObject({ kind: 'test', applicationId: other.id, phase: 'responded' });
    const offer = parseEmail('Subject: Offer\n\nWe are pleased to offer you the internship at Acme.');
    expect(analyzeEmail(offer, apps, '2026-11-10')).toMatchObject({ kind: 'offer', applicationId: acme.id, phase: 'offer' });
  });

  it('ne devine pas l’entreprise sans indice, et date l’e-mail du jour de sa réception', () => {
    const analysis = analyzeEmail(parseEmail('From: noreply@gmail.com\nDate: Mon, 9 Nov 2026 18:00:00 +0100\n\nMerci pour votre message.'), apps, '2026-11-10');
    expect(analysis).toMatchObject({ kind: 'other', applicationId: null, eventType: 'email', date: '2026-11-09', phase: null });
  });
});

describe('e-mails piégés', () => {
  it('lit un e-mail énorme ou très imbriqué sans bloquer', () => {
    const nested = Array.from({ length: 50 }, (_, i) => `Content-Type: multipart/mixed; boundary="b${i}"\n\n--b${i}\n`).join('');
    const started = Date.now();
    expect(parseEmail(`From: a@b.c\nSubject: Test\n${nested}`).subject).toBe('Test');
    const huge = `From: a@b.c\nSubject: Énorme\nContent-Type: text/html\n\n${'<script'.repeat(400_000)}`;
    expect(parseEmail(huge).subject).toBe('Énorme');
    const blocks = `From: ${'<'.repeat(200_000)}a@b.c
Subject: Blocs
Content-Type: text/html

${'<style>x</style>'.repeat(100_000)}<p>Bonjour</p>`;
    expect(parseEmail(blocks).body).toContain('Bonjour');
    expect(Date.now() - started).toBeLessThan(5_000);
  });
});

describe('cas relevés en revue', () => {
  it('retient le rendez-vous à venir, pas la date de candidature déjà passée', () => {
    expect(findMeeting('Suite à votre candidature du 3 mars, nous vous proposons un entretien le 12 mars à 10h.', '2027-03-05'))
      .toBe('2027-03-12T10:00');
    expect(findMeeting('Entretien le 5 janvier à 9h30.', '2026-12-20')).toBe('2027-01-05T09:30');
  });

  it('voit une invitation dans « votre candidature a été retenue », pas une offre', () => {
    const email = parseEmail('From: rh@acme.example\nSubject: Votre candidature\n\nVotre candidature a été retenue pour un entretien le 12 mars à 10h.');
    expect(analyzeEmail(email, [], '2027-03-05', 'fr').kind).toBe('interview');
  });

  it('ne plante pas sur une entité HTML hors limites', () => {
    const email = parseEmail('From: a@b.c\nSubject: X\nContent-Type: text/html\n\n<p>&#99999999; &#x41; &#233;</p>');
    expect(email.body).toContain('&#99999999; A é');
  });
});
