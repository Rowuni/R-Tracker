import {
  Bell, Check, Database, Download, FileSpreadsheet, FolderOpen, HardDrive, Keyboard, Languages, Monitor, Moon, Palette, Puzzle,
  RotateCcw, Sun, Timer, Trash2, type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { toast } from 'sonner';
import { DATE_FORMATS, type DateFormat } from '@shared/dates';
import { backupSchema, type Settings } from '@shared/schema';
import { ExportDialog } from '@/components/export-dialog';
import { AutoBackupCard } from '@/components/settings/auto-backup-card';
import { ExtensionCard } from '@/components/settings/extension-card';
import { CallShortcutSwitch } from '@/components/settings/call-shortcut';
import { NotificationsCard } from '@/components/settings/notifications-card';
import { PauseCard } from '@/components/settings/pause-card';
import { UninstallCard } from '@/components/settings/uninstall-card';
import { SearchesCard } from '@/components/settings/searches-card';
import { Button } from '@/components/ui/button';
import { Card, CardBody, CardHeader } from '@/components/ui/card';
import { useConfirm } from '@/components/ui/confirm';
import { Modal } from '@/components/ui/dialog';
import { Field, Input } from '@/components/ui/field';
import { Kbd, PageHeader, Segmented } from '@/components/ui/misc';
import { api, errorMessage } from '@/lib/api';
import { downloadJson, timestampForFile } from '@/lib/download';
import { pluralize } from '@/lib/format';
import { useApplications, useResetData, useRestoreBackup, useSettings, useSystem, useUpdateSettings } from '@/lib/queries';
import { decodeText } from '@/lib/text-decode';
import { cn } from '@/lib/cn';
import { DATE_FORMAT_PATTERNS, useDateFormat } from '@/lib/date-format';
import { PALETTES, PALETTE_META, useTheme, type ThemePreference } from '@/lib/theme';
import { LANG, LANGUAGES, LANGUAGE_META, setLanguage, t, type Language } from '@/lib/i18n';

type NumberSetting = 'followUpDays' | 'noAnswerWeeks' | 'weeklyGoal' | 'weeklyTriageGoal';

const NUMBER_SETTINGS: readonly { key: NumberSetting; label: string; hint: string; min: number; max: number }[] = [
  { key: 'followUpDays', label: t('Délai avant relance (jours)'), hint: t('Une candidature sans réponse depuis ce délai apparaît dans « À faire ».'), min: 1, max: 90 },
  {
    key: 'noAnswerWeeks', label: t('Classer « Sans réponse » après (semaines)'),
    hint: t('Propose de classer les candidatures restées sans nouvelles depuis ce délai. 0 pour désactiver.'), min: 0, max: 26,
  },
  { key: 'weeklyGoal', label: t('Objectif de candidatures par semaine'), hint: t('0 pour désactiver l’objectif.'), min: 0, max: 100 },
  {
    key: 'weeklyTriageGoal', label: t('Objectif d’offres triées par semaine'),
    hint: t('Offres sorties de « À trier ». Chaque offre ne compte qu’une fois. 0 pour désactiver.'), min: 0, max: 500,
  },
];

type NumberDraft = Record<NumberSetting, string>;

const toDraft = (settings: Settings): NumberDraft =>
  Object.fromEntries(NUMBER_SETTINGS.map(({ key }) => [key, String(settings[key])])) as NumberDraft;

function numberError(value: string, min: number, max: number): string | null {
  if (value === '') return t('Indiquez un nombre.');
  const n = Number(value);
  return n < min || n > max ? t('Entre {0} et {1}.', min, max) : null;
}

function PreferencesCard() {
  const settings = useSettings();
  const save = useUpdateSettings();
  const [draft, setDraft] = useState<NumberDraft>(() => toDraft(settings));
  // Réglages rechargés ailleurs : le formulaire repart d'eux.
  const [base, setBase] = useState(settings);
  if (base !== settings) {
    setBase(settings);
    // Une pause change aussi les réglages : la saisie en cours reste.
    if (NUMBER_SETTINGS.some(({ key }) => base[key] !== settings[key])) setDraft(toDraft(settings));
  }

  const errors = Object.fromEntries(NUMBER_SETTINGS.map(({ key, min, max }) => [key, numberError(draft[key], min, max)]));
  const valid = Object.values(errors).every((e) => e === null);
  const dirty = NUMBER_SETTINGS.some(({ key }) => draft[key] !== String(settings[key]));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    const values = Object.fromEntries(NUMBER_SETTINGS.map(({ key }) => [key, Number(draft[key])]));
    save.mutate({ ...settings, ...values }, { onSuccess: () => toast.success(t('Préférences enregistrées')) });
  };

  return (
    <Card>
      <CardHeader icon={<Timer />} title={t('Suivi et objectifs')} description={t('Règles utilisées pour les rappels et les objectifs de la semaine.')} />
      <CardBody>
        <form onSubmit={submit} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {NUMBER_SETTINGS.map(({ key, label, hint, min, max }) => (
            <Field key={key} label={label} htmlFor={`s-${key}`} hint={hint} error={errors[key] ?? undefined}>
              <Input id={`s-${key}`} inputMode="numeric" autoComplete="off" value={draft[key]} invalid={errors[key] !== null}
                title={t('Entre {0} et {1}', min, max)}
                onChange={(e) => setDraft({ ...draft, [key]: e.target.value.replace(/\D/g, '').slice(0, 3) })} />
            </Field>
          ))}
          <div className="sm:col-span-2">
            <Button type="submit" variant="primary" disabled={!dirty || !valid || save.isPending}>{t('Enregistrer')}</Button>
          </div>
        </form>
      </CardBody>
    </Card>
  );
}

