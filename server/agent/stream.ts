import { hostname } from '../../shared/text';
import { z } from 'zod';
import type { StepKind } from '../../shared/assistant';

/** Ce que l'application retient du flux « stream-json » de Claude Code. */
export type StreamEvent =
  | { type: 'step'; kind: StepKind; text: string }
  | { type: 'added'; count: number }
  | { type: 'result'; ok: boolean; text: string };

const contentSchema = z.object({
  message: z.object({
    content: z.array(z.looseObject({ type: z.string() })),
  }),
});
const toolUseSchema = z.object({ name: z.string(), input: z.record(z.string(), z.unknown()).catch({}) });
const toolResultSchema = z.object({ content: z.array(z.object({ text: z.string() })).min(1) });
const addedSchema = z.object({ created: z.number().int().min(0) });
const resultSchema = z.object({ is_error: z.boolean().optional(), subtype: z.string().optional(), result: z.string().catch('') });

const MAX_TEXT = 160;

function hostOf(value: unknown): string {
  const url = String(value ?? '');
  return URL.canParse(url) ? hostname(url) : 'une page';
}

function describeTool(name: string, input: Record<string, unknown>): StreamEvent[] {
  if (name === 'WebSearch') return [{ type: 'step', kind: 'search', text: String(input.query ?? '').slice(0, MAX_TEXT) }];
  if (name === 'WebFetch') return [{ type: 'step', kind: 'read', text: hostOf(input.url) }];
  if (name.endsWith('__get_search_brief')) return [{ type: 'step', kind: 'brief', text: 'Lecture de votre profil' }];
  if (name.endsWith('__add_offers') && Array.isArray(input.offers)) {
    const companies = input.offers.map((o: { company?: unknown }) => String(o?.company ?? '?')).join(', ');
    return [{ type: 'step', kind: 'add', text: companies.slice(0, MAX_TEXT) }];
  }
  return [];
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null; // ligne de journal ou résultat non JSON : sans intérêt pour le suivi
  }
}

/** Interprète une ligne du flux ; une ligne inconnue ne produit rien (le format évolue avec les versions). */
export function parseStreamLine(line: string): StreamEvent[] {
  const message = parseJson(line);
  if (typeof message !== 'object' || message === null) return [];
  const { type } = message as { type?: unknown };

  if (type === 'result') {
    const parsed = resultSchema.safeParse(message);
    if (!parsed.success) return [];
    const { is_error: isError, subtype, result } = parsed.data;
    return [{ type: 'result', ok: !isError && (subtype === undefined || subtype === 'success'), text: result }];
  }

  const parsed = contentSchema.safeParse(message);
  if (!parsed.success) return [];
  return parsed.data.message.content.flatMap((block): StreamEvent[] => {
    if (type === 'assistant' && block.type === 'tool_use') {
      const tool = toolUseSchema.safeParse(block);
      return tool.success ? describeTool(tool.data.name, tool.data.input) : [];
    }
    if (type === 'user' && block.type === 'tool_result') {
      const result = toolResultSchema.safeParse(block);
      const added = result.success ? addedSchema.safeParse(parseJson(result.data.content[0].text)) : null;
      return added?.success ? [{ type: 'added', count: added.data.created }] : [];
    }
    return [];
  });
}
