import { CalendarPlus, DoorOpen, ExternalLink, FileText, MailCheck, Send } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { toLocalISODateTime } from '@shared/dates';
import type { Phase } from '@shared/pipeline';
import type { Application, ApplicationEvent } from '@shared/schema';
import { Stars } from '@/components/ui/stars';
import { useReminders } from '@/hooks/use-reminders';
import { ACHIEVEMENT_LABELS } from '@/lib/achievements';
import { cn } from '@/lib/cn';
import { formatDate, formatDue, formatRelative, formatTime } from '@/lib/format';
import { t } from '@/lib/i18n';
import { WORK_MODE_LABELS, eventTitle } from '@/lib/labels';
import { useAddEvent, useEvents, usePipeline, useUpdateApplication } from '@/lib/queries';
import type { Company } from '../companies';
import { measure, spell, textBox, type IconId } from '../core/bitmap';
import type { Industry } from '../industries';
import { accentOf } from '../models/industry-interiors';
import { PHASE_ICONS } from '../world/tones';
import { PixelIcon } from './pixels';
import { reachedPhase, STAGES } from './stages';

const INDUSTRY_ICONS: Readonly<Record<Industry, IconId>> = {
  tech: 'computer', telecom: 'antenna', finance: 'coin', health: 'health', energy: 'bolt', factory: 'workshop', aerospace: 'rocket',
  retail: 'shop', food: 'fork', media: 'film', education: 'school', public: 'columns', construction: 'helmet', transport: 'truck',
};
const EVENT_ICONS: Readonly<Record<ApplicationEvent['type'], IconId>> = {
  created: 'folder', status_change: 'pipeline', interview: 'interview', follow_up: 'post', call: 'bell', email: 'post', note: 'pencil', other: 'about',
};

const css = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;
const INK = 0x151a26;
const luminance = (color: number): number => [16, 8, 0].reduce((sum, shift, i) => {
  const c = ((color >> shift) & 255) / 255;
  return sum + (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][i];
}, 0);
/** Blanc tant qu'il se lit en grandes lettres sur cette couleur (contraste de 3), encre sinon. */
const inkOn = (color: number): number => (1.05 / (luminance(color) + 0.05) >= 3 ? 0xffffff : INK);

