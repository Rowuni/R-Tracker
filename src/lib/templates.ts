import { DEFAULT_COLUMNS, createPipeline } from '@shared/pipeline';
import { APPLICATION_DEFAULTS, type Application } from '@shared/schema';
import { downloadBlob, downloadJson } from './download';
import { buildWorkbook, workbookToBlob } from './spreadsheet';
import { t } from '@/lib/i18n';

const PIPELINE = createPipeline(DEFAULT_COLUMNS);

const SAMPLES: Application[] = [
  {
    ...APPLICATION_DEFAULTS,
    id: 'exemple-1',
    company: t('Exemple Tech'),
    position: t('Stage Data Engineer'),
    status: 'applied',
    location: t('Paris'),
    workMode: 'hybrid',
    url: 'https://exemple.com/offres/data-engineer',
    source: t('LinkedIn'),
    contactName: t('Camille Martin'),
    contactEmail: 'camille.martin@exemple.com',
    salary: '1 400 €/mois',
    duration: '6 mois',
    startDate: '2027-02-01',
    appliedAt: '2026-11-04',
    interest: 4,
    tags: [t('Data'), t('Cloud')],
    notes: t('Stack : Python, Airflow, GCP'),
    createdAt: '',
    updatedAt: '',
  },
  {
    ...APPLICATION_DEFAULTS,
    id: 'exemple-2',
    company: t('Startup Démo'),
    position: t('Stage Développeur Full-Stack'),
    status: 'idea',
    location: t('Lyon'),
    source: t('Welcome to the Jungle'),
    nextActionAt: '2026-11-20',
    nextAction: t('Trouver un contact dans l’équipe tech'),
    interest: 5,
    tags: [t('Web')],
    createdAt: '',
    updatedAt: '',
  },
];

export function downloadXlsxTemplate(): void {
  downloadBlob(workbookToBlob(buildWorkbook(SAMPLES, PIPELINE)), 'modele_candidatures.xlsx');
}

export function downloadJsonTemplate(): void {
  const rows = SAMPLES.map(({ id: _id, createdAt: _c, updatedAt: _u, ...data }) => data);
  downloadJson(rows, 'modele_candidatures.json');
}