function PalettePicker() {
  const { palette, setPalette, resolved } = useTheme();
  return (
    <div role="radiogroup" aria-label={t('Couleur de l’application')} className="grid grid-cols-3 gap-2 sm:grid-cols-5">
      {PALETTES.map((p) => {
        const { label, swatch } = PALETTE_META[p];
        const selected = palette === p;
        return (
          <button
            key={p} type="button" role="radio" aria-checked={selected} onClick={() => setPalette(p)}
            className={cn(
              'flex flex-col items-center gap-1.5 rounded-xl p-2 text-xs font-medium ring-1 ring-inset transition-colors',
              selected ? 'bg-accent/10 text-fg ring-accent/50' : 'text-muted ring-line hover:bg-subtle hover:text-fg',
            )}
          >
            <span className="flex size-8 items-center justify-center rounded-full text-white shadow-sm" style={{ background: swatch[resolved] }}>
              {selected && <Check className="size-4" strokeWidth={3} style={{ color: resolved === 'dark' ? '#0b0b0b' : '#fff' }} />}
            </span>
            {label}
          </button>
        );
      })}
    </div>
  );
}

function AppearanceCard() {
  const { preference, setPreference } = useTheme();
  const [dateFormat, setDateFormat] = useDateFormat();
  const changeLanguage = async (lang: Language) => {
    await api.updateSettings({ language: lang }).catch(() => undefined);
    setLanguage(lang);
  };
  return (
    <Card>
      <CardHeader icon={<Palette />} title={t('Apparence')} description={t('Langue, thème, couleur et format des dates, propres à cet ordinateur.')} />
      <CardBody className="grid gap-6 md:grid-cols-[minmax(0,1fr)_auto]">
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted">{t('Couleur de l’application')}</p>
          <PalettePicker />
        </div>
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted">{t('Thème')}</p>
            <Segmented<ThemePreference>
          label={t('Thème')}
          value={preference}
          onChange={setPreference}
          options={[
            { value: 'light', label: t('Clair'), icon: <Sun /> },
            { value: 'dark', label: t('Sombre'), icon: <Moon /> },
            { value: 'system', label: t('Système'), icon: <Monitor /> },
          ]}
            />
          </div>
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted">{t('Langue')}</p>
            <Segmented<Language>
              label={t('Langue')}
              value={LANG}
              onChange={(lang) => void changeLanguage(lang)}
              options={LANGUAGES.map((lang) => ({ value: lang, label: LANGUAGE_META[lang].label, icon: <Languages /> }))}
            />
          </div>
          <div className="space-y-2" data-tour="date-format">
            <p className="text-xs font-medium text-muted">{t('Format des dates')}</p>
            <Segmented<DateFormat>
              label={t('Format des dates')}
              value={dateFormat}
              onChange={setDateFormat}
              options={DATE_FORMATS.map((format) => ({ value: format, label: DATE_FORMAT_PATTERNS[format] }))}
            />
            <p className="max-w-xs text-xs text-muted">{t('Pour saisir une date. Les dates écrites en toutes lettres (12 déc.) ne changent pas.')}</p>
          </div>
        </div>
      </CardBody>
    </Card>
  );
}

