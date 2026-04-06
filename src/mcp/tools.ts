import { startCapture } from '../core/strategy-engine.js';
import { clearCache } from '../core/incident-processor.js';
import type { Incident } from '../types/index.js';
import { log } from '../utils/logger.js';

let stopCapture: (() => Promise<void>) | null = null;

export async function runCaptureLogs(port: number): Promise<object> {
  if (stopCapture) {
    await stopCapture();
    stopCapture = null;
  }

  const result = await startCapture(port, (incident: Incident) => {
    log(`New incident: ${incident.id} (score=${incident.score})`);
  });

  stopCapture = result.stop;

  return {
    success: true,
    pid: result.processInfo.pid,
    processType: result.processInfo.type,
    message: `Capturing logs from PID ${result.processInfo.pid} on port ${port}`,
  };
}

export function runClearCache(): object {
  const cleared = clearCache();
  return { cleared };
}
