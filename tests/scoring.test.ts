import { describe, it, expect, beforeEach } from 'vitest';
import { processSignal, resetAll } from '../src/core/incident-processor.js';
import type { Signal } from '../src/types/index.js';

const sig = (type: Signal['type']): Signal => ({
  type,
  source: 'process-hook',
  timestamp: new Date().toISOString(),
  message: `test ${type}`,
});

describe('scoring', () => {
  beforeEach(() => resetAll());

  it.each([
    ['UNCAUGHT_EXCEPTION', 100, true],
    ['FATAL_LOG', 90, true],
    ['UNHANDLED_REJECTION', 85, true],
    ['ERROR_LOG', 70, true],
    ['HTTP_5XX', 60, false],
    ['STACK_TRACE', 50, false],
    ['WARN_REPEATED', 30, false],
  ] as const)('%s scores %d and creates incident=%s', (type, score, creates) => {
    const incident = processSignal(sig(type as Signal['type']));
    if (creates) {
      expect(incident).not.toBeNull();
      expect(incident!.score).toBe(score);
    } else {
      expect(incident).toBeNull();
    }
  });
});
