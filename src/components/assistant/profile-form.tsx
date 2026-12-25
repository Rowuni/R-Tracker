import { ArrowRight, FileUser } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import {
  COMPANY_TYPES,
  CONTRACTS,
  MAX_OFFERS,
  MIN_OFFERS,
  hasDuration,
  isProfileReady,
  rolesReadAsSectors,
  PROFILE_LIST_LIMITS,
  TRANSPORTS,
  TRAVEL_TIMES,
  formatTravelTime,
  type Criterion,
  type SearchProfile,
} from '@shared/profile';
import { COMMON_SOURCES, WORK_MODES } from '@shared/work';
import { useProfileDraft } from '@/hooks/use-profile-draft';
import { TagInput, type TagInputProps } from '../applications/tag-input';
import { Button, buttonClasses } from '../ui/button';
import { Card } from '../ui/card';
import { Field, Input, Select, Textarea } from '../ui/field';
import { Chips, ImportancePicker } from './choice-pickers';
import { cn } from '@/lib/cn';
import { t } from '@/lib/i18n';
import { COMPANY_TYPE_LABELS, CONTRACT_LABELS, CRITERION_LABELS, TRANSPORT_LABELS, WORK_MODE_LABELS } from '@/lib/labels';
function ListInput(props: TagInputProps) {
  return <TagInput {...props} limits={PROFILE_LIST_LIMITS} />;
}

interface SectionProps {
  profile: SearchProfile;
  patch: (changes: Partial<SearchProfile>) => void;
}

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold text-fg">{title}</h2>
        {action}
      </div>
      <div>{children}</div>
    </Card>
  );
}

const ROW = 'grid gap-x-6 gap-y-2 border-t border-line py-4 first:border-t-0 first:pt-0 last:pb-0 md:grid-cols-[10rem_minmax(0,1fr)_auto] md:items-center';

interface CriterionRowProps extends SectionProps {
  criterion: Criterion;
  htmlFor?: string;
  /** Repère pour la visite guidée. */
  tour?: string;
  children: ReactNode;
}

function CriterionRow({ criterion, profile, patch, htmlFor, tour, children }: CriterionRowProps) {
  const label = CRITERION_LABELS[criterion];
  return (
    <div className={ROW}>
      {htmlFor
        ? <label htmlFor={htmlFor} className="text-sm font-medium text-fg">{label}</label>
        : <span className="text-sm font-medium text-fg">{label}</span>}
      <div className="min-w-0">{children}</div>
      <div data-tour={tour} className="w-fit">
        <ImportancePicker
          criterion={label}
          value={profile.weights[criterion]}
          onChange={(level) => patch({ weights: { ...profile.weights, [criterion]: level } })}
        />
      </div>
    </div>
  );
}

function SituationSection({ profile, patch }: SectionProps) {
  const repeated = rolesReadAsSectors(profile);
  return (
    <Section title={t('Votre situation')} action={<Link to="/cv" className={buttonClasses('secondary', 'sm')}><FileUser /> {t('Remplir avec mon CV')}</Link>}>
      <div className="grid gap-4">
        <Field label={t('Métier recherché')} htmlFor="p-roles" note={t('Un métier, pas un secteur : « Comptable » plutôt que « Finance ».')}>
          <ListInput id="p-roles" value={profile.roles} onChange={(roles) => patch({ roles })} placeholder={t('Ex. Chargé de communication, Assistant RH, Data analyst')} />
          {repeated.length > 0 && <p role="status" className="text-xs font-medium text-fg">{t('{0} : déjà dans vos secteurs, donc l’IA ne le cherchera pas comme métier.', repeated.join(', '))}</p>}
        </Field>
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-medium text-muted">{t('Types de contrat recherchés')}</span>
          <Chips label={t('Types de contrat recherchés')} options={CONTRACTS} labels={CONTRACT_LABELS} value={profile.contracts} onChange={(contracts) => patch({ contracts })} />
          {profile.contracts.length === 0 && <p className="text-xs text-muted">{t('Aucun choix : tous les types de contrat sont acceptés.')}</p>}
        </div>
        <Field label={t('Formation, expérience et compétences')} htmlFor="p-background">
          <Input id="p-background" value={profile.background} maxLength={500} onChange={(e) => patch({ background: e.target.value })}
            placeholder={t('Ex. Licence de biologie, un an d’alternance en laboratoire')} />
        </Field>
      </div>
    </Section>
  );
}

/** Le trajet part de la ville : il partage son importance, et reste grisé sans elle. */
function TravelRow({ profile, patch }: SectionProps) {
  const disabled = profile.city.trim() === '';
  return (
    <fieldset disabled={disabled} aria-label={t('Trajet')} className={cn(ROW, disabled && '*:opacity-50 [&_*]:cursor-not-allowed')}>
      <span className="text-sm font-medium text-fg">{t('Trajet')}</span>
      <div className="flex min-w-0 flex-wrap gap-2 md:col-span-2">
        <Chips label={t('Moyens de transport')} options={TRANSPORTS} labels={TRANSPORT_LABELS} value={profile.transports} onChange={(transports) => patch({ transports })} />
        <Select
          aria-label={t('Temps de trajet maximum')}
          className="w-auto disabled:opacity-100"
          value={profile.maxTravelMinutes ?? ''}
          onChange={(e) => patch({ maxTravelMinutes: TRAVEL_TIMES.find((minutes) => String(minutes) === e.target.value) ?? null })}
        >
          <option value="">{t('Sans limite de temps')}</option>
          {TRAVEL_TIMES.map((minutes) => <option key={minutes} value={minutes}>{t('{0} maximum par aller', formatTravelTime(minutes))}</option>)}
        </Select>
      </div>
    </fieldset>
  );
}

