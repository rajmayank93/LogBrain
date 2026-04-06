import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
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

  // Resources
  server.resource('runtime://incidents/latest', 'Latest runtime incidents', async () => ({
    contents: [{ uri: 'runtime://incidents/latest', text: getLatestIncidentsResource(), mimeType: 'application/json' }],
  }));

  server.resource('runtime://summary', 'Runtime health summary', async () => ({
    contents: [{ uri: 'runtime://summary', text: getSummaryResource(), mimeType: 'application/json' }],
  }));

  // Tools
  server.tool('capture_logs', 'Start capturing logs from a port', { port: z.number().int().min(1).max(65535).describe('Port number to monitor') }, async ({ port }) => {
    const result = await runCaptureLogs(port);
    return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
  });

  server.tool('clear_cache', 'Clear the deduplication cache', {}, async () => {
    const result = runClearCache();
    return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);
  log('MCP server started (stdio transport)');
}
