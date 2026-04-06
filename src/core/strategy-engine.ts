import { getProcessInfo } from './port-resolver.js';
import { injectHook } from '../strategies/process-hook/index.js';
import type { Incident, ProcessInfo } from '../types/index.js';
import { log, error } from '../utils/logger.js';

export interface CaptureResult {
  processInfo: ProcessInfo;
  stop: () => Promise<void>;
}

export async function startCapture(
  port: number,
  onIncident: (incident: Incident) => void,
): Promise<CaptureResult> {
  const processInfo = await getProcessInfo(port);
  if (!processInfo) {
    throw new Error(`No process found listening on port ${port}`);
  }

  log(`Detected process: PID=${processInfo.pid}, type=${processInfo.type}, command=${processInfo.command}`);

  if (processInfo.type !== 'node') {
    throw new Error(
      `Process on port ${port} is type '${processInfo.type}'. Only Node.js is supported in MVP.`
    );
  }

  const cleanup = await injectHook(processInfo, onIncident);

  return {
    processInfo,
    stop: async () => {
      await cleanup();
    },
  };
}