const initials = (name: string): string => name.split(/[\s\-&.,'’]+/).filter((word) => /[\p{L}\p{N}]/u.test(word)).slice(0, 2).map((word) => [...word][0]).join('').toUpperCase() || '?';

/** Blason de l'entreprise : ses initiales à ses couleurs, et son secteur. Aucun vrai logo n'est repris. */
function Crest({ company }: { company: Company }) {
  const accent = accentOf(company);
  const letters = initials(company.name);
  const { height, below } = textBox([letters]);
  const side = Math.max(measure(letters), height) + 2;
  return (
    <span aria-hidden className="relative mr-1.5 mb-1.5 shrink-0">
      <span className="block size-20 border-4 border-(--g-ink) bg-white p-1">
        <svg viewBox={`${(measure(letters) - side) / 2} ${(height - side) / 2} ${side} ${side}`} className="size-full" shapeRendering="crispEdges" fill={css(luminance(accent) > 0.6 ? INK : accent)}>
          {spell(letters).map(({ x, y, length }) => <rect key={`${x}:${y}`} x={x} y={height - 1 - y - below} width={length} height={1} />)}
        </svg>
      </span>
      {company.industry && <span className="absolute -right-2.5 -bottom-2.5 border-3 border-(--g-ink) bg-(--g-paper) p-0.5"><PixelIcon id={INDUSTRY_ICONS[company.industry]} className="size-6" /></span>}
    </span>
  );
}

function Track({ app, events }: { app: Application; events: readonly ApplicationEvent[] }) {
  const pipeline = usePipeline();
  const phase = pipeline.phaseOf(app.status);
  const stopped = !STAGES.includes(phase);
  const reached = STAGES.indexOf(reachedPhase(app, events, pipeline));
  // Arrêtée, elle n'ira pas plus loin : le chemin finit là où elle en était.
  const shown = STAGES.filter((id, i) => (stopped ? i === reached || (i < reached && pipeline.inPhase(id).length > 0) : id === phase || pipeline.inPhase(id).length > 0));
  const stage = (id: Phase, label: string, state: 'done' | 'now' | 'next' | 'end') => (
    <li key={id} aria-current={state === 'now' || state === 'end' ? 'step' : undefined} className="relative flex min-w-0 flex-1 flex-col items-center gap-1.5 text-center not-first:before:absolute not-first:before:top-[1.35rem] not-first:before:right-1/2 not-first:before:h-1 not-first:before:w-full not-first:before:bg-(--g-line) data-reached:not-first:before:bg-(--g-ink)" data-reached={state === 'next' ? undefined : ''}>
      <span className={cn('relative z-10 flex size-12 items-center justify-center border-3', state === 'next' ? 'border-(--g-line) bg-(--g-paper)' : 'border-(--g-ink) bg-white', state === 'now' && 'bg-(--g-orange)', state === 'end' && 'bg-[#ffd9cc]')}>
        <PixelIcon id={PHASE_ICONS[id]} className={cn('size-8', state === 'next' && 'opacity-35 grayscale')} />
      </span>
      <span className={cn('w-full truncate px-0.5 text-sm leading-tight', state === 'now' || state === 'end' ? 'font-bold' : 'text-(--g-dim)')} title={label}>{label}</span>
    </li>
  );
  return (
    <ol aria-label={t('Avancement')} className="flex">
      {shown.map((id) => {
        const at = STAGES.indexOf(id);
        const state = id === phase ? 'now' : at <= reached ? 'done' : 'next';
        return stage(id, pipeline.get(state === 'now' ? app.status : pipeline.first(id).id).label, state);
      })}
      {stopped && stage(phase, pipeline.get(app.status).label, 'end')}
    </ol>
  );
}

const Card = ({ title, icon, className, children }: { title: string; icon: IconId; className?: string; children: ReactNode }) => (
  <section aria-label={title} className={cn('flex flex-col border-3 border-(--g-line) bg-white', className)}>
    <h4 className="flex items-center gap-2 border-b-3 border-(--g-line) bg-(--g-soft) px-3 py-1.5 font-display text-sm font-bold"><PixelIcon id={icon} className="size-5" /> {title}</h4>
    {children}
  </section>
);

/** Bloc-notes : ce qu'on y écrit est gardé dès qu'on en sort, même en fermant la page. */
function Notepad({ app }: { app: Application }) {
  const { mutate } = useUpdateApplication();
  const [text, setText] = useState(app.notes);
  const [seen, setSeen] = useState(app.notes);
  // Notes changées ailleurs, dans la fiche complète par exemple : on les reprend, sauf si l'on écrivait ici.
  if (seen !== app.notes) {
    setSeen(app.notes);
    if (text === seen) setText(app.notes);
  }
  const save = () => {
    if (text !== app.notes) mutate({ id: app.id, patch: { notes: text } });
  };
  const latest = useRef(save);
  useEffect(() => { latest.current = save; });
  useEffect(() => () => latest.current(), []);
  return (
    <Card title={t('Notes')} icon="pencil" className="min-h-44 flex-1">
      <textarea
        aria-label={t('Notes')}
        value={text}
        maxLength={10_000}
        placeholder={t('Un nom, une impression, une question à poser. Écrivez ici, c’est gardé tout seul.')}
        onChange={(e) => setText(e.target.value)}
        onBlur={save}
        className="w-full flex-1 resize-none bg-[repeating-linear-gradient(#0000_0_1.6875rem,var(--g-line)_1.6875rem_1.75rem)] bg-local px-3 text-[0.9375rem] leading-7 outline-none placeholder:text-(--g-dim)"
      />
    </Card>
  );
}

export interface DossierProps {
  app: Application;
  company: Company;
  notice?: string;
  onApply: (app: Application) => void;
  onSheet: (id: string) => void;
}

const NO_EVENTS: readonly ApplicationEvent[] = [];

export function Dossier({ app, company, notice, onApply, onSheet }: DossierProps) {
  const pipeline = usePipeline();
  const update = useUpdateApplication();
  const addEvent = useAddEvent();
  const { data: all = NO_EVENTS } = useEvents();
  const reminder = useReminders().byId.get(app.id);
  const events = all.filter((e) => e.applicationId === app.id).sort((a, b) => (a.date < b.date ? 1 : -1));
  const now = toLocalISODateTime(new Date());
  const meeting = events.filter((e) => e.type === 'interview' && e.date >= now).at(-1);
  const steps: readonly { id: string; icon: IconId; title: string; date: string }[] = [
    ...events.filter((e) => e.type !== 'created').slice(0, 7).map(({ id, type, title, date }) => ({ id, icon: EVENT_ICONS[type], title: eventTitle(title), date })),
    { id: 'created', icon: 'folder', title: t('Ajoutée à votre suivi'), date: app.createdAt },
  ];
  const phase = pipeline.phaseOf(app.status);
  const group = pipeline.groupOf(app.status);
  const move = (status: string) => update.mutate({ id: app.id, patch: { status } });
  const accent = accentOf(company);
  const facts = ([
    ['interview', t('Entretien'), meeting && [formatDate(meeting.date), formatTime(meeting.date)].filter(Boolean).join(', ')],
    ['pin', t('Lieu'), [...new Set([app.location, app.workMode && WORK_MODE_LABELS[app.workMode]])].filter(Boolean).join(', ')],
    ['coin', t('Salaire'), app.salary],
    ['clock', t('Durée'), app.duration],
    ['calendar', t('Début'), app.startDate && formatDate(app.startDate)],
    ['ready', t('Envoyée le'), app.appliedAt && formatDate(app.appliedAt)],
    ['alert', t('Date limite'), app.deadline && formatDate(app.deadline)],
    ['person', t('Contact'), app.contactName || app.contactEmail],
    ['browser', t('Source'), app.source],
  ] as const).filter((fact): fact is readonly [IconId, string, string] & typeof fact => Boolean(fact[2]));
  return (
    <div className="@container flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <header className="flex shrink-0 items-center gap-4 border-b-4 border-(--g-ink) px-4 py-3 @xl:px-6" style={{ background: css(accent), color: css(inkOn(accent)) }}>
          <Crest company={company} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-xl leading-tight font-bold">{app.company}</p>
            <h3 className="line-clamp-2 font-display text-[1.75rem] leading-tight font-bold">{app.position || t('Poste non précisé')}</h3>
          </div>
          <span className="shrink-0 border-3 border-(--g-ink) bg-white px-2 py-1 max-sm:hidden"><Stars value={app.interest} size="md" className="align-middle" /></span>
        </header>
        <div className="flex flex-1 flex-col gap-4 p-4 @xl:px-6">
          {notice && <p role="status" className="flex items-center gap-3 border-3 border-(--g-orange) bg-white p-3 text-sm"><PixelIcon id="folder" className="size-7 shrink-0" /> {notice}</p>}
          <Track app={app} events={events} />
          <div className="grid flex-1 gap-4 @2xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
            <div className="flex min-w-0 flex-col gap-4">
              {reminder && (
                <p className="flex items-center gap-3 border-3 border-(--g-orange) bg-white px-3 py-2 text-sm">
                  <PixelIcon id="bell" className="size-8 shrink-0" />
                  <span className="min-w-0"><span className="block font-semibold">{reminder.reason}</span><span className={cn('text-(--g-dim)', reminder.overdueDays > 0 && 'font-semibold text-[#b3261e]')}>{formatDue(reminder)}</span></span>
                </p>
              )}
              {facts.length > 0 ? (
                <dl className="grid grid-cols-[repeat(auto-fill,minmax(12rem,1fr))] gap-3">
                  {facts.map(([icon, label, value]) => (
                    <div key={label} className="flex min-w-0 items-center gap-3 border-3 border-(--g-line) bg-white px-3 py-2.5">
                      <PixelIcon id={icon} className="size-9 shrink-0" />
                      <div className="min-w-0"><dt className="text-xs text-(--g-dim)">{label}</dt><dd className="leading-snug font-semibold wrap-break-word">{value}</dd></div>
                    </div>
                  ))}
                </dl>
              ) : <p className="border-3 border-dashed border-(--g-line) p-4 text-sm text-(--g-dim)">{t('Rien de noté pour l’instant. Le lieu, le salaire ou le contact s’ajoutent dans la fiche complète.')}</p>}
              {app.tags.length > 0 && <ul aria-label={t('Étiquettes')} className="flex flex-wrap gap-1.5">{app.tags.map((tag) => <li key={tag} className="border-2 border-(--g-line) bg-(--g-soft) px-2 py-0.5 text-xs font-semibold">{tag}</li>)}</ul>}
              <Notepad app={app} />
            </div>
            <div className="flex min-w-0 flex-col gap-4">
              <label className="block text-sm font-bold">
                {t('Étape')}
                <select className="g-input mt-1 font-normal" value={pipeline.isVisible(app.status) ? app.status : ''} onChange={(e) => move(e.target.value)}>
                  {!pipeline.isVisible(app.status) && <option value="" disabled>{pipeline.get(app.status).label}</option>}
                  {pipeline.columns.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </select>
              </label>
              <Card title={t('Historique')} icon="clock" className="flex-1">
                <ol className="space-y-3 p-3">
                  {steps.map(({ id, icon, title, date }) => (
                    <li key={id} className="flex items-start gap-2.5">
                      <PixelIcon id={icon} className="mt-0.5 size-6 shrink-0" />
                      <div className="min-w-0 text-sm leading-snug"><p className="font-semibold wrap-break-word">{title}</p><p className="text-xs text-(--g-dim)" title={formatDate(date)}>{formatRelative(date)}</p></div>
                    </li>
                  ))}
                </ol>
              </Card>
            </div>
          </div>
        </div>
      </div>
      <footer className="flex shrink-0 flex-wrap gap-2 border-t-3 border-(--g-line) bg-(--g-soft) p-3 @xl:px-5">
        {phase === 'prospect' && app.url !== '' && <button type="button" className="g-btn g-btn-main" onClick={() => onApply(app)}><ExternalLink /> {t('Postuler')}</button>}
        {phase === 'prospect' && (
          <button type="button" className={cn('g-btn', app.url === '' && 'g-btn-main')} disabled={update.isPending} onClick={() => move(pipeline.first('sent').id)}><Send /> {t('C’est envoyé !')}</button>
        )}
        {group === 'active' && (
          <button type="button" className="g-btn" disabled={addEvent.isPending} onClick={() => addEvent.mutate({ applicationId: app.id, input: { type: 'follow_up', date: toLocalISODateTime(new Date()) } })}><MailCheck /> {t('Je l’ai relancée')}</button>
        )}
        {(phase === 'sent' || phase === 'responded') && (
          <button type="button" className="g-btn" disabled={update.isPending} onClick={() => move(pipeline.first('interview').id)}><CalendarPlus /> {t('J’ai un entretien')}</button>
        )}
        {(phase === 'interview' || phase === 'offer') && pipeline.phaseOf(pipeline.discard.id) === 'withdrawn' && (
          <button type="button" className="g-btn" disabled={update.isPending} onClick={() => move(pipeline.discard.id)} title={t('Après un entretien ou une proposition, le succès « {0} » compte.', ACHIEVEMENT_LABELS['declined-1'])}><DoorOpen /> {t('C’est moi qui refuse')}</button>
        )}
        {phase !== 'prospect' && app.url !== '' && <button type="button" className="g-btn" onClick={() => onApply(app)}><ExternalLink /> {t('Voir l’annonce')}</button>}
        <button type="button" className="g-btn" onClick={() => onSheet(app.id)}><FileText /> {t('Fiche complète')}</button>
      </footer>
    </div>
  );
}
