import type { SearchRun } from '../../shared/assistant';
import { toLocalISODate } from '../../shared/dates';
import { isProfileReady } from '../../shared/profile';
import { buildMcpSearchPrompt, type PromptContext } from '../../shared/prompts';
import { RuleError } from '../errors';
import type { Services } from '../services';
import type { SearchRunner } from './search-runner';

/** Ce que les prompts de recherche savent de l'utilisateur : le même pour l'application et le serveur MCP. */
export function promptContext(services: Services): PromptContext {
  return {
    profile: services.profile.get(),
    applications: services.applications.list(),
    pipeline: services.pipeline.current(),
    today: toLocalISODate(services.now()),
    lang: services.settings.get().language,
  };
}

/** Lance Claude Code sur le profil de la recherche ouverte (depuis l'interface ou le programme). */
export function startProfileSearch(services: Services, runner: SearchRunner): SearchRun {
  const context = promptContext(services);
  if (!isProfileReady(context.profile)) throw new RuleError('Indiquez au moins un métier ou un sujet dans votre profil');
  return runner.start(buildMcpSearchPrompt(context), services.searches.state().active);
}