function CriteriaSection({ profile, patch }: SectionProps) {
  const row = { profile, patch };
  return (
    <Section title={t('Ce que vous cherchez')}>
      <CriterionRow {...row} criterion="sectors" htmlFor="p-sectors" tour="importance">
        <ListInput id="p-sectors" value={profile.sectors} onChange={(sectors) => patch({ sectors })} placeholder={t('Ex. Santé, Énergie, Jeux vidéo')} />
      </CriterionRow>
      <CriterionRow {...row} criterion="city" htmlFor="p-city">
        <Input id="p-city" value={profile.city} maxLength={80} onChange={(e) => patch({ city: e.target.value })} placeholder={t('Ex. Lyon')} />
      </CriterionRow>
      <TravelRow {...row} />
      <CriterionRow {...row} criterion="workMode">
        <Chips label={t('Mode de travail')} options={WORK_MODES} labels={WORK_MODE_LABELS} value={profile.workModes} onChange={(workModes) => patch({ workModes })} />
      </CriterionRow>
      <CriterionRow {...row} criterion="dates">
        <div className={cn('grid gap-2', hasDuration(profile) && 'grid-cols-2')}>
          <Input aria-label={t('Date de début')} value={profile.startDate} maxLength={80} onChange={(e) => patch({ startDate: e.target.value })} placeholder={t('Début : ex. septembre, dès que possible')} />
          {hasDuration(profile) && <Input aria-label={t('Durée')} value={profile.duration} maxLength={80} onChange={(e) => patch({ duration: e.target.value })} placeholder={t('Durée : ex. 2 mois, 1 an')} />}
        </div>
      </CriterionRow>
      <CriterionRow {...row} criterion="salary" htmlFor="p-salary">
        <Input id="p-salary" value={profile.salary} maxLength={80} onChange={(e) => patch({ salary: e.target.value })} placeholder={t('Ex. 1 600 € brut par mois minimum')} />
      </CriterionRow>
      <CriterionRow {...row} criterion="companyTypes">
        <Chips label={t('Type d’entreprise')} options={COMPANY_TYPES} labels={COMPANY_TYPE_LABELS} value={profile.companyTypes} onChange={(companyTypes) => patch({ companyTypes })} />
      </CriterionRow>
    </Section>
  );
}

function DetailsSection({ profile, patch }: SectionProps) {
  return (
    <Section title={t('Pour affiner')}>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label={t('À écarter')} htmlFor="p-exclusions">
          <ListInput id="p-exclusions" value={profile.exclusions} onChange={(exclusions) => patch({ exclusions })} placeholder={t('Entreprises, mots-clés, missions')} />
        </Field>
        <Field label={t('Langues de travail')} htmlFor="p-languages">
          <ListInput id="p-languages" value={profile.languages} onChange={(languages) => patch({ languages })} placeholder={t('Ex. Français, Anglais')} />
        </Field>
        <Field label={t('Sites à consulter en priorité')} htmlFor="p-sources">
          <ListInput id="p-sources" value={profile.sources} onChange={(sources) => patch({ sources })} suggestions={COMMON_SOURCES} placeholder={t('Ex. LinkedIn, Welcome to the Jungle')} />
        </Field>
        <Field label={t('Nombre d’offres par recherche : {0}', profile.offerCount)} htmlFor="p-count">
          <input id="p-count" type="range" min={MIN_OFFERS} max={MAX_OFFERS} step={5} value={profile.offerCount}
            onChange={(e) => patch({ offerCount: Number(e.target.value) })} className="h-9 accent-[var(--accent)]" />
        </Field>
        <Field label={t('Autre chose que l’IA devrait savoir')} htmlFor="p-extra" className="md:col-span-2">
          <Textarea id="p-extra" value={profile.extra} maxLength={2000} onChange={(e) => patch({ extra: e.target.value })} rows={3} />
        </Field>
      </div>
    </Section>
  );
}

const STATUS_TEXT = { saved: t('Enregistré'), saving: t('Enregistrement…'), error: t('Non enregistré : vérifiez que l’application tourne.') } as const;

interface ProfileFormProps {
  saved: SearchProfile;
  onDone: () => void;
}

export function ProfileForm({ saved, onDone }: ProfileFormProps) {
  const { draft, patch, status } = useProfileDraft(saved);
  const ready = isProfileReady(draft);
  return (
    <form className="space-y-4" onSubmit={(e) => e.preventDefault()}>
      <SituationSection profile={draft} patch={patch} />
      <CriteriaSection profile={draft} patch={patch} />
      <DetailsSection profile={draft} patch={patch} />
      <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-4 bg-canvas py-3">
        <p className="text-sm text-muted" role="status">{ready ? STATUS_TEXT[status] : t('Indiquez au moins un métier.')}</p>
        <Button variant="primary" disabled={!ready} onClick={onDone}>{t('Passer à la recherche')} <ArrowRight /></Button>
      </div>
    </form>
  );
}
