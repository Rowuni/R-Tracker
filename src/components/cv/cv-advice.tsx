import { TriangleAlert } from 'lucide-react';
import { useMemo } from 'react';
import type { CvContent } from '@shared/cv/model';
import type { SearchProfile } from '@shared/profile';
import { cvReviewPrompt } from '@shared/prompts/cv';
import { isBoolean, useStoredState } from '@/hooks/use-stored-state';
import { LANG, t } from '@/lib/i18n';
import { AiPicker, chatTarget, useChosenAi } from '../assistant/ai-picker';
import { PromptPanel } from '../assistant/prompt-panel';
import { useConfirm } from '../ui/confirm';

/** Des <span> : la fenêtre de confirmation l'affiche dans un paragraphe. */
function PrivacyWarning() {
  return (
    <span className="block text-sm text-muted">
      {t('Les e-mails, téléphones, adresses et liens reconnus sont retirés du prompt.')}
      <span className="mt-3 flex gap-3 rounded-xl bg-rose-500/10 p-3 text-rose-800 ring-1 ring-rose-500/25 dark:text-rose-200">
        <TriangleAlert className="mt-px size-5 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden />
        <span>{t('Attention, relisez le prompt avant de l’envoyer, votre nom y reste, et vérifiez les informations personnelles que vous voulez envoyer à une IA.')}</span>
      </span>
    </span>
  );
}

export function CvAdvice({ cv, profile }: { cv: CvContent; profile: SearchProfile }) {
  const [ai, setAi] = useChosenAi();
  const [warned, setWarned] = useStoredState('cv-prompt-warned', false, isBoolean);
  const confirm = useConfirm();
  const prompt = useMemo(() => {
    const base = cvReviewPrompt(cv);
    return { ...base, build: ((ctx, options) => base.build({ ...ctx, lang: LANG }, options)) satisfies typeof base.build };
  }, [cv]);

  const confirmShare = async () => {
    if (warned) return true;
    const agreed = await confirm({ title: t('Avant d’envoyer votre CV à une IA'), description: <PrivacyWarning />, confirmLabel: t('J’ai compris, continuer') });
    if (agreed) setWarned(true);
    return agreed;
  };

  return (
    <div>
      <AiPicker compact value={ai} onChange={setAi} />
      <div className="my-4"><PrivacyWarning /></div>
      <PromptPanel prompt={prompt} profile={profile} target={chatTarget(ai)} confirmShare={confirmShare} />
    </div>
  );
}
