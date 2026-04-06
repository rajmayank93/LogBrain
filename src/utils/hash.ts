import { createHash } from 'crypto';

export function hashSignal(message: string, stack?: string): string {
  const stackFrames = stack?.split('\n').slice(0, 3).join('') ?? '';
  return createHash('md5').update(message + stackFrames).digest('hex');
}
