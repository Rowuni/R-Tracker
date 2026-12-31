import type { ReactNode } from 'react';
import { t } from '@/lib/i18n';
import { BrowserPanel } from '../browser-panel';
import { EmbeddedApp } from '../embedded-app';
import { TownMap } from '../map';
import { CompanyPanel, PostPanel, ReadyPanel } from '../panels';
import { StatsPanel } from '../stats/stats';
import { PANEL_NAMES, TOWN } from '../texts';
import { Training } from '../training';
import { GamePage } from '../window';
import { PATH_TITLES, type Layer } from './layers';
import type { PageProps } from './screens';

interface Page {
  title: string;
  content: ReactNode;
}

/** Titre et contenu d'une page de la pile ; null si ce n'en est pas une. */
function pageOf(layer: Layer, index: number, { city: { save, change, data, layers }, moves, engine }: PageProps): Page | null {
  switch (layer.kind) {
    case 'app': return { title: layer.title, content: <EmbeddedApp path={layer.path} onClose={layers.pop} onNavigate={(path) => layers.patch(index, { title: PATH_TITLES[path] ?? layer.title })} /> };
    case 'browser': return { title: PANEL_NAMES.browser, content: <BrowserPanel url={layer.url} applicationId={layer.applicationId} onClose={layers.pop} /> };
    case 'company': {
      const company = data.companyOf(layer.company);
      return company ? { title: company.name, content: <CompanyPanel company={company} folder={layer.folder ?? 'current'} selected={layer.id} onSelect={(id) => layers.patch(index, { id })} onApply={moves.apply} onSheet={moves.openSheet} /> } : null;
    }
    case 'post': return { title: PANEL_NAMES.post, content: <PostPanel onSheet={moves.openSheet} /> };
    case 'ready': return { title: PANEL_NAMES.ready, content: <ReadyPanel onApply={moves.apply} onSheet={moves.openSheet} /> };
    case 'stats': return { title: PANEL_NAMES.stats, content: <StatsPanel save={save} data={data} /> };
    case 'training': {
      const finish = () => {
        change(({ trained }) => ({ trained: trained + 1 }));
        engine?.audio.play('success');
      };
      return { title: PANEL_NAMES.training, content: <Training onClose={layers.pop} onFinish={finish} /> };
    }
    case 'map': {
      if (!engine) return null;
      const guide: typeof moves.guide = (target) => {
        layers.reset();
        moves.guide(target);
      };
      return { title: t('Plan de {0}', TOWN), content: <TownMap engine={engine} companies={data.companies} lots={data.plan.lots} onTravel={moves.travel} onGuide={guide} /> };
    }
    default: return null;
  }
}

/** Page affichée dans le décor, sous le canevas. */
export function CityPage({ layer, index, ...props }: PageProps & { layer: Layer; index: number }) {
  const page = pageOf(layer, index, props);
  return page && <GamePage title={page.title} rect={props.stage} hidden={index < props.city.layers.list.length - 1}>{page.content}</GamePage>;
}