function DataCard() {
  const { data: apps = [] } = useApplications();
  const { data: system } = useSystem();
  const restore = useRestoreBackup();
  const confirm = useConfirm();
  const fileInput = useRef<HTMLInputElement>(null);
  const [exportOpen, setExportOpen] = useState(false);

  const backup = async () => {
    try {
      downloadJson(await api.getBackup(), `sauvegarde_r-tracker_${timestampForFile()}.json`);
      toast.success(t('Sauvegarde téléchargée'));
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  const onRestoreFile = async (file: File) => {
    try {
      const parsed = backupSchema.safeParse(JSON.parse(decodeText(await file.arrayBuffer())));
      if (!parsed.success) {
        toast.error(t('Ce fichier n’est pas une sauvegarde R-Tracker valide. Pour ajouter des candidatures, utilisez la page Importer.'));
        return;
      }
      const ok = await confirm({
        title: t('Restaurer cette sauvegarde ?'),
        description: t('Toutes les données actuelles ({0}) seront remplacées par les {1} de la sauvegarde.', pluralize(apps.length, 'candidature'), pluralize(parsed.data.applications.length, 'candidature')),
        confirmLabel: t('Remplacer mes données'),
        danger: true,
      });
      if (!ok) return;
      restore.mutate(parsed.data, {
        onSuccess: (res) => toast.success(t('Restauration terminée : {0}, {1}', pluralize(res.applications, 'candidature'), pluralize(res.events, 'événement'))),
      });
    } catch {
      toast.error(t('Fichier JSON illisible'));
    }
  };

  return (
    <Card>
      <CardHeader icon={<Database />} title={t('Données')} description={t('Tout reste sur cet ordinateur, dans un seul fichier.')} />
      <CardBody className="space-y-3">
        <div className="flex flex-wrap gap-2">
          <Button onClick={backup}><Download /> {t('Sauvegarde complète (JSON)')}</Button>
          <Button onClick={() => fileInput.current?.click()} disabled={restore.isPending}><RotateCcw /> {t('Restaurer une sauvegarde')}</Button>
          <Button onClick={() => setExportOpen(true)} disabled={apps.length === 0}><FileSpreadsheet /> {t('Exporter les candidatures')}</Button>
        </div>
        <p className="text-xs text-muted">
          {t('La sauvegarde complète inclut l’historique, vos contacts, vos réponses prêtes, vos colonnes, votre profil de recherche et les paramètres.')}
        </p>
        {system && system.dataFile !== ':memory:' && (
          <p className="text-xs text-muted">
            {t('Fichier des données :')} <code className="font-mono text-fg break-all">{system.dataFile}</code>
          </p>
        )}
        <input ref={fileInput} type="file" accept=".json,application/json" className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void onRestoreFile(file);
            e.target.value = '';
          }} />
      </CardBody>
      <ExportDialog open={exportOpen} onOpenChange={setExportOpen} applications={apps} />
    </Card>
  );
}

function ResetForm({ onDone }: { onDone: () => void }) {
  const reset = useResetData();
  const [typed, setTyped] = useState('');
  return (
    <form className="space-y-4" onSubmit={(e) => {
      e.preventDefault();
      reset.mutate(undefined, { onSuccess: () => { toast.success(t('Toutes les données ont été supprimées')); onDone(); } });
    }}>
      <Input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="SUPPRIMER" autoFocus aria-label={t('Confirmation')} />
      <div className="flex justify-end gap-2">
        <Button onClick={onDone}>{t('Annuler')}</Button>
        <Button type="submit" variant="danger" disabled={typed !== 'SUPPRIMER' || reset.isPending}>{t('Supprimer définitivement')}</Button>
      </div>
    </form>
  );
}

function DangerCard() {
  const [open, setOpen] = useState(false);
  return (
    <Card className="ring-rose-500/30">
      <CardHeader icon={<Trash2 />} title={t('Zone de danger')} description={t('Supprime les candidatures de toutes les recherches, leur historique et vos contacts. Vos colonnes, vos recherches, leurs profils et vos réponses prêtes sont conservés.')} />
      <CardBody>
        <Button variant="danger" onClick={() => setOpen(true)}>{t('Tout supprimer')}</Button>
        <Modal open={open} onOpenChange={setOpen} title={t('Supprimer toutes les données ?')}
          description={t('Action irréversible. Tapez SUPPRIMER pour confirmer.')}>
          <ResetForm onDone={() => setOpen(false)} />
        </Modal>
      </CardBody>
    </Card>
  );
}

