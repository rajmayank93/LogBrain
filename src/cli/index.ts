#!/usr/bin/env node
import { Command } from 'commander';
import { startCapture } from '../core/strategy-engine.js';
import { startMcpServer } from '../mcp/server.js';
import { formatIncidents } from '../core/context-builder.js';
import { getLatestIncidents } from '../core/incident-processor.js';
import { log, error } from '../utils/logger.js';

const program = new Command();

program
  .name('logbrain')
  .description('Intelligent runtime debugging context for LLMs')
  .version('0.1.0');

program
  .command('capture')
  .description('Start monitoring a process on the given port')
  .requiredOption('-p, --port <number>', 'Port number to monitor', parseInt)
  .option('-f, --format <format>', 'Output format: text or json', 'text')
  .action(async (opts) => {
    const { port, format } = opts;
    log(`Starting capture on port ${port}...`);

    try {
      const { processInfo, stop } = await startCapture(port, (incident) => {
        if (format === 'json') {
          process.stdout.write(JSON.stringify(incident) + '\n');
        } else {
          const incidents = getLatestIncidents();
          process.stdout.write(formatIncidents(incidents) + '\n');
        }
      });

      log(`Monitoring PID ${processInfo.pid} (${processInfo.type}) on port ${port}`);
      log('Press Ctrl+C to stop');

      process.on('SIGINT', async () => {
        log('Stopping...');
        await stop();
        process.exit(0);
      });
    } catch (err) {
      error(err instanceof Error ? err.message : String(err));
      process.exit(1);
    }
  });

program
  .command('mcp')
  .description('Start the MCP server over stdio (for Claude Desktop)')
  .action(async () => {
    try {
      await startMcpServer();
    } catch (err) {
      error(err instanceof Error ? err.message : String(err));
      process.exit(1);
    }
  });

program.parse();
