import { describe, expect, it } from 'vitest';
import type { DebriefWithApplication } from './schema';
import { askedQuestions, questionLines } from './questions';

const debrief = (company: string, questions: string): DebriefWithApplication => ({
  id: company, applicationId: company, kind: 'interview', date: '2026-01-01', questions, salary: '', feeling: null, notes: '', answerBy: null,
  createdAt: '', company, position: '',
});

describe('questions déjà posées', () => {
  it('lit une question par ligne, sans puces ni lignes vides', () => {
    expect(questionLines('- Pourquoi nous ?\n\n2) Un échec ?\n • SQL ou Python ?\n-')).toEqual(['Pourquoi nous ?', 'Un échec ?', 'SQL ou Python ?']);
  });

  it('regroupe la même question, les plus fréquentes d’abord', () => {
    const asked = askedQuestions([debrief('Acme', 'Un échec ?\nPourquoi nous ?\npourquoi nous'), debrief('Boréal', 'POURQUOI NOUS ?')]);
    expect(asked).toEqual([
      { question: 'pourquoi nous', count: 2, companies: ['Acme', 'Boréal'] },
      { question: 'Un échec ?', count: 1, companies: ['Acme'] },
    ]);
  });
});
