// Remplace Claude Code dans les tests : mêmes arguments, même flux JSON, et de vrais appels au serveur MCP.
import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const scenario = process.env.FAKE_CLAUDE ?? 'ok';
const emit = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);
const prompt = readFileSync(0, 'utf8');

if (scenario === 'crash') {
  process.stderr.write('error: unknown option');
  process.exit(1);
}
if (scenario === 'login') {
  emit({ type: 'result', subtype: 'success', is_error: true, result: 'Not logged in' });
  process.exit(1);
}
if (!prompt.includes('add_offers')) throw new Error('prompt inattendu');

const config = JSON.parse(readFileSync(process.argv[process.argv.indexOf('--mcp-config') + 1], 'utf8'));
const client = new Client({ name: 'fake-claude', version: '1.0.0' });
await client.connect(new StdioClientTransport({ ...config.mcpServers['r-tracker'], stderr: 'ignore' }));

const tool = (name, input) => emit({ type: 'assistant', message: { content: [{ type: 'tool_use', name, input }] } });
tool('WebSearch', { query: 'stage data engineer lyon' });
tool('WebFetch', { url: 'https://www.acme.example/jobs/42' });
if (scenario === 'slow') await new Promise((resolve) => setTimeout(resolve, 60_000));

const offers = [
  { company: 'Acme', position: 'Stage Data Engineer', url: 'https://acme.example/jobs/42', location: 'Lyon', interest: 4.5 },
  { company: 'Globex', position: 'Stage MLOps', url: 'https://globex.example/jobs/7', location: 'Paris', interest: 3.5 },
];
tool('mcp__r-tracker__add_offers', { offers });
const result = await client.callTool({ name: 'add_offers', arguments: { offers } });
emit({ type: 'user', message: { content: [{ type: 'tool_result', content: result.content }] } });
emit({ type: 'result', subtype: 'success', is_error: false, result: 'Deux offres ajoutées.' });
await client.close();
