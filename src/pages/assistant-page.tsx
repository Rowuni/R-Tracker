import { ArrowRight, Bot, Cable, Inbox, MessagesSquare, Rocket, ScrollText, UserRound, type LucideIcon } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { isProfileReady, type SearchProfile } from '@shared/profile';
import { type PromptDefinition } from '@shared/prompts';
import { ConnectPanel } from '@/components/assistant/connect-panel';
import { ProfileForm } from '@/components/assistant/profile-form';
import { ProfileSummary } from '@/components/assistant/profile-summary';
import { PromptPanel } from '@/components/assistant/prompt-panel';
import { RunPanel } from '@/components/assistant/run-card';
import { SchedulePanel } from '@/components/assistant/schedule-panel';
import { Button, buttonClasses } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Field, Select } from '@/components/ui/field';
import { PageHeader, PageLoader, Spinner } from '@/components/ui/misc';
import { errorMessage } from '@/lib/api';
import { cn } from '@/lib/cn';
import { pluralize } from '@/lib/format';
import { offerTitle } from '@shared/text';
import { useApplications, useAssistant, usePipeline, useProfile } from '@/lib/queries';
import { t } from '@/lib/i18n';
import { PROMPTS, getPrompt } from '@/lib/labels';
const VIEWS = ['profil', 'recherche', 'prompts', 'connexion'] as const;
type View = (typeof VIEWS)[number];
const isView = (value: string | null): value is View => VIEWS.some((v) => v === value);

interface TabMeta {
  label: string;
  icon: LucideIcon;
  /** Étape du parcours principal (profil puis recherche). */
  step?: number;
  /** Réservé aux utilisateurs à l'aise avec l'informatique. */
  advanced?: boolean;
}

const TABS: Record<View, TabMeta> = {
  profil: { label: t('Mon profil'), icon: UserRound, step: 1 },
  recherche: { label: t('Chercher des offres'), icon: Rocket, step: 2 },
  prompts: { label: t('Prompts prêts à l’emploi'), icon: ScrollText },
  connexion: { label: t('Connecter une IA'), icon: Cable, advanced: true },
};

function ViewTabs({ value, onChange }: { value: View; onChange: (view: View) => void }) {
  return (
    <div role="tablist" data-tour="assistant-tabs" aria-label={t('Vue')} className="-mx-1 mb-6 flex gap-1 overflow-x-auto px-1 shadow-[inset_0_-1px_0_var(--color-line)] scrollbar-none">
      {VIEWS.map((view, i) => {
        const { label, icon: Icon, step, advanced } = TABS[view];
        const selected = value === view;
        return (
          <button
            key={view}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(view)}
            className={cn(
              'inline-flex h-11 shrink-0 items-center gap-2 border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors',
              selected ? 'border-accent text-fg' : 'border-transparent text-muted hover:text-fg',
              i === 2 && 'ml-auto',
            )}
          >
            {step !== undefined ? (
              <span className={cn('flex size-5 items-center justify-center rounded-full text-[11px] font-semibold', selected ? 'bg-accent text-accent-fg' : 'bg-subtle text-muted')}>
                {step}
              </span>
            ) : (
              <Icon className="size-4" />
            )}
            {label}
            {advanced && <span className="rounded-full bg-subtle px-1.5 py-0.5 text-[10px] font-semibold text-muted uppercase">{t('Avancé')}</span>}
          </button>
        );
      })}
    </div>
  );
}

interface MethodProps {
  index: number;
  icon: LucideIcon;
  title: string;
  subtitle: string;
  badge?: ReactNode;
  children: ReactNode;
}

/** Une façon de chercher : numérotée, avec son pré-requis en sous-titre. */
function Method({ index, icon: Icon, title, subtitle, badge, children }: MethodProps) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent/12 text-accent"><Icon className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-muted">{t('Option {0}', index)}</p>
          <h2 className="font-display text-lg font-semibold text-fg">{title}</h2>
          <p className="text-sm text-muted">{subtitle}</p>
        </div>
        {badge}
      </div>
      {children}
    </Card>
  );
}

