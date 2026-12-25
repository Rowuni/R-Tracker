import { useMemo } from 'react';
import type { CvContent } from '@shared/cv/model';
import type { SearchProfile } from '@shared/profile';
import { cvReviewPrompt } from '@shared/prompts/cv';
import { LANG, t, tl } from '@/lib/i18n';
import { AiPicker, chatTarget, useChosenAi } from '../assistant/ai-picker';
import { PromptPanel } from '../assistant/prompt-panel';
import { Card } from '../ui/card';

export function CvAdvice({ cv, profile }: { cv: CvContent; profile: SearchProfile }) {
  const [ai, setAi] = useChosenAi();
  const prompt = useMemo(() => {
    const base = cvReviewPrompt(cv);
    return { ...base, build: ((ctx, options) => base.build({ ...ctx, lang: LANG }, options)) satisfies typeof base.build };
  }, [cv]);
  return (
    <Card className="min-w-0 p-5 sm:p-6">
      <h2 className="font-display text-lg font-semibold text-fg">{tl(prompt.title)}</h2>
      <p className="mt-1 mb-4 text-sm text-muted">{tl(prompt.description)}</p>
      <AiPicker compact value={ai} onChange={setAi} />
      <div className="mt-5 border-t border-line pt-5">
        <PromptPanel prompt={prompt} profile={profile} target={chatTarget(ai)} />
      </div>
      <p className="mt-5 text-xs text-muted">{t('Les e-mails, téléphones, adresses et liens reconnus sont retirés du prompt. Votre nom y reste : relisez le prompt avant de l’envoyer.')}</p>
    </Card>
  );
}
