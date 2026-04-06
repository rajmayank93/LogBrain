import { exec as execCb } from 'child_process';
import { promisify } from 'util';
import type { ProcessInfo } from '../types/index.js';

const exec = promisify(execCb);

export async function portToPid(port: number): Promise<number | null> {
  try {
    const { stdout } = await exec(`lsof -i :${port} -t -sTCP:LISTEN`);
    const pid = parseInt(stdout.trim().split('\n')[0], 10);
    return isNaN(pid) ? null : pid;
  } catch {
    try {
      // Fallback: ss
      const { stdout } = await exec(`ss -tlnp | grep :${port}`);
      const match = stdout.match(/pid=(\d+)/);
      return match ? parseInt(match[1], 10) : null;
    } catch {
      return null;
    }
  }
}

export async function getProcessInfo(port: number): Promise<ProcessInfo | null> {
  const pid = await portToPid(port);
  if (!pid) return null;

  try {
    // -o command= gives the full argv[0] + args, not the truncated comm name
    const { stdout } = await exec(`ps -p ${pid} -o command=`);
    const command = stdout.trim();
    const lower = command.toLowerCase();
    const type = lower.includes('node') ? 'node'
      : lower.includes('python') ? 'python'
      : lower.includes('java') ? 'java'
      : 'unknown';

    return { pid, port, type, command };
  } catch {
    return { pid, port, type: 'unknown', command: '' };
  }
}
