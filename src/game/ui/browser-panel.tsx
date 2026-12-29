import { ArrowLeft, ArrowRight, ExternalLink, House, RotateCw, Send, Sparkles, X } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { BROWSER_PARTITION } from '@shared/browser';
import { findDuplicates } from '@shared/duplicates';
import type { Application, ApplicationCreateInput } from '@shared/schema';
import { WORK_MODES, WORK_MODE_LABELS } from '@shared/work';
import { normalizeText, offerTitle } from '@shared/text';
import { collectPage, type PageSnapshot } from '../../../extension/src/collect';
import { snapshotToDraft } from '../../../extension/src/offer';
import { cn } from '@/lib/cn';
import { LANG, t } from '@/lib/i18n';
import { useApplications, useCreateApplication, usePipeline, useProfile, useUpdateApplication } from '@/lib/queries';
import { PORTALS, samePage, toAddress } from '../address';
import { openOutside } from '../links';
import { PixelIcon } from './pixels';

/** Vue web d'Electron, absente des types du DOM. */
interface WebView extends HTMLElement {
  loadURL(url: string): Promise<void>;
  getURL(): string;
  goBack(): void;
  goForward(): void;
  canGoBack(): boolean;
  canGoForward(): boolean;
  reload(): void;
  stop(): void;
  executeJavaScript(code: string): Promise<unknown>;
}

export function hasBrowser(): boolean {
  return typeof (document.createElement('webview') as Partial<WebView>).loadURL === 'function';
}

/** La page où l'on s'était arrêté, retrouvée à la borne suivante. */
let lastAddress: string | null = null;

interface Navigation {
  url: string;
  title: string;
  loading: boolean;
  back: boolean;
  forward: boolean;
  error: string | null;
  /** Première page affichée : l'adresse de l'annonce, une fois les redirections suivies. */
  landing: string;
}
const IDLE: Navigation = { landing: '', url: '', title: '', loading: false, back: false, forward: false, error: null };

/** Une navigation interrompue par une autre n'est pas une erreur. */
const ABORTED = -3;

function useWebView(address: string | null) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const view = useRef<WebView | null>(null);
  const [state, setState] = useState<Navigation>(IDLE);
  const destination = useEffectEvent(() => address);

  useEffect(() => {
    const start = destination();
    if (!host || start === null) return undefined;
    const element = document.createElement('webview') as WebView;
    element.setAttribute('partition', BROWSER_PARTITION);
    // Les nouvelles fenêtres sont renvoyées dans cette vue par le processus principal.
    element.setAttribute('allowpopups', 'true');
    element.setAttribute('src', start);
    element.style.cssText = 'display:flex;width:100%;height:100%';
    const refresh = () => {
      const url = element.getURL();
      if (/^https?:/.test(url)) lastAddress = url;
      setState((s) => ({ ...s, url, back: element.canGoBack(), forward: element.canGoForward() }));
    };
    element.addEventListener('did-start-loading', () => setState((s) => ({ ...s, loading: true, error: null })));
    element.addEventListener('did-stop-loading', () => setState((s) => ({ ...s, loading: false, landing: s.landing || element.getURL() })));
    element.addEventListener('did-navigate', refresh);
    element.addEventListener('did-navigate-in-page', refresh);
    element.addEventListener('page-title-updated', (e) => setState((s) => ({ ...s, title: (e as Event & { title: string }).title })));
    element.addEventListener('did-fail-load', (e) => {
      const { errorCode, errorDescription, isMainFrame } = e as Event & { errorCode: number; errorDescription: string; isMainFrame: boolean };
      if (isMainFrame && errorCode !== ABORTED) setState((s) => ({ ...s, loading: false, error: errorDescription }));
    });
    host.append(element);
    view.current = element;
    return () => {
      element.remove();
      view.current = null;
      setState(IDLE);
    };
  }, [host]);

  return { setHost, view, state };
}

interface BrowserPanelProps {
  url?: string;
  /** Candidature en cours : une barre rappelle de la noter comme envoyée. */
  applicationId?: string;
  onClose: () => void;
}

