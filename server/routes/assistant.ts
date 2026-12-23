import { Router } from 'express';
import { z } from 'zod';
import type { AssistantState, McpLaunch } from '../../shared/assistant';
import { respond } from '../http';
import { mcpWriteAllowed, setMcpWrite } from '../mcp/access';
import type { Services } from '../services';

export function assistantRouter(services: Services, mcp: McpLaunch): Router {
  const router = Router();
  const state = (): AssistantState => ({ mcp, mcpWrite: mcpWriteAllowed(services.settings) });
  router.get('/', respond(state));
  router.put('/mcp-access', respond((req) => {
    setMcpWrite(services.settings, z.object({ write: z.boolean() }).parse(req.body).write);
    return state();
  }));
  return router;
}
