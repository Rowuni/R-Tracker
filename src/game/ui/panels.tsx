import { CalendarPlus, Check, DoorOpen, ExternalLink, FileText, Lock, MailCheck, Send } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { toLocalISODateTime, todayISO } from '@shared/dates';
import { isUnlocked, type Progress } from '@shared/progress';
import type { Application } from '@shared/schema';
import { offerTitle } from '@shared/text';
import { StatusBadge } from '@/components/applications/status-badge';
import { Stars } from '@/components/ui/stars';
import { useReminders } from '@/hooks/use-reminders';
import { ACHIEVEMENT_GROUPS, ACHIEVEMENT_LABELS } from '@/lib/achievements';
import { cn } from '@/lib/cn';
import { formatDate, formatDue, formatNumber, pluralize } from '@/lib/format';
import { t } from '@/lib/i18n';
import { WORK_MODE_LABELS } from '@/lib/labels';
import { useAddEvent, useApplications, usePipeline, useUpdateApplication } from '@/lib/queries';
import type { Company } from '../companies';
import type { IconId } from '../core/bitmap';
import { COATS, HATS, SCARVES, type CoatId, type HatId, type ScarfId } from '../models/characters';
import { TROPHY_ICONS } from '../models/showcase';
import { readyToSend } from '../quests';
import { ALL_HATS, HAT_RULES, WARES, hatUnlocked, purse, type Save, type Ware, type WareId } from '../save';
import { signOf, useDevice } from './device';
import { PixelIcon } from './pixels';
import { COAT_NAMES, FOLDER_NAMES, HAT_NAMES, PANEL_NAMES, SCARF_NAMES, hatRule, wareText, type Folder } from './texts';

const HAT_IDS = Object.keys(HAT_RULES) as HatId[];
const COAT_IDS = Object.keys(COATS) as CoatId[];
const SCARF_IDS = Object.keys(SCARVES) as ScarfId[];

export interface CompanyPanelProps {
  company: Company;
  folder: Folder;
  selected: string | undefined;
  onSelect: (id: string) => void;
  onApply: (app: Application) => void;
  onSheet: (id: string) => void;
}

const inFolder = (company: Company, folder: Folder): readonly Application[] => (folder === 'current' ? company.applications : company[folder]);

/** Dossier à montrer. Celui qui vient de changer d'étape reste ouvert, même rangé ailleurs. */
export const dossierOf = (company: Company, folder: Folder, selected: string | undefined): Application | undefined =>
  [...company.applications, ...company.rejected, ...company.abandoned].find((a) => a.id === selected) ?? inFolder(company, folder)[0];

const MOVED: Readonly<Record<Folder, string>> = {
  current: t('Ce dossier a retrouvé un bureau.'),
  rejected: t('Le bureau est libéré. Ce dossier vous attend à l’accueil, parmi les refusés.'),
  abandoned: t('Le bureau est libéré. Ce dossier vous attend à l’accueil, parmi les abandonnés.'),
};