const SHORTCUTS: [string[], string][] = [
  [[t('Ctrl'), 'K'], t('Rechercher / palette de commandes')],
  [['/'], t('Rechercher')],
  [['N'], t('Nouvelle candidature')],
  [[t('Ctrl'), t('Alt'), 'R'], t('On m’appelle : retrouver une candidature')],
  [[t('Ctrl'), 'S'], t('Enregistrer la fiche ouverte')],
  [[t('Échap')], t('Fermer le panneau')],
  [['←', '↓', '↑', '→'], t('Décider d’une offre (page Offres à trier)')],
  [['1', '…', '5'], t('Noter l’offre affichée (page Offres à trier)')],
  [['Z'], t('Annuler la dernière décision (page Offres à trier)')],
];

function ShortcutsCard() {
  return (
    <Card>
      <CardHeader icon={<Keyboard />} title={t('Raccourcis clavier')} />
      <CardBody>
        <ul className="space-y-2">
          {SHORTCUTS.map(([keys, label]) => (
            <li key={label} className="flex items-center justify-between text-sm">
              <span className="text-fg">{label}</span>
              <span className="flex gap-1">{keys.map((k) => <Kbd key={k}>{k}</Kbd>)}</span>
            </li>
          ))}
        </ul>
        <CallShortcutSwitch />
      </CardBody>
    </Card>
  );
}

const SECTIONS: readonly { id: string; label: string; icon: LucideIcon; render: () => ReactNode }[] = [
  { id: 'suivi', label: t('Suivi et objectifs'), icon: Timer, render: () => <div className="space-y-4"><PreferencesCard /><PauseCard /></div> },
  { id: 'recherches', label: t('Recherches'), icon: FolderOpen, render: () => <SearchesCard /> },
  { id: 'apparence', label: t('Apparence'), icon: Palette, render: () => <AppearanceCard /> },
  { id: 'notifications', label: t('Notifications'), icon: Bell, render: () => <NotificationsCard /> },
  { id: 'extension', label: t('Extension'), icon: Puzzle, render: () => <ExtensionCard /> },
  { id: 'donnees', label: t('Données'), icon: Database, render: () => <DataCard /> },
  { id: 'sauvegardes', label: t('Sauvegardes'), icon: HardDrive, render: () => <AutoBackupCard /> },
  { id: 'raccourcis', label: t('Raccourcis'), icon: Keyboard, render: () => <ShortcutsCard /> },
  { id: 'danger', label: t('Zone de danger'), icon: Trash2, render: () => <div className="space-y-4"><DangerCard /><UninstallCard /></div> },
];

function useActiveSection(): string {
  const { hash } = useLocation();
  const [active, setActive] = useState(SECTIONS[0].id);
  useEffect(() => {
    const id = decodeURIComponent(hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }, [hash]);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id);
      },
      { rootMargin: '0px 0px -70% 0px' },
    );
    for (const { id } of SECTIONS) {
      const element = document.getElementById(id);
      if (element) observer.observe(element);
    }
    return () => observer.disconnect();
  }, []);
  return active;
}

function SectionNav({ active }: { active: string }) {
  return (
    <nav aria-label={t('Sections des paramètres')} className="sticky top-6 hidden space-y-0.5 lg:block">
      {SECTIONS.map(({ id, label, icon: Icon }) => (
        <a
          key={id} href={`#${id}`} aria-current={active === id ? 'true' : undefined}
          className={cn(
            'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors [&_svg]:size-4',
            active === id ? 'bg-accent/10 font-medium text-fg' : 'text-muted hover:bg-subtle hover:text-fg',
            id === 'danger' && 'mt-3',
          )}
        >
          <Icon /> {label}
        </a>
      ))}
    </nav>
  );
}

export function SettingsPage() {
  const active = useActiveSection();
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8">
      <PageHeader title={t('Paramètres')} />
      <div className="grid items-start gap-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <SectionNav active={active} />
        <div className="min-w-0 space-y-4">
          {SECTIONS.map(({ id, render }) => <section key={id} id={id} className="scroll-mt-6">{render()}</section>)}
        </div>
      </div>
    </div>
  );
}
