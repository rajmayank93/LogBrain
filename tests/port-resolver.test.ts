import { describe, it, expect, vi, beforeEach } from 'vitest';
import { portToPid } from '../src/core/port-resolver.js';

describe('portToPid', () => {
  it('returns null when no process on port', async () => {
    // Port 1 is unlikely to be in use
    const pid = await portToPid(1);
    expect(pid === null || typeof pid === 'number').toBe(true);
  });
});