/** Ce que l'entreprise a sur vous : ses offres, et le prochain geste pour chacune. */
export function CompanyPanel({ company, folder, selected, onSelect, onApply, onSheet }: CompanyPanelProps) {
  const applications = inFolder(company, folder);
  const app = dossierOf(company, folder, selected);
  if (!app) return null;
  const home = (['current', 'rejected', 'abandoned'] as const).find((f) => inFolder(company, f).includes(app)) ?? folder;
  const named = folder !== 'current';
  return (
    <div className="flex min-h-0 flex-1 max-sm:flex-col">
      {(applications.length > (applications.includes(app) ? 1 : 0) || named) && (
        <ul className="shrink-0 space-y-1.5 overflow-y-auto border-(--g-line) bg-(--g-soft)/60 p-3 max-sm:max-h-36 max-sm:border-b-2 sm:w-64 sm:border-r-2" aria-label={FOLDER_NAMES[folder]}>
          {named && <li className="pb-1 font-display font-bold">{FOLDER_NAMES[folder]}</li>}
          {applications.map((a) => (
            <li key={a.id}>
              <button type="button" onClick={() => onSelect(a.id)} aria-pressed={a.id === app.id} className={cn('w-full border-2 px-3 py-2 text-left text-sm', a.id === app.id ? 'border-(--g-ink) bg-white' : 'border-transparent hover:bg-white/70')}>
                <span className="block truncate font-semibold">{a.position || t('Poste non précisé')}</span>
                <StatusBadge status={a.status} className="mt-1" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Dossier key={app.id} app={app} notice={home === folder ? undefined : MOVED[home]} onApply={onApply} onSheet={onSheet} />
    </div>
  );
}

function Dossier({ app, notice, onApply, onSheet }: { app: Application; notice?: string } & Pick<CompanyPanelProps, 'onApply' | 'onSheet'>) {
  const pipeline = usePipeline();
  const update = useUpdateApplication();
  const addEvent = useAddEvent();
  const phase = pipeline.phaseOf(app.status);
  const group = pipeline.groupOf(app.status);
  const move = (status: string) => update.mutate({ id: app.id, patch: { status } });
  const facts = [
    [t('Lieu'), [app.location, app.workMode && WORK_MODE_LABELS[app.workMode]].filter(Boolean).join(', ')],
    [t('Salaire'), app.salary],
    [t('Durée'), app.duration],
    [t('Envoyée le'), app.appliedAt && formatDate(app.appliedAt)],
    [t('Date limite'), app.deadline && formatDate(app.deadline)],
    [t('Contact'), app.contactName || app.contactEmail],
  ].filter((fact): fact is [string, string] => Boolean(fact[1]));
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5 sm:p-8">
        <div>
          <p className="font-semibold text-(--g-dim)">{app.company}</p>
          <h3 className="font-display text-2xl leading-tight font-bold">{app.position || t('Poste non précisé')}</h3>
          <div className="mt-2 flex flex-wrap items-center gap-3"><StatusBadge status={app.status} /><Stars value={app.interest} size="md" /></div>
        </div>
        {notice && <p role="status" className="flex items-center gap-3 border-2 border-(--g-orange) bg-white p-3 text-sm"><PixelIcon id="folder" className="size-7 shrink-0" /> {notice}</p>}
        {facts.length > 0 && (
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {facts.map(([label, value]) => <div key={label}><dt className="text-(--g-dim)">{label}</dt><dd className="font-semibold">{value}</dd></div>)}
          </dl>
        )}
        {app.notes !== '' && <p className="max-w-prose text-sm whitespace-pre-line">{app.notes}</p>}
        <label className="block max-w-xs text-sm font-semibold">
          {t('Étape')}
          <select className="g-input mt-1 font-normal" value={pipeline.isVisible(app.status) ? app.status : ''} onChange={(e) => move(e.target.value)}>
            {!pipeline.isVisible(app.status) && <option value="" disabled>{pipeline.get(app.status).label}</option>}
            {pipeline.columns.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </label>
      </div>
      <footer className="flex shrink-0 flex-wrap gap-2 border-t-3 border-(--g-line) p-3 sm:px-7">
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

export function PostPanel({ onSheet }: { onSheet: (id: string) => void }) {
  const { list } = useReminders();
  const addEvent = useAddEvent();
  const [sent, setSent] = useState<readonly string[]>([]);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-8">
      <h2 className="mb-5 font-display text-2xl font-bold">{PANEL_NAMES.post}</h2>
      {list.length === 0 && <p className="py-10 text-center">{t('Rien à relancer pour l’instant. Revenez quand une candidature aura attendu.')}</p>}
      <ul className="space-y-3">
        {list.map(({ application: app, kind, reason, ...due }) => (
          <li key={app.id} className="relative overflow-hidden border-2 border-(--g-ink) bg-white p-3 pl-5">
            {/* Liseré d'enveloppe par avion */}
            <span aria-hidden className="absolute inset-y-0 left-0 w-2 bg-[repeating-linear-gradient(135deg,#d8433f_0_8px,#fff_8px_14px,#2f5fa8_14px_22px,#fff_22px_28px)]" />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="min-w-0 flex-1 basis-56">
                <p className="truncate font-semibold">{offerTitle(app)}</p>
                <p className="text-sm text-(--g-dim)">{reason}</p>
                <p className={cn('text-xs font-semibold', due.overdueDays > 0 && 'text-[#b3261e]')}>{formatDue(due)}</p>
              </div>
              <div className="flex gap-2">
                <button type="button" className="g-btn g-btn-small" onClick={() => onSheet(app.id)}><FileText /> {t('Fiche')}</button>
                {kind !== 'deadline' && (
                  <button
                    type="button"
                    className="g-btn g-btn-main g-btn-small"
                    disabled={sent.includes(app.id)}
                    onClick={() => {
                      setSent([...sent, app.id]);
                      addEvent.mutate({ applicationId: app.id, input: { type: 'follow_up', date: toLocalISODateTime(new Date()) } }, { onError: () => setSent((ids) => ids.filter((id) => id !== app.id)) });
                    }}
                  >
                    <MailCheck /> {t('Relancée')}
                  </button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface ReadyPanelProps {
  onApply: (app: Application) => void;
  onSheet: (id: string) => void;
}

/** Candidatures prêtes : il ne reste qu'à les envoyer, la plus urgente d'abord. */
export function ReadyPanel({ onApply, onSheet }: ReadyPanelProps) {
  const { data: applications = [] } = useApplications();
  const pipeline = usePipeline();
  const update = useUpdateApplication();
  const list = readyToSend(applications, pipeline, todayISO());
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-8">
      <h2 className="mb-5 font-display text-2xl font-bold">{PANEL_NAMES.ready}</h2>
      {list.length === 0 && <p className="py-10 text-center">{t('Rien à envoyer pour l’instant. Les offres que vous gardez au tri arrivent ici.')}</p>}
      <ul className="space-y-3">
        {list.map((app) => (
          <li key={app.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-2 border-(--g-ink) bg-white p-3">
            <div className="min-w-0 flex-1 basis-56">
              <p className="truncate font-semibold">{offerTitle(app)}</p>
              <p className="flex flex-wrap items-center gap-x-3 text-sm text-(--g-dim)">
                <Stars value={app.interest} size="xs" />
                {app.deadline && <span>{t('Avant le {0}', formatDate(app.deadline))}</span>}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="g-btn g-btn-small" onClick={() => onSheet(app.id)}><FileText /> {t('Fiche')}</button>
              <button type="button" className={cn('g-btn g-btn-small', app.url === '' && 'g-btn-main')} disabled={update.isPending} onClick={() => update.mutate({ id: app.id, patch: { status: pipeline.first('sent').id } })}><Send /> {t('C’est envoyé !')}</button>
              {app.url !== '' && <button type="button" className="g-btn g-btn-main g-btn-small" onClick={() => onApply(app)}><ExternalLink /> {t('Postuler')}</button>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

interface WardrobeProps {
  save: Save;
  level: number;
  onWear: (outfit: Partial<Save>) => void;
}

const css = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;

/** Pastille aux couleurs du modèle. */
const Swatch = ({ main, accent, flag = false }: { main: number; accent: number; flag?: boolean }) => (
  <span className="relative size-10 shrink-0 border-3 border-(--g-ink)" style={{ background: flag ? 'linear-gradient(90deg, #1f3fa0 0 33.3%, #ffffff 33.3% 66.6%, #e1252f 66.6%)' : css(main) }} aria-hidden>
    <span className="absolute -right-1 -bottom-1 size-4 border-3 border-(--g-ink)" style={{ background: css(accent) }} />
  </span>
);

interface GarmentProps {
  name: string;
  colors: readonly [number, number];
  /** Tricolore. */
  flag?: boolean;
  worn: boolean;
  /** Ce qu'il faut pour l'avoir, tant qu'on ne l'a pas. */
  locked: string | null;
  onWear: () => void;
}

const Garment = ({ name, colors: [main, accent], flag, worn, locked, onWear }: GarmentProps) => (
  <li>
    <button type="button" disabled={locked !== null} aria-pressed={worn} onClick={onWear} className={cn('g-btn h-full w-full flex-col !gap-1.5 !px-2 !py-3', worn && 'g-btn-main')}>
      <Swatch main={main} accent={accent} flag={flag} />
      <span className="leading-tight">{name}</span>
      <span className="flex items-center gap-1 text-xs font-medium">{worn ? <><Check /> {t('Porté')}</> : locked === null ? t('Débloqué') : <><Lock /> {locked}</>}</span>
    </button>
  </li>
);

const wareColors = (id: WareId): readonly [number, number] | null => {
  if (id.startsWith('coat-')) {
    const { fur, light } = COATS[id.slice('coat-'.length) as CoatId];
    return [fur, light];
  }
  return id.startsWith('scarf-') ? [SCARVES[id.slice('scarf-'.length) as ScarfId], COATS.fox.fur] : null;
};

export function Wardrobe({ save, level, onWear }: WardrobeProps) {
  const state = { level, grapes: save.grapes.total, ducklings: save.ducklings.length, gift: save.gift, owned: save.owned };
  const priceOf = (id: WareId): string | null => {
    const ware = WARES.find((w) => w.id === id);
    return ware && !save.owned.includes(id) ? t('{0} grappes au marché', ware.price) : null;
  };
  const rack = (title: string, items: ReactNode) => (
    <section aria-label={title} className="mb-5">
      <h3 className="mb-2 font-display font-bold">{title}</h3>
      <ul className="grid grid-cols-2 gap-3">{items}</ul>
    </section>
  );
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4">
      {rack(t('Sur la tête'), HAT_IDS.map((id) => (
        <Garment key={id} name={HAT_NAMES[id]} colors={[HATS[id][0]?.color ?? COATS.fox.fur, HATS[id].at(-1)?.color ?? COATS.fox.light]} worn={save.hat === id} locked={hatUnlocked(id, state) || save.owned.includes(ALL_HATS) ? null : hatRule(id)} onWear={() => onWear({ hat: id })} />
      )))}
      {rack(t('Autour du cou'), SCARF_IDS.map((id) => (
        <Garment key={id} name={SCARF_NAMES[id]} flag={id === 'france'} colors={[SCARVES[id], COATS.fox.fur]} worn={save.scarf === id} locked={priceOf(`scarf-${id}`)} onWear={() => onWear({ scarf: id })} />
      )))}
      {rack(t('Pelage'), COAT_IDS.map((id) => (
        <Garment key={id} name={COAT_NAMES[id]} colors={[COATS[id].fur, COATS[id].light]} worn={save.coat === id} locked={priceOf(`coat-${id}`)} onWear={() => onWear({ coat: id })} />
      )))}
      <p className="text-sm text-(--g-dim)">{t('Vous avez ramassé {0} grappes et retrouvé {1} canetons sur 5.', state.grapes, state.ducklings)}</p>
    </div>
  );
}

const WARE_ICONS: Readonly<Partial<Record<WareId, IconId>>> = { rocket: 'rocket', nose: 'fox', boots: 'mouse', 'hat-propeller': 'propeller' };

interface ShopProps {
  save: Save;
  onBuy: (ware: Ware) => void;
}

/** L'étal du marché : les grappes ramassées en ville s'y échangent. */
export function Shop({ save, onBuy }: ShopProps) {
  const pocket = purse(save);
  const device = useDevice();
  /** À quoi sert l'article ; une fois acheté, comment s'en servir. */
  const helpOf = (id: WareId, hint: string): string => {
    if (id === 'rocket' && save.rockets > 0) return t('Vous en avez {0}. Dehors, appuyez sur {1}.', save.rockets, signOf('rocket', save.keys, device));
    if (id === 'hat-propeller' && save.owned.includes(id)) return t('Dehors, gardez {0} enfoncé pour vous envoler.', signOf('jump', save.keys, device));
    return hint;
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <p role="status" className="flex shrink-0 items-center gap-2 border-b-3 border-(--g-line) px-4 py-2.5 font-display font-bold"><PixelIcon id="grapes" className="size-7" /> {t('{0} en poche', pluralize(pocket, 'grappe'))}</p>
      <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto p-4">
        {WARES.map((ware) => {
          const { name, hint } = wareText(ware.id);
          const colors = wareColors(ware.id);
          const icon = WARE_ICONS[ware.id];
          const owned = save.owned.includes(ware.id);
          return (
            <li key={ware.id} className="flex items-center gap-3 border-2 border-(--g-line) bg-white p-2.5">
              {colors ? <Swatch main={colors[0]} accent={colors[1]} /> : icon && <PixelIcon id={icon} className="size-10 shrink-0" />}
              <div className="min-w-0 flex-1"><p className="text-sm leading-tight font-semibold">{name}</p><p className="text-xs text-(--g-dim)">{helpOf(ware.id, hint)}</p></div>
              {owned
                ? <span className="flex items-center gap-1 text-sm font-semibold text-(--g-teal)"><Check className="size-4" /> {t('À vous')}</span>
                : <button type="button" className={cn('g-btn g-btn-small shrink-0', pocket >= ware.price && 'g-btn-main')} disabled={pocket < ware.price} onClick={() => onBuy(ware)} aria-label={t('Acheter {0} pour {1}', name, pluralize(ware.price, 'grappe'))}>{ware.price} <PixelIcon id="grapes" /></button>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

interface TrophiesProps {
  progress: Progress | null;
  /** Éclaire ce succès dans la vitrine. */
  onLook: (id: string | null) => void;
}

/** La liste de la vitrine : le même dessin, ce qu'il récompense, et où vous en êtes. */
export function Trophies({ progress, onLook }: TrophiesProps) {
  useEffect(() => () => onLook(null), [onLook]);
  if (!progress) return null;
  const byId = new Map(progress.achievements.map((a) => [a.id, a]));
  const left = progress.levelSize - progress.levelXp;
  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-4">
      <p className="font-display text-xl font-bold">{t('Niveau {0}', progress.level)}</p>
      <p className="text-sm text-(--g-dim)">{t('{0} XP, encore {1} avant le niveau {2}', formatNumber(progress.xp), formatNumber(left), progress.level + 1)}</p>
      {ACHIEVEMENT_GROUPS.map(({ label, ids }) => (
        <section key={label} aria-label={label} className="mt-4">
          <h3 className="mb-1.5 font-display text-sm font-bold">{label}</h3>
          <ul className="space-y-1.5">
            {ids.map((id) => {
              const achievement = byId.get(id);
              if (!achievement) return null;
              const { count, goal, date } = achievement;
              const open = isUnlocked(achievement);
              return (
                <li key={id} onMouseEnter={() => onLook(id)} onMouseLeave={() => onLook(null)} className={cn('flex items-center gap-3 border-2 p-2 hover:border-(--g-ink)', open ? 'border-(--g-orange) bg-white' : 'border-(--g-line)')}>
                  <PixelIcon id={TROPHY_ICONS[id]} className={cn('size-9 shrink-0', !open && 'opacity-45 grayscale')} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm leading-tight font-semibold">{ACHIEVEMENT_LABELS[id]}</p>
                    {open
                      ? <p className="text-xs text-(--g-dim)">{date === null ? t('Obtenu') : t('Obtenu le {0}', formatDate(date))}</p>
                      : (
                        <div className="mt-1 flex items-center gap-2">
                          <div className="h-2.5 flex-1 border-2 border-(--g-ink) bg-white" role="meter" aria-valuemin={0} aria-valuemax={goal} aria-valuenow={count} aria-label={ACHIEVEMENT_LABELS[id]}>
                            <div className="h-full bg-(--g-orange)" style={{ width: `${(count / goal) * 100}%` }} />
                          </div>
                          <span className="text-xs tabular-nums">{t('{0} sur {1}', count, goal)}</span>
                        </div>
                      )}
                  </div>
                  {open && <Check className="size-5 shrink-0 text-(--g-teal)" aria-hidden />}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
