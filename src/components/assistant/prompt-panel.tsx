import { ChevronDown, Copy, ExternalLink, Info, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { todayISO } from '@shared/dates';
import type { SearchProfile } from '@shared/profile';
import type { OutputFormat, PromptDefinition } from '@shared/prompts';
import type { Application } from '@shared/schema';
import { chatUrl, type ChatTarget } from '@/lib/ai-links';
import { cn } from '@/lib/cn';
import { copyText } from '@/lib/clipboard';
import { useApplications, usePipeline } from '@/lib/queries';
import { Button, buttonClasses } from '../ui/button';
import { Segmented } from '../ui/misc';
import { Step, Steps } from '../ui/steps';
import { t } from '@/lib/i18n';

interface PromptPanelProps {
  prompt: Omit<PromptDefinition, 'id' | 'description'>;
  profile: SearchProfile;
  /** null : une IA que R-Tracker ne sait pas ouvrir. */
  target: ChatTarget | null;
  application?: Application;
  /**
   * Données sensibles : accord demandé avant la copie, et prompt jamais mis dans l'adresse de l'IA,
   * qui le recevrait dès l'ouverture, avant toute relecture.
   */
  confirmShare?: () => Promise<boolean>;
}

export function PromptPanel({ prompt, profile, target, application, confirmShare }: PromptPanelProps) {
  const { data: applications = [] } = useApplications();
  const pipeline = usePipeline();
  const [chosenFormat, setFormat] = useState<OutputFormat | null>(null);
  const format = chosenFormat ?? (target?.excel ? 'xlsx' : 'json');
  const [includeKnown, setIncludeKnown] = useState(true);
  const [open, setOpen] = useState(false);
  const today = todayISO();
  const ctx = useMemo(() => ({ profile, applications, pipeline, today }), [profile, applications, pipeline, today]);
  const options = useMemo(() => ({ format, includeKnown, application }), [format, includeKnown, application]);
  const reason = prompt.unavailable?.(ctx, options) ?? null;
  const text = useMemo(() => (reason ? '' : prompt.build(ctx, options)), [prompt, ctx, options, reason]);

  if (reason) {
    return (
      <p className="flex gap-2 rounded-xl bg-subtle p-4 text-sm text-muted">
        <Info className="mt-0.5 size-4 shrink-0" /> {t(reason, pipeline.inbox.label)}
      </p>
    );
  }

  const link = target && (confirmShare ? { url: target.home, prefilled: false } : chatUrl(target, text));
  const copy = () => copyText(text, t('Prompt copié'));
  const copyAndOpen = (url: string) => {
    // Ouvrir avant la copie, sinon le navigateur bloque la fenêtre.
    window.open(url, '_blank', 'noopener,noreferrer');
    void copy();
  };
  const share = async (action: () => void) => {
    if (!confirmShare || (await confirmShare())) action();
  };

  return (
    <Steps>
      <Step n={1} title={target ? t('Copiez le prompt et ouvrez {0}', target.label) : t('Copiez le prompt')}>
        {prompt.importable && prompt.scope === 'search' && applications.length > 0 && (
          <label className="flex items-center gap-2" title={t('Les entreprises, postes et lieux suivis depuis moins de 90 jours sont ajoutés au prompt')}>
            <input type="checkbox" checked={includeKnown} onChange={(e) => setIncludeKnown(e.target.checked)} className="size-4 accent-[var(--accent)]" />
            {t('Joindre mes offres déjà suivies, pour éviter les doublons')}
          </label>
        )}
        <div className="flex flex-wrap gap-2">
          {target && link && <Button variant="primary" onClick={() => void share(() => copyAndOpen(link.url))}><ExternalLink /> {t('Copier et ouvrir {0}', target.label)}</Button>}
          <Button variant={target ? 'secondary' : 'primary'} onClick={() => void share(() => void copy())}><Copy /> {t('Copier le prompt')}</Button>
        </div>
        <button
          type="button" onClick={() => setOpen(!open)} aria-expanded={open}
          className="inline-flex items-center gap-1 font-medium text-muted hover:text-fg"
        >
          <ChevronDown className={cn('size-4 transition-transform', !open && '-rotate-90')} /> {prompt.importable ? t('Lire ou régler le prompt') : t('Lire le prompt')}
        </button>
        {open && prompt.importable && (
          <div className="flex flex-wrap items-center gap-2 text-fg">
            {t('Réponse attendue')}
            <Segmented<OutputFormat>
              label={t('Format de la réponse')}
              value={format}
              onChange={setFormat}
              options={[{ value: 'xlsx', label: t('Fichier Excel') }, { value: 'json', label: t('Texte à coller') }]}
            />
          </div>
        )}
        {open && (
          <pre data-testid="prompt-text" tabIndex={0} className="max-h-96 overflow-auto rounded-xl bg-subtle p-4 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap text-fg">
            {text}
          </pre>
        )}
      </Step>
      <Step n={2} title={link?.prefilled ? t('Envoyez-le') : t('Collez-le et envoyez')}>
        {link?.prefilled && <p>{t('Il est normalement déjà écrit dans la conversation. Sinon, collez-le.')}</p>}
        {prompt.scope === 'search' && <p>{t('Vérifiez que la recherche web est activée : sans elle, l’IA ne peut pas trouver de vraies offres.')}</p>}
      </Step>
      {prompt.importable ? (
        <Step n={3} title={t('Importez sa réponse')}>
          <p>{format === 'xlsx'
            ? t('Téléchargez le fichier Excel qu’elle vous donne, puis déposez-le dans la page Importer / Exporter.')
            : t('Copiez sa réponse, puis collez-la dans la page Importer / Exporter.')}</p>
          <Link to="/import" className={buttonClasses('secondary', 'sm')}><Upload /> {t('Importer la réponse')}</Link>
        </Step>
      ) : (
        <Step n={3} title={t('Lisez sa réponse')}>
          <p>{t('Elle répond directement dans la conversation : rien à importer. Vous pouvez continuer à lui poser des questions.')}</p>
        </Step>
      )}
    </Steps>
  );
}
