import { Check, Languages } from 'lucide-react';
import { DATE_FORMATS, type DateFormat } from '@shared/dates';
import { useConfirm } from '@/components/ui/confirm';
import { Segmented } from '@/components/ui/misc';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { DATE_FORMAT_PATTERNS, useDateFormat } from '@/lib/date-format';
import { usePlaying } from '@/lib/game-mode';
import { LANG, LANGUAGES, LANGUAGE_META, setLanguage, t, type Language } from '@/lib/i18n';
import { PALETTES, PALETTE_META, useTheme, type ThemePreference } from '@/lib/theme';
import { Panel } from './panel';

const PREVIEW = {
  light: { canvas: '#f3f4f6', surface: '#ffffff', line: '#d8dce3' },
  dark: { canvas: '#0f1114', surface: '#1f2329', line: '#3a404a' },
} as const;

/** R-Tracker en miniature, dans un thème donné. */
function MiniApp({ mode, accent }: { mode: 'light' | 'dark'; accent: string }) {
  const c = PREVIEW[mode];
  return (
    <span className="absolute inset-0 flex gap-2 p-2.5" style={{ background: c.canvas }} aria-hidden>
      <span className="flex w-1/5 flex-col gap-1.5">
        <span className="h-2.5 rounded" style={{ background: accent }} />
        {[1, 2, 3].map((i) => <span key={i} className="h-1.5 rounded" style={{ background: c.line }} />)}
      </span>
      {[3, 2, 1].map((cards) => (
        <span key={cards} className="flex flex-1 flex-col gap-1.5">
          <span className="h-1.5 w-2/3 rounded" style={{ background: c.line }} />
          {Array.from({ length: cards }, (_, i) => (
            <span key={i} className="space-y-1 rounded p-1.5" style={{ background: c.surface }}>
              <span className="block h-1 w-4/5 rounded" style={{ background: c.line }} />
              <span className="block h-1 w-1/2 rounded" style={{ background: accent }} />
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}

function ThemePicker() {
  const { preference, setPreference, palette } = useTheme();
  const { swatch } = PALETTE_META[palette];
  const themes: [ThemePreference, string][] = [['light', t('Clair')], ['dark', t('Sombre')], ['system', t('Système')]];
  return (
    <div role="radiogroup" aria-label={t('Thème')} className="grid grid-cols-3 gap-3">
      {themes.map(([theme, label]) => (
        <button key={theme} type="button" role="radio" aria-checked={preference === theme} onClick={() => setPreference(theme)} className="group flex flex-col gap-2 text-sm font-medium text-fg">
          <span className={cn('relative block h-28 w-full overflow-hidden rounded-xl ring-1 ring-line transition', preference === theme ? 'ring-3 ring-accent' : 'group-hover:ring-muted')}>
            <MiniApp mode={theme === 'dark' ? 'dark' : 'light'} accent={theme === 'dark' ? swatch.dark : swatch.light} />
            {theme === 'system' && <span className="absolute inset-0 [clip-path:polygon(60%_0,100%_0,100%_100%,40%_100%)]"><MiniApp mode="dark" accent={swatch.dark} /></span>}
          </span>
          {label}
        </button>
      ))}
    </div>
  );
}

function PalettePicker() {
  const { palette, setPalette, resolved } = useTheme();
  return (
    <div role="radiogroup" aria-label={t('Couleur de l’application')} className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-10">
      {PALETTES.map((p) => {
        const { label, swatch } = PALETTE_META[p];
        return (
          <button
            key={p} type="button" role="radio" aria-checked={palette === p} aria-label={label} title={label} onClick={() => setPalette(p)}
            className={cn('flex h-9 items-center justify-center rounded-xl transition hover:scale-105', palette === p && 'ring-2 ring-accent ring-offset-2 ring-offset-surface')}
            style={{ background: swatch[resolved] }}
          >
            {palette === p && <Check className="size-4" strokeWidth={3} style={{ color: resolved === 'dark' ? '#0b0b0b' : '#fff' }} />}
          </button>
        );
      })}
    </div>
  );
}

async function changeLanguage(lang: Language): Promise<void> {
  await api.updateSettings({ language: lang }).catch(() => undefined);
  setLanguage(lang);
}

export function AppearanceCard() {
  const [dateFormat, setDateFormat] = useDateFormat();
  const playing = usePlaying();
  const confirm = useConfirm();
  const pickLanguage = async (lang: Language) => {
    if (lang === LANG) return;
    const agreed = !playing || (await confirm({ title: t('Redémarrer le jeu ?'), description: t('Changer de langue relance le jeu. Votre partie et votre suivi sont gardés.'), confirmLabel: t('Redémarrer') }));
    if (agreed) await changeLanguage(lang);
  };
  return (
    <Panel id="apparence" title={t('Apparence')}>
      <ThemePicker />
      <PalettePicker />
      <div className="mt-4 flex flex-wrap gap-x-6 gap-y-3">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-muted">{t('Langue')}</p>
          <Segmented<Language>
            label={t('Langue')}
            value={LANG}
            onChange={(lang) => void pickLanguage(lang)}
            options={LANGUAGES.map((lang) => ({ value: lang, label: LANGUAGE_META[lang].label, icon: <Languages /> }))}
          />
        </div>
        <div className="space-y-1.5" data-tour="date-format">
          <p className="text-xs font-medium text-muted">{t('Format des dates')}</p>
          <Segmented<DateFormat>
            label={t('Format des dates')}
            value={dateFormat}
            onChange={setDateFormat}
            options={DATE_FORMATS.map((format) => ({ value: format, label: DATE_FORMAT_PATTERNS[format] }))}
          />
        </div>
      </div>
    </Panel>
  );
}
