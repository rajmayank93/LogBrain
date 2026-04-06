import { writeFile, unlink } from 'fs/promises';
import { tmpdir } from 'os';
import { join } from 'path';
import { createServer } from 'http';
import type { IncomingMessage, ServerResponse } from 'http';
import { getHookScript } from './hook-script.js';
import { processSignal } from '../../core/incident-processor.js';
import type { Signal, Incident, ProcessInfo } from '../../types/index.js';
import { log, error } from '../../utils/logger.js';

const CALLBACK_PORT = 19237; // Fixed internal port for signal relay

export async function injectHook(
  processInfo: ProcessInfo,
  onIncident: (incident: Incident) => void,
): Promise<() => void> {
  if (processInfo.type !== 'node') {
    throw new Error(`Process hook injection only supports Node.js; got: ${processInfo.type}`);
  }

  // Start the signal receiver HTTP server
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    if (req.method === 'POST' && req.url === '/signal') {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        try {
          const signal = JSON.parse(body) as Signal;
          const incident = processSignal(signal);
          if (incident) onIncident(incident);
        } catch {
          // Ignore malformed signals
        }
        res.writeHead(204);
        res.end();
      });
    } else {
      res.writeHead(404);
      res.end();
    }
  });

  await new Promise<void>((resolve) => server.listen(CALLBACK_PORT, '127.0.0.1', resolve));
  log(`Signal receiver listening on 127.0.0.1:${CALLBACK_PORT}`);

  // Write hook script to temp file
  const hookPath = join(tmpdir(), `logbrain-hook-${processInfo.pid}.cjs`);
  await writeFile(hookPath, getHookScript(CALLBACK_PORT), 'utf8');
  log(`Hook script written to ${hookPath}`);
  log(`To hook your process, restart it with: node --require ${hookPath} <your-script>`);
  log(`(LogBrain cannot inject into an already-running process without restart)`);

  return async () => {
    server.close();
    try { await unlink(hookPath); } catch { /* ignore */ }
  };
}