export function BrowserPanel({ url, applicationId, onClose }: BrowserPanelProps) {
  const supported = hasBrowser();
  const [address, setAddress] = useState<string | null>(() => url ?? lastAddress);
  const [typed, setTyped] = useState('');
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ApplicationCreateInput | null>(null);
  const [reading, setReading] = useState(false);
  const { setHost, view, state } = useWebView(address);

  const go = (next: string) => {
    if (!supported) {
      window.open(next, '_blank', 'noopener,noreferrer');
      return;
    }
    setDraft(null);
    if (view.current) void view.current.loadURL(next).catch(() => undefined);
    setAddress(next);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next = toAddress(typed);
    if (next === null) return;
    setEditing(false);
    (document.activeElement as HTMLElement | null)?.blur();
    go(next);
  };

  const capture = async () => {
    if (!view.current) return;
    setReading(true);
    try {
      const snapshot = (await view.current.executeJavaScript(`(${collectPage.toString()})()`)) as PageSnapshot;
      const { workMode, deadline, ...offer } = snapshotToDraft(snapshot, LANG);
      setDraft({
        ...offer,
        position: offer.position.slice(0, 200),
        location: offer.location.slice(0, 200),
        salary: offer.salary.slice(0, 100),
        source: offer.source.slice(0, 100),
        workMode: WORK_MODES.find((mode) => mode === workMode || workMode.toLowerCase().includes(WORK_MODE_LABELS[mode].toLowerCase())) ?? '',
        deadline: deadline === '' ? null : deadline,
      });
    } catch {
      toast.error(t('Cette page ne se laisse pas lire. Notez l’offre à la main.'));
      setDraft({ company: '', position: '', url: state.url });
    } finally {
      setReading(false);
    }
  };

  const onPage = address !== null && supported;
  const pipeline = usePipeline();
  const applied = useApplications().data?.find((a) => a.id === applicationId);
  const offer = applied && pipeline.phaseOf(applied.status) === 'prospect' ? applied : undefined;
  // Enregistré ici et non dans le bouton : il disparaît dès que l'étape change, avant la réponse du serveur.
  const update = useUpdateApplication();
  const send = () => {
    if (offer) update.mutate({ id: offer.id, patch: { status: pipeline.first('sent').id } }, { onSuccess: onClose });
  };
  // Le bandeau reste sur la page de l'annonce ; ailleurs, un bouton suffit.
  const onOffer = offer !== undefined && address !== null && (state.url === '' || samePage(state.url, offer.url) || samePage(state.url, state.landing));
  return (
    <>
      <h2 className="sr-only">{onPage && state.title ? state.title : t('Navigateur')}</h2>
      <form onSubmit={submit} className="flex shrink-0 items-center gap-1.5 border-b-3 border-(--g-line) bg-(--g-paper) p-2">
        <NavButton label={t('Page précédente')} disabled={!state.back} onClick={() => view.current?.goBack()}><ArrowLeft /></NavButton>
        <NavButton label={t('Page suivante')} disabled={!state.forward} onClick={() => view.current?.goForward()}><ArrowRight /></NavButton>
        <NavButton label={state.loading ? t('Arrêter') : t('Recharger')} disabled={!onPage} onClick={() => (state.loading ? view.current?.stop() : view.current?.reload())}>{state.loading ? <X /> : <RotateCw />}</NavButton>
        <NavButton label={t('Sites d’offres')} disabled={address === null} onClick={() => { setAddress(null); setDraft(null); }}><House /></NavButton>
        <input
          className="g-input min-w-0 flex-1"
          value={editing ? typed : state.url || typed}
          onFocus={(e) => { setTyped(state.url); setEditing(true); e.target.select(); }}
          onBlur={() => setEditing(false)}
          onChange={(e) => setTyped(e.target.value)}
          placeholder={t('Adresse ou recherche')}
          aria-label={t('Adresse ou recherche')}
          spellCheck={false}
        />
        {onPage && <NavButton label={t('Ouvrir dans mon navigateur')} onClick={() => openOutside(state.url)}><ExternalLink /></NavButton>}
        {offer && !onOffer && <SentButton offer={offer} onSend={send} quiet />}
        {onPage && (
          <button type="button" className="g-btn g-btn-main g-btn-small" onClick={() => void capture()} disabled={reading || state.url === ''} title={t('Lire l’annonce affichée et l’ajouter à vos candidatures')}>
            <Sparkles /> <span className="max-md:sr-only">{t('Attraper cette offre')}</span>
          </button>
        )}
      </form>
      {offer && onOffer && (
        <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1 border-b-3 border-(--g-ink) bg-[#ffe3b8] px-3 py-2">
          <p className="min-w-0 flex-1 text-sm">{t('Vous postulez chez {0}', offerTitle(offer))}</p>
          <SentButton offer={offer} onSend={send} />
        </div>
      )}
      <div className="relative min-h-0 flex-1 bg-white">
        {state.loading && <div className="absolute inset-x-0 top-0 z-10 h-1 animate-pulse bg-(--g-orange)" aria-hidden />}
        {onPage ? <div ref={setHost} className="size-full" /> : <Portals onOpen={go} supported={supported} />}
        {state.error !== null && (
          <div className="absolute inset-0 grid place-items-center bg-(--g-paper) p-6 text-center">
            <div>
              <p className="font-display text-xl font-bold">{t('Page introuvable')}</p>
              <p className="mt-1 text-sm text-(--g-dim)">{state.error}</p>
              <button type="button" className="g-btn mt-4" onClick={() => view.current?.reload()}>{t('Réessayer')}</button>
            </div>
          </div>
        )}
        {draft && <CaptureCard draft={draft} onClose={() => setDraft(null)} />}
      </div>
    </>
  );
}

function NavButton({ label, children, ...props }: { label: string; children: React.ReactNode; disabled?: boolean; onClick: () => void }) {
  return <button type="button" className="g-btn g-btn-small g-btn-icon !w-8 shrink-0" aria-label={label} title={label} {...props}>{children}</button>;
}

function Portals({ onOpen, supported }: { onOpen: (url: string) => void; supported: boolean }) {
  const { data: profile } = useProfile();
  const [query, setQuery] = useState<string | null>(null);
  const role = query ?? profile?.roles[0] ?? '';
  const city = profile?.city ?? '';
  return (
    <div className="size-full overflow-y-auto bg-(--g-paper) p-5 sm:p-8">
      <div className="mx-auto max-w-3xl">
        <h3 className="font-display text-2xl font-bold">{t('Que cherchez-vous ?')}</h3>
        <input className="g-input mt-3 !min-h-11 text-base" value={role} onChange={(e) => setQuery(e.target.value)} placeholder={t('Métier, compétence…')} aria-label={t('Métier, compétence…')} />
        {city !== '' && <p className="mt-2 text-sm text-(--g-dim)">{t('Autour de {0}, d’après votre profil.', city)}</p>}
        <ul className="mt-5 grid gap-3 sm:grid-cols-2">
          {PORTALS.map((portal) => (
            <li key={portal.name}>
              <button type="button" onClick={() => onOpen(portal.url(role, city))} className="g-btn !min-h-14 w-full !justify-start text-base">
                <span className="size-4" style={{ background: portal.color }} aria-hidden /> {portal.name}
              </button>
            </li>
          ))}
        </ul>
        {supported
          ? <p className="mt-5 flex items-center gap-2.5 text-sm text-(--g-dim)"><PixelIcon id="alert" className="size-6 shrink-0" /> {t('Certains sites refusent la connexion avec Google, connectez-vous avec votre mot de passe du site dans ce cas-là.')}</p>
          : <p className="mt-5 text-sm text-(--g-dim)">{t('Le navigateur intégré n’existe que dans l’application de bureau. Ici, les sites s’ouvrent dans un nouvel onglet.')}</p>}
      </div>
    </div>
  );
}

/** `quiet` : hors de la page de l'annonce, seul le bouton reste. */
function SentButton({ offer, onSend, quiet = false }: { offer: Application; onSend: () => void; quiet?: boolean }) {
  return (
    <button type="button" className={cn('g-btn g-btn-small', !quiet && 'g-btn-main')} onClick={onSend} title={t('Noter comme envoyée, {0}', offerTitle(offer))}>
      <Send /> <span className={cn(quiet && 'max-md:sr-only')}>{t('C’est envoyé !')}</span>
    </button>
  );
}

function CaptureCard({ draft, onClose }: { draft: ApplicationCreateInput; onClose: () => void }) {
  const { data: apps = [] } = useApplications();
  const pipeline = usePipeline();
  const create = useCreateApplication();
  const [offer, setOffer] = useState(draft);
  const known: Application | undefined = findDuplicates({ company: offer.company, position: offer.position ?? '', location: offer.location ?? '', url: offer.url ?? '' }, apps).find((m) => m.reason !== 'company')?.application;
  const save = (e: FormEvent) => {
    e.preventDefault();
    create.mutate({ ...offer, company: offer.company.trim(), status: pipeline.ready.id }, {
      onSuccess: () => {
        // Une nouvelle entreprise s'annonce en ouvrant ses portes.
        if (apps.some((a) => normalizeText(a.company) === normalizeText(offer.company))) toast.success(t('Un dossier de plus chez {0}', offer.company.trim()));
        onClose();
      },
    });
  };
  const field = (name: 'company' | 'position' | 'location', label: string, required = false) => (
    <label className="block text-sm font-semibold">
      {label}
      <input className="g-input mt-1 font-normal" value={offer[name] ?? ''} required={required} maxLength={200} autoFocus={name === 'company' && offer.company === ''} onChange={(e) => setOffer({ ...offer, [name]: e.target.value })} />
    </label>
  );
  return (
    <form onSubmit={save} className="g-card g-rise absolute top-3 right-3 z-20 max-h-[calc(100%-1.5rem)] w-[min(22rem,calc(100%-1.5rem))] space-y-3 overflow-y-auto p-4">
      <p className="font-display text-lg font-bold">{t('Offre attrapée !')}</p>
      {field('company', t('Entreprise'), true)}
      {field('position', t('Poste'))}
      {field('location', t('Lieu'))}
      <p className={cn('text-sm', known ? 'font-semibold text-[#b3261e]' : 'text-(--g-dim)')}>
        {known ? t('Vous suivez déjà {0} ({1}).', offerTitle(known), pipeline.get(known.status).label) : t('Elle ira dans « {0} ».', pipeline.ready.label)}
      </p>
      <div className="flex justify-end gap-2">
        <button type="button" className="g-btn g-btn-small" onClick={onClose}>{t('Annuler')}</button>
        <button type="submit" className="g-btn g-btn-main g-btn-small" disabled={create.isPending || offer.company.trim() === ''}>{t('Ajouter à la ville')}</button>
      </div>
    </form>
  );
}