function StatusPill({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium', ok ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300' : 'bg-subtle text-muted')}>
      <span className={cn('size-1.5 rounded-full', ok ? 'bg-emerald-500' : 'bg-muted')} aria-hidden /> {children}
    </span>
  );
}

function InboxCard() {
  const { data: apps = [] } = useApplications();
  const { inbox } = usePipeline();
  const waiting = apps.filter((a) => a.status === inbox.id).length;
  return (
    <Card className="p-5">
      <div className="flex items-center gap-3">
        <span className="flex size-10 items-center justify-center rounded-xl bg-accent/12 text-accent"><Inbox className="size-5" /></span>
        <div>
          <p className="font-display text-2xl font-semibold text-fg tabular-nums">{waiting}</p>
          <p className="text-xs text-muted">{waiting > 1 ? t('offres à trier') : t('offre à trier')}</p>
        </div>
      </div>
      <p className="mt-3 text-sm text-muted">{t('Toutes les offres trouvées arrivent dans « {0} », sans doublon avec celles que vous suivez déjà.', inbox.label)}</p>
      {waiting > 0 && (
        <Link to="/tri" className={buttonClasses('secondary', 'sm', 'mt-3')}>{t('Trier {0}', pluralize(waiting, 'offre'))} <ArrowRight /></Link>
      )}
    </Card>
  );
}

function SearchView({ profile, onProfile, onConnect }: { profile: SearchProfile; onProfile: () => void; onConnect: () => void }) {
  const { data: state } = useAssistant();
  if (!isProfileReady(profile)) {
    return (
      <Card className="flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center">
        <span className="flex size-11 items-center justify-center rounded-2xl bg-accent/12 text-accent"><UserRound className="size-5" /></span>
        <p className="flex-1 text-sm text-fg">{t('Indiquez au moins un métier ou un sujet dans votre profil pour lancer une recherche.')}</p>
        <Button variant="primary" onClick={onProfile}>{t('Compléter mon profil')} <ArrowRight /></Button>
      </Card>
    );
  }
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <div className="min-w-0 space-y-4">
        {state && (
          <Method
            index={1} icon={Bot} title={t('Depuis l’application')} subtitle={t('Le plus simple, avec Claude Code installé sur cet ordinateur.')}
            badge={<StatusPill ok={state.cliAvailable}>{state.cliAvailable ? t('Claude Code détecté') : t('Claude Code absent')}</StatusPill>}
          >
            <RunPanel state={state} offerCount={profile.offerCount} />
            {state.cliAvailable && <SchedulePanel />}
          </Method>
        )}
        <Method index={state ? 2 : 1} icon={ScrollText} title={t('Avec l’IA de votre choix')} subtitle={t('ChatGPT, Claude, Gemini… toute IA qui cherche sur le web.')}>
          <p className="mb-5 max-w-2xl text-sm text-muted">
            {t('Ce prompt est rédigé d’après votre profil. Envoyez-le à l’IA, puis importez sa réponse : les offres arrivent à trier.')}
          </p>
          <PromptPanel prompt={getPrompt('search')} profile={profile} />
        </Method>
        <Method index={state ? 3 : 2} icon={MessagesSquare} title={t('En conversation, avec une IA connectée')} subtitle={t('Facultatif, pour les utilisateurs avancés : Claude Desktop, Claude Code ou Codex.')}>
          <p className="max-w-2xl text-sm text-muted">
            {t('Votre IA lit votre profil et ajoute les offres pendant que vous discutez avec elle. Elle peut aussi faire le point sur vos relances et noter vos entretiens.')}
          </p>
          <Button className="mt-4" onClick={onConnect}><Cable /> {t('Voir comment la connecter')}</Button>
        </Method>
      </div>
      <aside className="space-y-4 lg:sticky lg:top-6">
        <ProfileSummary profile={profile} onEdit={onProfile} />
        <InboxCard />
      </aside>
    </div>
  );
}

/** Prompts rangés par usage ; « Trouver des offres » a sa place dans la vue Recherche. */
const PROMPT_GROUPS: readonly { title: string; prompts: readonly PromptDefinition[] }[] = [
  { title: t('Pour trouver des offres'), prompts: PROMPTS.filter((p) => p.scope === 'search' && p.id !== 'search') },
  { title: t('Pour une candidature'), prompts: PROMPTS.filter((p) => p.scope === 'application') },
  { title: t('Pour reprendre un ancien suivi'), prompts: PROMPTS.filter((p) => p.scope === 'data') },
];

