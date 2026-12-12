import { ChevronDown, Copy, ExternalLink, Info, Upload } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { todayISO } from '@shared/dates';
import type { SearchProfile } from '@shared/profile';
import type { OutputFormat, PromptDefinition } from '@shared/prompts';
import type { Application } from '@shared/schema';
import { CHAT_TARGETS, chatUrl, type ChatTarget } from '@/lib/ai-links';
import { cn } from '@/lib/cn';
import { copyText } from '@/lib/clipboard';
import { useApplications, usePipeline } from '@/lib/queries';
import { Button, buttonClasses } from '../ui/button';
import { Segmented } from '../ui/misc';
import { Step, Steps } from '../ui/steps';
import { t } from '@/lib/i18n';

interface PromptPanelProps {
  prompt: PromptDefinition;
  profile: SearchProfile;
  /** Candidature concernée, pour les prompts qui portent sur une candidature. */
  application?: Application;
}

/** Prompt personnalisé, en trois étapes : le copier, l'envoyer à une IA, importer sa réponse. */
export function PromptPanel({ prompt, profile, application }: PromptPanelProps) {
  const { data: applications = [] } = useApplications();
  const pipeline = usePipeline();
  const [format, setFormat] = useState<OutputFormat>('xlsx');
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

  const openIn = async (target: ChatTarget) => {
    const { url, prefilled } = chatUrl(target, text);
    // Ouvrir avant d'attendre la copie : sinon le navigateur bloque la fenêtre.
    window.open(url, '_blank', 'noopener,noreferrer');
    if (await copyText(text, prefilled ? t('Prompt transmis à {0}', target.label) : t('Prompt copié'))) {
      if (!prefilled) toast.info(t('Collez-le dans {0} : il est trop long pour être prérempli.', target.label));
    }
  };

  return (
    <Steps>
      <Step n={1} title={t('Copiez le prompt')}>
        {prompt.importable && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3 text-fg">
            <div className="flex items-center gap-2">
              {t('Réponse attendue')}
              <Segmented<OutputFormat>
                label={t('Format de la réponse')}
                value={format}
                onChange={setFormat}
                options={[{ value: 'xlsx', label: t('Fichier Excel') }, { value: 'json', label: t('Texte à coller') }]}
              />
            </div>
            {prompt.scope === 'search' && applications.length > 0 && (
              <label className="flex items-center gap-2" title={t('Les noms des entreprises et des postes que vous suivez sont ajoutés au prompt')}>
                <input type="checkbox" checked={includeKnown} onChange={(e) => setIncludeKnown(e.target.checked)} className="size-4 accent-[var(--accent)]" />
                {t('Joindre mes offres déjà suivies, pour éviter les doublons')}
              </label>
            )}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => void copyText(text, t('Prompt copié'))}><Copy /> {t('Copier le prompt')}</Button>
          {CHAT_TARGETS.map((target) => (
            <Button key={target.id} onClick={() => void openIn(target)}><ExternalLink /> {t('Ouvrir dans {0}', target.label)}</Button>
          ))}
        </div>
        <button
          type="button" onClick={() => setOpen(!open)} aria-expanded={open}
          className="inline-flex items-center gap-1 font-medium text-muted hover:text-fg"
        >
          <ChevronDown className={cn('size-4 transition-transform', !open && '-rotate-90')} /> {t('{0} le prompt', open ? t('Masquer') : t('Lire'))}
        </button>
        {open && (
          <pre data-testid="prompt-text" tabIndex={0} className="max-h-96 overflow-auto rounded-xl bg-subtle p-4 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap text-fg">
            {text}
          </pre>
        )}
      </Step>
      <Step n={2} title={t('Envoyez-le à votre IA')}>
        <p>{t('Collez-le dans une nouvelle conversation (ChatGPT, Claude, Gemini…) et envoyez. Les boutons « Ouvrir dans » le mettent déjà dans la conversation. Choisissez une IA qui peut chercher sur le web.')}</p>
      </Step>
      {prompt.importable ? (
        <Step n={3} title={t('Importez sa réponse')}>
          <p>{format === 'xlsx'
            ? t('Téléchargez le fichier Excel qu’elle vous donne, puis déposez-le dans la page Importer.')
            : t('Copiez sa réponse, puis collez-la dans la page Importer.')}</p>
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
