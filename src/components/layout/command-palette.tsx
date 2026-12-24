import { cn } from '@/lib/cn';
import { ClipboardList, CornerDownLeft, FolderOpen, FolderPlus, GraduationCap, Inbox, Plus, Search, Sparkles } from 'lucide-react';
import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { matchesSearch, offerTitle } from '@shared/text';
import { useSheetActions } from '@/hooks/use-sheet';
import { useActivateSearch, useApplications } from '@/lib/queries';
import { StatusBadge } from '../applications/status-badge';
import { openNewSearch, openTutorial, useTutorialOpen } from '@/lib/dialogs';
import { searchLabel, useActiveSearch } from '../searches';
import { Palette } from '../ui/dialog';
import { Kbd } from '../ui/misc';
import { NAV_ITEMS } from './nav';
import { t } from '@/lib/i18n';

interface Command {
  id: string;
  group: string;
  label: string;
  hint?: ReactNode;
  icon: ReactNode;
  run: () => void;
}

const MAX_APPS = 8;

function useCommands(query: string, close: () => void): Command[] {
  const { data: apps = [] } = useApplications();
  const navigate = useNavigate();
  const sheet = useSheetActions();
  const { active, searches } = useActiveSearch();
  const { mutate: activateSearch } = useActivateSearch();
  const touring = useTutorialOpen();

  return useMemo(() => {
    const go = (fn: () => void) => () => {
      close();
      fn();
    };
    const matching = apps
      .filter((a) => matchesSearch([a.company, a.position, a.location, ...a.tags], query))
      .slice(0, query ? MAX_APPS : 5)
      .map<Command>((a) => ({
        id: `app-${a.id}`,
        group: t('Candidatures'),
        label: offerTitle(a),
        hint: <StatusBadge status={a.status} />,
        icon: <span className="flex size-6 items-center justify-center rounded-md bg-subtle text-[11px] font-semibold text-muted">{a.company.charAt(0).toUpperCase()}</span>,
        run: go(() => sheet.open(a.id)),
      }));
    const actions: Command[] = [
      { id: 'new', group: t('Actions'), label: t('Nouvelle candidature'), icon: <Plus className="size-4" />, run: go(() => sheet.openNew()) },
      { id: 'search', group: t('Actions'), label: t('Chercher des offres avec une IA'), icon: <Sparkles className="size-4" />, run: go(() => navigate('/assistant')) },
      { id: 'triage', group: t('Actions'), label: t('Trier les offres reçues'), icon: <Inbox className="size-4" />, run: go(() => navigate('/tri')) },
      { id: 'report', group: t('Actions'), label: t('Relevé pour France Travail'), icon: <ClipboardList className="size-4" />, run: go(() => navigate('/import?vue=export')) },
      { id: 'tutorial', group: t('Actions'), label: t('Tutoriel : comment utiliser l’application'), icon: <GraduationCap className="size-4" />, run: go(openTutorial) },
      // Pas de changement de recherche pendant la visite.
      ...(touring ? [] : [
        { id: 'new-search', group: t('Recherches'), label: t('Nouvelle recherche…'), icon: <FolderPlus className="size-4" />, run: go(openNewSearch) },
        ...searches
          .filter((s) => s.id !== active?.id)
          .map<Command>((s) => ({
            id: `search-${s.id}`,
            group: t('Recherches'),
            label: t('Ouvrir la recherche « {0} »', searchLabel(s)),
            icon: <FolderOpen className="size-4" />,
            run: go(() => activateSearch(s.id)),
          })),
      ]),
    ];
    const pages: Command[] = NAV_ITEMS.map((item) => ({
      id: `nav-${item.to}`,
      group: t('Navigation'),
      label: item.label,
      hint: <span className="text-xs text-muted">{item.description}</span>,
      icon: <item.icon className="size-4" />,
      run: go(() => navigate(item.to)),
    }));
    const others = [...actions, ...pages].filter((c) => matchesSearch([c.label], query));
    return [...matching, ...others];
  }, [apps, query, close, navigate, sheet, searches, active, activateSearch, touring]);
}

interface PaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CommandPalette({ open, onOpenChange }: PaletteProps) {
  return (
    <Palette open={open} onOpenChange={onOpenChange} title={t('Rechercher')}>
      {open && <PaletteContent close={() => onOpenChange(false)} />}
    </Palette>
  );
}

function PaletteContent({ close }: { close: () => void }) {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const commands = useCommands(query, close);
  const current = Math.min(active, Math.max(commands.length - 1, 0));

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((current + 1) % Math.max(commands.length, 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((current - 1 + commands.length) % Math.max(commands.length, 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      commands[current]?.run();
    }
  };

  return (
    <div>
      <div className="flex items-center gap-3 border-b border-line px-4">
        <Search className="size-4 text-muted" />
        <input
          autoFocus
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKeyDown}
          placeholder={t('Rechercher une entreprise, un poste, une page…')}
          className="h-13 flex-1 bg-transparent text-sm text-fg placeholder:text-muted focus:outline-none"
          aria-label={t('Rechercher')}
        />
        <Kbd>{t('Échap')}</Kbd>
      </div>
      <ul className="max-h-[55vh] overflow-y-auto p-2" role="listbox">
        {commands.length === 0 && <li className="px-3 py-8 text-center text-sm text-muted">{t('Aucun résultat')}</li>}
        {commands.map((cmd, i) => (
          <li key={cmd.id}>
            {(i === 0 || commands[i - 1].group !== cmd.group) && (
              <p className="px-3 pt-2 pb-1 text-xs text-muted">{cmd.group}</p>
            )}
            <button
              type="button"
              role="option"
              aria-selected={i === current}
              onMouseMove={() => setActive(i)}
              onClick={cmd.run}
              className={cn(
                'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition',
                i === current ? 'bg-subtle text-fg' : 'text-fg/90',
              )}
            >
              <span className="text-muted">{cmd.icon}</span>
              <span className="min-w-0 flex-1 truncate">{cmd.label}</span>
              <span className="hidden shrink-0 sm:block">{cmd.hint}</span>
              {i === current && <CornerDownLeft className="size-3.5 text-muted" />}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
