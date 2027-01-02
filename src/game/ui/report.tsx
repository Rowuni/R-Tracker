import { Clipboard, ExternalLink, Mail } from 'lucide-react';
import { useState } from 'react';
import { copyText } from '@/lib/clipboard';
import { t } from '@/lib/i18n';
import { VERSION } from '@/lib/project';
import { issueUrl, mailUrl, reportText, systemName, type BugReport } from '../bug-report';
import { openOutside } from '../links';

/** Signaler un bug, avec ou sans compte GitHub. Rien ne part tout seul : le joueur relit et envoie. */
export function ReportPanel({ details }: { details: string }) {
  const [what, setWhat] = useState('');
  const report: BugReport = { what, version: VERSION, system: systemName(navigator.userAgent), details };
  const empty = what.trim() === '';
  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
      <label className="block font-semibold">
        {t('Que s’est-il passé ?')}
        <textarea className="g-input mt-1.5 min-h-28 resize-y !py-2 font-normal" value={what} onChange={(e) => setWhat(e.target.value)} placeholder={t('Où étiez-vous, qu’avez-vous fait, et qu’attendiez-vous ?')} autoFocus maxLength={4000} />
      </label>
      <p className="text-sm text-(--g-dim)">{t('N’écrivez aucun nom d’entreprise ni de contact, une issue GitHub est publique.')}</p>
      <div className="grid gap-2">
        <button type="button" className="g-btn g-btn-main" disabled={empty} onClick={() => window.open(mailUrl(report))}><Mail /> {t('Envoyer par e-mail, sans compte')}</button>
        <button type="button" className="g-btn" disabled={empty} onClick={() => openOutside(issueUrl(report))}><ExternalLink /> {t('Ouvrir une issue GitHub, avec un compte')}</button>
        <button type="button" className="g-btn" disabled={empty} onClick={() => void copyText(reportText(report))}><Clipboard /> {t('Copier le message')}</button>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer font-semibold">{t('Ce qui s’ajoute à votre message')}</summary>
        <pre className="mt-2 overflow-x-auto border-2 border-(--g-line) bg-white p-3 text-xs whitespace-pre-wrap">{reportText({ ...report, what: '' })}</pre>
      </details>
    </div>
  );
}
