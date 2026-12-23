import { ArrowRight, Inbox, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { isNewsId, type NewsId } from '@shared/news';
import { isProfileReady, type SearchProfile } from '@shared/profile';
import { AiPicker, chatTarget, useChosenAi } from '@/components/assistant/ai-picker';
import { ConnectPanel } from '@/components/assistant/connect-panel';
import { ProfileForm } from '@/components/assistant/profile-form';
import { ProfileSummary } from '@/components/assistant/profile-summary';
import { PromptPanel } from '@/components/assistant/prompt-panel';
import { PromptsView } from '@/components/assistant/prompts-view';
import { ViewTabs, isView, type View } from '@/components/assistant/view-tabs';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PageHeader, PageLoader, Spinner } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import { pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import { getPrompt } from '@/lib/labels';
import { useApplications, useAssistant, useMarkNewsSeen, useNews, usePipeline, useProfile } from '@/lib/queries';

function InboxLink() {
  const { data: apps = [] } = useApplications();
  const { inbox } = usePipeline();
  const waiting = apps.filter((a) => a.status === inbox.id).length;
  if (waiting === 0) return null;
  return <Link to="/tri" className={buttonClasses('secondary', 'md', 'w-full')}><Inbox /> {t('Trier {0}', pluralize(waiting, 'offre'))} <ArrowRight /></Link>;
}

function SearchView({ profile, onProfile }: { profile: SearchProfile; onProfile: () => void }) {
  const [ai, setAi] = useChosenAi();
  if (!isProfileReady(profile)) {
    return (
      <Card className="flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center">
        <span className="flex size-11 items-center justify-center rounded-2xl bg-accent/12 text-accent"><UserRound className="size-5" /></span>
        <p className="flex-1 text-sm text-fg">{t('Indiquez au moins un métier dans votre profil pour lancer une recherche.')}</p>
        <Button variant="primary" onClick={onProfile}>{t('Compléter mon profil')} <ArrowRight /></Button>
      </Card>
    );
  }
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <Card className="min-w-0 p-5 sm:p-6">
        <h2 className="mb-4 font-display text-lg font-semibold text-fg">{t('Quelle IA utilisez-vous ?')}</h2>
        <AiPicker value={ai} onChange={setAi} />
        <div className="mt-6 border-t border-line pt-6">
          <PromptPanel prompt={getPrompt('search')} profile={profile} target={chatTarget(ai)} />
        </div>
      </Card>
      <aside className="space-y-4 lg:sticky lg:top-6">
        <ProfileSummary profile={profile} onEdit={onProfile} />
        <InboxLink />
      </aside>
    </div>
  );
}

function ConnectView() {
  const { data: state, error } = useAssistant();
  if (error) return <p className="text-sm text-fg">{errorMessage(error)}</p>;
  return state ? <ConnectPanel mcp={state.mcp} canWrite={state.mcpWrite} /> : <Spinner />;
}

const newsOf = (view: View): NewsId | null => {
  const id = `assistant:${view}`;
  return isNewsId(id) ? id : null;
};

/** Ouvrir un onglet suffit à le marquer comme vu. */
function useViewNews(view: View | null) {
  const { data: news } = useNews();
  const { mutate: markSeen } = useMarkNewsSeen();
  // L'onglet affiché à l'arrivée garde son badge le temps de la visite, sinon personne ne le verrait.
  const [landing, setLanding] = useState<View | null | undefined>(undefined);
  if (news && view && landing === undefined) setLanding(isPending(news, view) ? view : null);

  useEffect(() => {
    if (!news || !view) return;
    const shown = news.filter((id) => id === 'assistant' || id === newsOf(view));
    if (shown.length > 0) markSeen(shown);
  }, [news, view, markSeen]);

  return {
    isNew: (tab: View) => tab === landing || (news !== undefined && isPending(news, tab)),
    clearLanding: () => setLanding(null),
  };
}

const isPending = (news: readonly NewsId[], view: View) => news.some((id) => id === newsOf(view));

export function AssistantPage() {
  const { data: profile, error } = useProfile();
  const [params, setParams] = useSearchParams();
  // Figée : compléter le profil ne doit pas changer de vue en cours de saisie.
  const [initial, setInitial] = useState<View | null>(null);
  if (profile && initial === null) setInitial(isProfileReady(profile) ? 'recherche' : 'profil');

  const requested = params.get('vue');
  const view = isView(requested) ? requested : initial;
  const { isNew, clearLanding } = useViewNews(view);

  if (error) return <p className="p-8 text-sm text-fg">{errorMessage(error)}</p>;
  if (!profile || view === null) return <PageLoader />;

  const go = (next: View) => {
    clearLanding();
    setParams({ vue: next });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
      <PageHeader
        title={t('Recherche IA')}
        description={t('Décrivez une fois ce que vous cherchez : une IA trouve les offres, vous n’avez plus qu’à les trier.')}
      />
      <ViewTabs value={view} onChange={go} isNew={isNew} />
      {view === 'profil' && <ProfileForm saved={profile} onDone={() => go('recherche')} />}
      {view === 'recherche' && <SearchView profile={profile} onProfile={() => go('profil')} />}
      {view === 'prompts' && <PromptsView profile={profile} />}
      {view === 'connexion' && <ConnectView />}
    </div>
  );
}