/** Candidature concernée par un prompt : les plus récemment modifiées d'abord. */
function ApplicationPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { data: apps = [] } = useApplications();
  const sorted = useMemo(() => [...apps].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [apps]);
  return (
    <Field label={t('Candidature concernée')} htmlFor="prompt-app" className="max-w-md">
      <Select id="prompt-app" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">{t('Choisir une candidature…')}</option>
        {sorted.map((a) => <option key={a.id} value={a.id}>{offerTitle(a)}</option>)}
      </Select>
    </Field>
  );
}

function PromptsView({ profile }: { profile: SearchProfile }) {
  const [selected, setSelected] = useState<PromptDefinition>(PROMPT_GROUPS[0].prompts[0]);
  const [applicationId, setApplicationId] = useState('');
  const { data: apps = [] } = useApplications();
  const application = apps.find((a) => a.id === applicationId);
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <nav aria-label={t('Prompts')} className="space-y-5">
        <p className="px-1 text-sm text-muted">{t('Des demandes déjà rédigées à partir de votre profil, à envoyer à l’IA de votre choix.')}</p>
        {PROMPT_GROUPS.map((group) => (
          <div key={group.title}>
            <p className="mb-1 px-4 text-xs font-semibold tracking-wide text-muted uppercase">{group.title}</p>
            <ul className="space-y-1">
              {group.prompts.map((p) => (
                <li key={p.id}>
                  <button
                    type="button" onClick={() => setSelected(p)} aria-pressed={selected.id === p.id}
                    className={cn(
                      'w-full rounded-xl px-4 py-3 text-left ring-1 ring-inset transition-colors',
                      selected.id === p.id ? 'bg-accent/10 ring-accent/40' : 'ring-transparent hover:bg-subtle',
                    )}
                  >
                    <span className="block text-sm font-medium text-fg">{p.title}</span>
                    <span className="mt-0.5 block text-xs text-muted">{p.description}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
      <Card className="min-w-0 space-y-6 p-5 sm:p-6">
        <div>
          <h2 className="font-display text-lg font-semibold text-fg">{selected.title}</h2>
          <p className="mt-1 text-sm text-muted">{selected.description}</p>
        </div>
        {selected.scope === 'application' && <ApplicationPicker value={applicationId} onChange={setApplicationId} />}
        <PromptPanel key={selected.id} prompt={selected} profile={profile} application={selected.scope === 'application' ? application : undefined} />
      </Card>
    </div>
  );
}

function ConnectView() {
  const { data: state, error } = useAssistant();
  if (error) return <p className="text-sm text-fg">{errorMessage(error)}</p>;
  return state ? <ConnectPanel mcp={state.mcp} /> : <Spinner />;
}

export function AssistantPage() {
  const { data: profile, error } = useProfile();
  const [params, setParams] = useSearchParams();
  // Vue d'arrivée figée : compléter le profil ne doit pas faire changer de page en cours de saisie.
  const [initial, setInitial] = useState<View | null>(null);
  if (profile && initial === null) setInitial(isProfileReady(profile) ? 'recherche' : 'profil');

  if (error) return <p className="p-8 text-sm text-fg">{errorMessage(error)}</p>;
  if (!profile || initial === null) return <PageLoader />;

  const requested = params.get('vue');
  const view = isView(requested) ? requested : initial;
  const go = (next: View) => setParams({ vue: next });

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
      <PageHeader
        title={t('Recherche IA')}
        description={t('Décrivez une fois ce que vous cherchez : une IA trouve les offres, vous n’avez plus qu’à les trier.')}
      />
      <ViewTabs value={view} onChange={go} />
      {view === 'profil' && <ProfileForm saved={profile} onDone={() => go('recherche')} />}
      {view === 'recherche' && <SearchView profile={profile} onProfile={() => go('profil')} onConnect={() => go('connexion')} />}
      {view === 'prompts' && <PromptsView profile={profile} />}
      {view === 'connexion' && <ConnectView />}
    </div>
  );
}
