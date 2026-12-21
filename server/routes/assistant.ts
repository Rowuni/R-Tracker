import { Router } from 'express';
import { z } from 'zod';
import type { AssistantState, McpLaunch } from '../../shared/assistant';
import { scheduleConfigSchema } from '../../shared/schedule';
import type { SearchRunner } from '../agent/search-runner';
import { startProfileSearch } from '../agent/start-search';
import type { Desktop } from '../desktop';
import { respond } from '../http';
import { mcpWriteAllowed, setMcpWrite } from '../mcp/access';
import type { Services } from '../services';

interface AssistantDeps {
  services: Services;
  runner: SearchRunner;
  mcp: McpLaunch;
  desktop: Desktop;
}

export function assistantRouter({ services, runner, mcp, desktop }: AssistantDeps): Router {
  const router = Router();
  const state = (): AssistantState => ({ cliAvailable: runner.isAvailable(), cliPath: runner.executable(), mcp, mcpWrite: mcpWriteAllowed(services.settings), run: runner.current() });
  router.get('/', respond(state));
  router.put('/mcp-access', respond((req) => {
    setMcpWrite(services.settings, z.object({ write: z.boolean() }).parse(req.body).write);
    return state();
  }));
  router.post('/search', respond(() => {
    startProfileSearch(services, runner);
    return state();
  }, 202));
  router.post('/search/cancel', respond(() => {
    runner.cancel();
    return state();
  }));
  router.get('/schedule', respond(() => desktop.schedule.status()));
  router.put('/schedule', respond((req) => desktop.schedule.configure(scheduleConfigSchema.partial().parse(req.body))));
  return router;
}
