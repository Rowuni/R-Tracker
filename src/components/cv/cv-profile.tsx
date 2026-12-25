import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import type { CvContent } from '@shared/cv/model';
import { proposeProfile, type Proposal, type ProposalField } from '@shared/cv/proposals';
import { updateProfile, type SearchProfile } from '@shared/profile';
import { errorMessage } from '@/lib/api';
import { LANG, t } from '@/lib/i18n';
import { CRITERION_LABELS } from '@/lib/labels';
import { useUpdateProfile } from '@/lib/queries';
import { Button, buttonClasses } from '../ui/button';
import { Card } from '../ui/card';
import { Textarea } from '../ui/field';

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
    case 'fill': return '';
  }
}

interface ProposalRowProps {
  proposal: Proposal;
  checked: boolean;
  onToggle: () => void;
  background: string;
  onBackground: (text: string) => void;
}

function ProposalRow({ proposal, checked, onToggle, background, onBackground }: ProposalRowProps) {
  const { field, values, effect } = proposal;
  const same = effect === 'same';
  const note = effectOf(proposal);
  return (
    <li className="flex gap-3 py-3.5">
      <input
        id={`cv-${field}`} type="checkbox" checked={checked} disabled={same} onChange={onToggle}
        className="mt-1 size-4 shrink-0 accent-[var(--accent)]"
      />
      <div className="min-w-0 flex-1">
        <label htmlFor={`cv-${field}`} className="text-sm font-medium text-fg">{FIELD_LABELS[field]}</label>
        {field === 'background' && !same
          ? <Textarea aria-label={FIELD_LABELS.background} value={background} maxLength={500} rows={4} disabled={!checked} onChange={(e) => onBackground(e.target.value)} className="mt-1.5" />
          : (
            <p className="mt-1.5 flex flex-wrap gap-1">
              {values.map((value) => <span key={value} className="max-w-full rounded-md bg-subtle px-2 py-0.5 text-xs font-medium break-words text-fg">{value}</span>)}
            </p>
          )}
        {note && <p className="mt-1.5 text-xs break-words text-muted">{note}</p>}
      </div>
    </li>
  );
}

export function CvProfile({ cv, profile }: { cv: CvContent; profile: SearchProfile }) {
  const { mutate, isPending } = useUpdateProfile();
  const [edited, setEdited] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const proposals = useMemo(() => proposeProfile(cv, profile, LANG).map((proposal): Proposal =>
    // Le texte corrigé ici vient d'être repris. Comparer la saisie en cours ferait disparaître le champ sous les doigts.
    proposal.field === 'background' && saved !== null && saved === profile.background
      ? { ...proposal, values: [profile.background], effect: 'same' }
      : proposal), [cv, profile, saved]);
  const [toggled, setToggled] = useState<ReadonlySet<ProposalField>>(new Set());
  const background = edited ?? proposals.find((p) => p.field === 'background')?.values[0] ?? '';
  // Rien de ce que la personne a écrit n'est remplacé sans qu'elle le coche.
  const isChecked = ({ field, effect }: Proposal) => effect !== 'same' && (effect !== 'replace') !== toggled.has(field);
  // Un champ vidé n'efface pas le parcours déjà écrit.
  const chosen = proposals.filter((p) => isChecked(p) && (p.field !== 'background' || background.trim() !== ''));

  const toggle = (field: ProposalField) => setToggled((previous) => {
    const next = new Set(previous);
    if (!next.delete(field)) next.add(field);
    return next;
  });

  const save = (next: SearchProfile, done: () => void) =>
    mutate(next, { onSuccess: done, onError: (error) => toast.error(errorMessage(error)) });

  // Hors de cette page, ou dans une autre recherche, « Annuler » écraserait un profil modifié depuis.
  const undo = useRef<string | number>(undefined);
  useEffect(() => () => {
    if (undo.current !== undefined) toast.dismiss(undo.current);
  }, []);

  const apply = () => {
    const changes = Object.assign({}, ...chosen.map((p) => (p.field === 'background' ? { background: background.trim() } : p.changes))) as Partial<SearchProfile>;
    save(updateProfile(profile, changes), () => {
      setToggled(new Set());
      if (changes.background !== undefined) setSaved(changes.background);
      if (undo.current !== undefined) toast.dismiss(undo.current);
      undo.current = toast.success(t('Profil mis à jour'), { action: { label: t('Annuler'), onClick: () => save(profile, () => toast.success(t('Profil rétabli'))) } });
    });
  };

  return (
    <Card className="min-w-0 p-5 sm:p-6">
      <h2 className="font-display text-lg font-semibold text-fg">{t('Remplir mon profil')}</h2>
      {proposals.length === 0
        ? <p className="mt-1 text-sm text-muted">{t('Rien à reprendre : ni métier, ni compétences, ni langues reconnus dans ce CV.')}</p>
        : (
          <>
            <p className="mt-1 text-sm text-muted">{t('Trouvé dans votre CV. Cochez ce que vous voulez reprendre.')}</p>
            <ul className="mt-2 divide-y divide-line">
              {proposals.map((proposal) => (
                <ProposalRow
                  key={proposal.field} proposal={proposal} checked={isChecked(proposal)} onToggle={() => toggle(proposal.field)}
                  background={background} onBackground={setEdited}
                />
              ))}
            </ul>
          </>
        )}
      <div className="mt-3 flex flex-wrap gap-2">
        {proposals.length > 0 && <Button variant="primary" disabled={chosen.length === 0 || isPending} onClick={apply}>{t('Mettre à jour mon profil')}</Button>}
        <Link to="/assistant?vue=profil" className={buttonClasses('ghost')}>{t('Voir mon profil')}</Link>
      </div>
    </Card>
  );
}
