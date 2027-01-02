import { FileUser } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import type { CvContent } from '@shared/cv/model';
import { proposeProfile, type Proposal, type ProposalField } from '@shared/cv/proposals';
import { PROFILE_LIST_LIMITS, type SearchProfile } from '@shared/profile';
import { useShownCv } from '@/hooks/use-shown-cv';
import { errorMessage } from '@/lib/api';
import { LANG, t } from '@/lib/i18n';
import { CRITERION_LABELS } from '@/lib/labels';
import { CvPicker } from '../cv/cv-picker';
import { Button, buttonClasses } from '../ui/button';
import { Modal } from '../ui/dialog';
import { PageLoader } from '../ui/misc';

const FIELD_LABELS: Readonly<Record<ProposalField, string>> = {
  roles: t('Métier recherché'),
  contracts: t('Types de contrat recherchés'),
  background: t('Formation, expérience et compétences'),
  languages: t('Langues de travail'),
  city: CRITERION_LABELS.city,
};

function effectOf({ effect, current }: Proposal): string {
  switch (effect) {
    case 'same': return t('Déjà dans votre profil');
    case 'add': return t('S’ajoute à : {0}', current.join(', '));
    case 'replace': return t('Remplace : {0}', current.join(', '));
    case 'full': return t('La liste de votre profil est pleine ({0} au maximum)', PROFILE_LIST_LIMITS.items);
    case 'fill': return '';
  }
}

const isLocked = ({ effect }: Proposal): boolean => effect === 'same' || effect === 'full';

interface ProposalRowProps {
  proposal: Proposal;
  checked: boolean;
  onToggle: () => void;
}

function ProposalRow({ proposal, checked, onToggle }: ProposalRowProps) {
  const note = effectOf(proposal);
  return (
    <li>
      <label className="flex gap-3 py-3 text-sm">
        <input type="checkbox" aria-label={FIELD_LABELS[proposal.field]} checked={checked} disabled={isLocked(proposal)} onChange={onToggle} className="mt-0.5 size-4 shrink-0 accent-[var(--accent)]" />
        <span className="min-w-0 flex-1 break-words">
          <span className="block font-medium text-fg">{FIELD_LABELS[proposal.field]}</span>
          <span className="block text-fg">{proposal.values.join(', ')}</span>
          {note && <span className="mt-0.5 block text-xs text-muted">{note}</span>}
        </span>
      </label>
    </li>
  );
}

interface ProposalsProps {
  cv: CvContent;
  profile: SearchProfile;
  onApply: (changes: Partial<SearchProfile>) => void;
}

function Proposals({ cv, profile, onApply }: ProposalsProps) {
  const proposals = useMemo(() => proposeProfile(cv, profile, LANG), [cv, profile]);
  const [toggled, setToggled] = useState<ReadonlySet<ProposalField>>(new Set());
  // Rien de ce que la personne a écrit n'est remplacé sans qu'elle le coche.
  const isChecked = (proposal: Proposal) => !isLocked(proposal) && (proposal.effect !== 'replace') !== toggled.has(proposal.field);
  const chosen = proposals.filter(isChecked);
  const toggle = (field: ProposalField) => setToggled(toggled.has(field) ? new Set([...toggled].filter((other) => other !== field)) : new Set([...toggled, field]));

  if (proposals.length === 0) return <p className="text-sm text-muted">{t('Rien à reprendre : ni métier, ni compétences, ni langues reconnus dans ce CV.')}</p>;
  return (
    <>
      <ul className="divide-y divide-line">
        {proposals.map((proposal) => <ProposalRow key={proposal.field} proposal={proposal} checked={isChecked(proposal)} onToggle={() => toggle(proposal.field)} />)}
      </ul>
      <div className="mt-4 flex justify-end">
        <Button variant="primary" disabled={chosen.length === 0} onClick={() => onApply(Object.assign({}, ...chosen.map(({ changes }) => changes)) as Partial<SearchProfile>)}>{t('Remplir mon profil')}</Button>
      </div>
    </>
  );
}

interface ProfileFromCvProps {
  profile: SearchProfile;
  patch: (changes: Partial<SearchProfile>) => void;
}

/** Reprend dans le formulaire ce qu'un CV importé dit déjà. */
export function ProfileFromCv({ profile, patch }: ProfileFromCvProps) {
  const { cvs, cv, isLoading, error, setShown } = useShownCv();
  const [open, setOpen] = useState(false);
  // « Annuler » s'applique au profil tel qu'il est alors, pas tel qu'il était à l'ouverture.
  const latest = useRef(patch);
  const notice = useRef<string | number>(undefined);
  useEffect(() => {
    latest.current = patch;
  }, [patch]);
  // Hors du formulaire, « Annuler » n'aurait plus d'effet.
  useEffect(() => () => void (notice.current !== undefined && toast.dismiss(notice.current)), []);

  const apply = (changes: Partial<SearchProfile>) => {
    const before = Object.fromEntries(Object.keys(changes).map((key) => [key, profile[key as keyof SearchProfile]])) as Partial<SearchProfile>;
    patch(changes);
    setOpen(false);
    notice.current = toast.success(t('Profil rempli'), { action: { label: t('Annuler'), onClick: () => latest.current(before) } });
  };

  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}><FileUser /> {t('Remplir avec mon CV')}</Button>
      <Modal open={open} onOpenChange={setOpen} title={t('Remplir mon profil grâce au CV')}>
        {cv
          ? (
            <>
              {cvs.length > 1 && <div className="mb-3"><CvPicker cvs={cvs} value={cv.id} label={t('CV à utiliser')} onChange={setShown} /></div>}
              <Proposals key={cv.id} cv={cv} profile={profile} onApply={apply} />
            </>
          )
          : error ? <p role="alert" className="text-sm text-fg">{errorMessage(error)}</p>
          : isLoading ? <PageLoader />
          : (
            <div className="flex flex-col items-start gap-4 text-sm text-muted">
              <p>{t('Importez d’abord un CV : son métier, son parcours, ses langues et sa ville pourront être repris ici.')}</p>
              <Link to="/cv" className={buttonClasses('primary')}>{t('Importer un CV')}</Link>
            </div>
          )}
      </Modal>
    </>
  );
}
