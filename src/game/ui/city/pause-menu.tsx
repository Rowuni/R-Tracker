import { Box, Bug, Eye, House, LogOut, Play } from 'lucide-react';
import { Switch } from '@/components/ui/misc';
import { t } from '@/lib/i18n';
import { QUALITIES, type Quality } from '../../core/pace';
import { SCENTS, TIME_MODES, type Save, type Scent, type TimeMode } from '../../save';
import { SEASON_MODES, type SeasonMode } from '../../season';
import { Controls } from '../controls';
import { QUALITY_LABELS, SCENTS as SCENT_LABELS, SEASON_LABELS, TIME_LABELS } from '../texts';

interface PauseMenuProps {
  save: Save;
  onChange: (patch: Partial<Save>) => void;
  onView: () => void;
  onResume: () => void;
  onHome: () => void;
  onQuit: () => void;
  onReport: () => void;
}

export function PauseMenu({ save, onChange, onView, onResume, onHome, onQuit, onReport }: PauseMenuProps) {
  return (
    <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" className="g-btn g-btn-main" onClick={onResume} autoFocus><Play /> {t('Reprendre')}</button>
        <button type="button" className="g-btn" onClick={onView}>{save.view === 'iso' ? <><Eye /> {t('Vue de dos')}</> : <><Box /> {t('Vue isométrique')}</>}</button>
        <button type="button" className="g-btn" onClick={onHome}><House /> {t('Rentrer chez moi')}</button>
        <button type="button" className="g-btn" onClick={onQuit}><LogOut /> {t('Quitter le jeu')}</button>
        <button type="button" className="g-btn sm:col-span-2" onClick={onReport}><Bug /> {t('Signaler un bug')}</button>
      </div>
      <div className="game-page space-y-3 border-3 border-line bg-surface p-4 text-fg">
        <label className="block text-sm font-medium">
          {t('Heure de la ville')}
          <select className="g-input mt-1" value={save.time} onChange={(e) => onChange({ time: e.target.value as TimeMode })}>
            {TIME_MODES.map((mode) => <option key={mode} value={mode}>{TIME_LABELS[mode]}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium">
          {t('Saison de la ville')}
          <select className="g-input mt-1" value={save.season} onChange={(e) => onChange({ season: e.target.value as SeasonMode })}>
            {SEASON_MODES.map((mode) => <option key={mode} value={mode}>{SEASON_LABELS[mode]}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium">
          {t('Ce que cherche le flair')}
          <select className="g-input mt-1" value={save.scent} onChange={(e) => onChange({ scent: e.target.value as Scent })}>
            {SCENTS.map((scent) => <option key={scent} value={scent}>{SCENT_LABELS[scent].name}</option>)}
          </select>
        </label>
        <Switch checked={save.falling} onChange={(falling) => onChange({ falling })} label={t('Neige, pétales et feuilles qui tombent')} />
        <Switch checked={save.sound} onChange={(sound) => onChange({ sound })} label={t('Bruitages')} />
        <Switch checked={save.music} onChange={(music) => onChange({ music })} label={t('Musique')} />
        <Switch checked={save.shadows} onChange={(shadows) => onChange({ shadows })} label={t('Ombres')} />
        <label className="block text-sm font-medium">
          {t('Qualité de l’image')}
          <select className="g-input mt-1" value={save.quality} onChange={(e) => onChange({ quality: e.target.value as Quality })}>
            {QUALITIES.map((quality) => <option key={quality} value={quality}>{QUALITY_LABELS[quality]}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium">
          <span className="flex justify-between">{t('Vitesse de la caméra')} <span className="text-muted">{t('{0} %', Math.round(save.turning * 100))}</span></span>
          <input type="range" className="mt-1 w-full accent-(--g-orange)" min={40} max={160} step={10} value={Math.round(save.turning * 100)} onChange={(e) => onChange({ turning: Number(e.target.value) / 100 })} />
        </label>
      </div>
      <div>
        <h3 className="mb-2 font-display font-bold">{t('Commandes')}</h3>
        <Controls keys={save.keys} onKeys={(keys) => onChange({ keys })} />
      </div>
    </div>
  );
}
