import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { getLatestIncidentsResource, getIncidentByIdResource, getSummaryResource } from './resources.js';
import { runCaptureLogs, runClearCache } from './tools.js';
import { log } from '../utils/logger.js';

export async function startMcpServer() {
  const server = new McpServer({
    name: 'logbrain',
    version: '0.1.0',
  });

  // Static resources: registerResource(name, uri, metadata, callback)
  server.registerResource(
    'incidents-latest',
    'runtime://incidents/latest',
    { description: 'Latest runtime incidents (score ≥ 70), up to 20' },
    async () => ({
      contents: [{ uri: 'runtime://incidents/latest', text: getLatestIncidentsResource(), mimeType: 'application/json' }],
    }),
  );

  server.registerResource(
    'runtime-summary',
    'runtime://summary',
    { description: 'Runtime health snapshot: counts, highest score, last activity' },
    async () => ({
      contents: [{ uri: 'runtime://summary', text: getSummaryResource(), mimeType: 'application/json' }],
    }),
  );

  // Dynamic resource: incidents by ID
  server.registerResource(
    'incident-by-id',
    new ResourceTemplate('runtime://incidents/{id}', { list: undefined }),
    { description: 'Full incident detail by ID' },
    async (uri, { id }) => ({
      contents: [{ uri: uri.href, text: getIncidentByIdResource(String(id)), mimeType: 'application/json' }],
    }),
  );

  // Tools
  server.tool(
    'capture_logs',
    'Start capturing logs from a process on a given port',
    { port: z.number().int().min(1).max(65535).describe('Port number to monitor') },
    async ({ port }) => {
      const result = await runCaptureLogs(port);
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  server.tool(
    'clear_cache',
    'Clear the deduplication cache so fresh signals are captured',
    {},
    async () => {
      const result = runClearCache();
      return { content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }] };
    },
  );

  const transport = new StdioServerTransport();
  await server.connect(transport);
  log('MCP server started (stdio transport)');
}
