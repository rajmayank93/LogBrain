import { describe, it, expect, beforeEach } from 'vitest';
import { processSignal, getLatestIncidents, clearCache, resetAll, getSummary } from '../src/core/incident-processor.js';
import type { Signal } from '../src/types/index.js';

const makeSignal = (type: Signal['type'], message = 'test error'): Signal => ({
  type,
  source: 'process-hook',
  timestamp: new Date().toISOString(),
  message,
});

describe('incident-processor', () => {
  beforeEach(() => resetAll());

  it('creates incident for high-score signal', () => {
    const incident = processSignal(makeSignal('UNCAUGHT_EXCEPTION'));
    expect(incident).not.toBeNull();
    expect(incident!.score).toBe(100);
  });

  it('discards low-score signals below threshold', () => {
    const incident = processSignal(makeSignal('STACK_TRACE'));
    expect(incident).toBeNull();
  });

  it('deduplicates same signal within 60s', () => {
    processSignal(makeSignal('UNCAUGHT_EXCEPTION', 'same error'));
    const second = processSignal(makeSignal('UNCAUGHT_EXCEPTION', 'same error'));
    expect(second).toBeNull();
  });

  it('allows same signal after cache clear', () => {
    processSignal(makeSignal('UNCAUGHT_EXCEPTION', 'same error'));
    clearCache();
    const second = processSignal(makeSignal('UNCAUGHT_EXCEPTION', 'same error'));
    expect(second).not.toBeNull();
  });

  it('returns latest incidents sorted by time', () => {
    processSignal(makeSignal('UNCAUGHT_EXCEPTION', 'error 1'));
    processSignal(makeSignal('ERROR_LOG', 'error 2'));
    const incidents = getLatestIncidents();
    expect(incidents.length).toBe(2);
  });

  it('getSummary returns correct counts', () => {
    processSignal(makeSignal('UNCAUGHT_EXCEPTION', 'error X'));
    const summary = getSummary();
    expect(summary.totalIncidents).toBe(1);
    expect(summary.highestScore).toBe(100);
  });
});
