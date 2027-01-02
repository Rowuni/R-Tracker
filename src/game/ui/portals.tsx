import { useState, type ReactNode } from 'react';
import { CONTRACTS, type SearchProfile } from '@shared/profile';
import { cn } from '@/lib/cn';
import { WORK_MODES } from '@shared/work';
import { t } from '@/lib/i18n';
import { CONTRACT_LABELS, WORK_MODE_LABELS } from '@/lib/labels';
import { useProfile } from '@/lib/queries';
import { PORTALS, type Missing, type Search } from '../portals';
import { PixelIcon } from './pixels';

/** Au-delà, la liste prendrait toute la place. */
const SUGGESTED = 8;

const MISSING: Readonly<Record<Missing, string>> = { city: t('lieu'), contracts: t('types d’offres'), modes: t('télétravail') };

const toggled = <T,>(list: readonly T[], item: T): T[] => (list.includes(item) ? list.filter((each) => each !== item) : [...list, item]);

interface SearchState {
  search: Search;
  profile: SearchProfile | undefined;
  onSearch: (patch: Partial<Search>) => void;
}

/** Part du profil ; ce que la personne change l'emporte, sans toucher au profil. */
export function useSearch(): SearchState {
  const { data: profile } = useProfile();
  const [typed, setTyped] = useState<Partial<Search>>({});
  const suggested: Search = {
    role: profile?.roles[0] ?? '', city: profile?.city ?? '', contracts: profile?.contracts ?? [], modes: profile?.workModes ?? [],
  };
  return { search: { ...suggested, ...typed }, profile, onSearch: (patch) => setTyped((now) => ({ ...now, ...patch })) };
}

interface PortalsProps extends SearchState {
  onOpen: (url: string) => void;
  /** Un navigateur est intégré au jeu. */
  supported: boolean;
}

/** La borne : quoi, où, quels types d'offres, puis sur quel site. */
export function Portals({ search, profile, onSearch, onOpen, supported }: PortalsProps) {
  const roles = (profile?.roles ?? []).slice(0, SUGGESTED);
  const wanted = profile?.contracts ?? [];
  // Ceux du profil d'abord.
  const contracts = [...wanted, ...CONTRACTS.filter((contract) => !wanted.includes(contract))];
  const empty = profile !== undefined && roles.length === 0 && profile.city === '' && wanted.length === 0 && profile.workModes.length === 0;
  return (
    <div className="size-full overflow-y-auto bg-(--g-paper) p-5 sm:p-8">
      <div className="mx-auto max-w-3xl">
        <h3 className="font-display text-2xl font-bold">{t('Que cherchez-vous ?')}</h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-[2fr_1fr]">
          <label className="block text-sm font-semibold">
            {t('Métier, compétence…')}
            <input className="g-input mt-1 !min-h-11 text-base font-normal" value={search.role} onChange={(e) => onSearch({ role: e.target.value })} />
          </label>
          <label className="block text-sm font-semibold">
            {t('Lieu')}
            <input className="g-input mt-1 !min-h-11 text-base font-normal" value={search.city} onChange={(e) => onSearch({ city: e.target.value })} placeholder={t('Toute la France')} />
          </label>
        </div>
        {roles.length > 1 && (
          <Choices label={t('Dans votre profil')}>
            {roles.map((role) => <Choice key={role} on={search.role === role} onClick={() => onSearch({ role })}>{role}</Choice>)}
          </Choices>
        )}
        <Choices label={t('Types d’offres')}>
          <Choice on={search.contracts.length === 0} onClick={() => onSearch({ contracts: [] })}>{t('Tous')}</Choice>
          {contracts.map((contract) => <Choice key={contract} on={search.contracts.includes(contract)} onClick={() => onSearch({ contracts: toggled(search.contracts, contract) })}>{CONTRACT_LABELS[contract]}</Choice>)}
        </Choices>
        <Choices label={t('Sur place ou à distance')}>
          <Choice on={search.modes.length === 0} onClick={() => onSearch({ modes: [] })}>{t('Peu importe')}</Choice>
          {WORK_MODES.map((mode) => <Choice key={mode} on={search.modes.includes(mode)} onClick={() => onSearch({ modes: toggled(search.modes, mode) })}>{WORK_MODE_LABELS[mode]}</Choice>)}
        </Choices>
        {empty && <p className="mt-3 text-sm text-(--g-dim)">{t('Remplissez votre profil dans la Recherche IA : cette page reprendra votre métier, votre ville, vos types de contrat et vos préférences de télétravail.')}</p>}
        <ul className="mt-5 grid gap-3 sm:grid-cols-2">
          {PORTALS.map(({ name, color, home, open }) => {
            const { url, missing, apart } = open(search);
            const notes = [
              home && t('Recherche à refaire sur le site'),
              missing.length > 0 && t('À choisir sur le site ({0})', missing.map((each) => MISSING[each]).join(', ')),
              apart.length > 0 && t('À chercher à part ({0})', apart.map((contract) => CONTRACT_LABELS[contract]).join(', ')),
            ].filter((note) => note !== false);
            return (
              <li key={name}>
                <button type="button" onClick={() => onOpen(url)} className="g-btn !min-h-14 w-full !justify-start text-left text-base">
                  <span className="size-4 shrink-0" style={{ background: color }} aria-hidden />
                  <span>{name}{notes.map((note) => <span key={note} className="block text-xs font-normal text-(--g-dim)">{note}</span>)}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {supported
          ? <p className="mt-5 flex items-center gap-2.5 text-sm text-(--g-dim)"><PixelIcon id="alert" className="size-6 shrink-0" /> {t('Certains sites refusent la connexion avec Google, connectez-vous avec votre mot de passe du site dans ce cas-là.')}</p>
          : <p className="mt-5 text-sm text-(--g-dim)">{t('Le navigateur intégré n’existe que dans l’application de bureau. Ici, les sites s’ouvrent dans un nouvel onglet.')}</p>}
      </div>
    </div>
  );
}

const Choices = ({ label, children }: { label: string; children: ReactNode }) => (
  <div role="group" aria-label={label} className="mt-3 flex flex-wrap items-center gap-2">
    <span className="text-sm font-semibold">{label}</span>
    {children}
  </div>
);

const Choice = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) => (
  <button type="button" aria-pressed={on} onClick={onClick} className={cn('g-btn g-btn-small', on && 'g-btn-main')}>{children}</button>
);
