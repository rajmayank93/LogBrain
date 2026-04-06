import { createHash } from 'crypto';
import type { Signal, Incident, RuntimeSummary, SignalType } from '../types/index.js';

const SCORE_MAP: Record<SignalType, number> = {
  UNCAUGHT_EXCEPTION: 100,
  FATAL_LOG: 90,
  UNHANDLED_REJECTION: 85,
  ERROR_LOG: 70,
  HTTP_5XX: 60,
  STACK_TRACE: 50,
  WARN_REPEATED: 30,
};

const THRESHOLD = 70;
const DEDUP_WINDOW_MS = 60_000;

let incidents: Incident[] = [];
const recentHashes = new Map<string, number>();
let capturedSince = new Date().toISOString();
let incidentCounter = 0;

function scoreSignal(type: SignalType): number {
  return SCORE_MAP[type] ?? 0;
}

function generateId(): string {
  return `inc_${Date.now()}_${++incidentCounter}`;
}

function dedupHash(signal: Signal): string {
  const stackFrames = signal.stack?.split('\n').slice(0, 3).join('') ?? '';
  return createHash('md5').update(signal.message + stackFrames).digest('hex');
}

export function processSignal(signal: Signal): Incident | null {
  const score = scoreSignal(signal.type);
  if (score < THRESHOLD) return null;

  const hash = dedupHash(signal);
  const now = Date.now();
  const lastSeen = recentHashes.get(hash);

  if (lastSeen && now - lastSeen < DEDUP_WINDOW_MS) {
    return null; // Suppress duplicate
  }

  recentHashes.set(hash, now);

  const incident: Incident = {
    id: generateId(),
    timestamp: signal.timestamp,
    score,
    signals: [signal],
    dedupHash: hash,
    resolved: false,
  };

  incidents.push(incident);
  return incident;
}

export function getLatestIncidents(limit = 20): Incident[] {
  return incidents
    .filter((i) => !i.resolved)
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, limit);
}

export function getIncidentById(id: string): Incident | undefined {
  return incidents.find((i) => i.id === id);
}

export function clearCache(): number {
  const count = recentHashes.size;
  recentHashes.clear();
  return count;
}

export function resetAll(): void {
  incidents = [];
  recentHashes.clear();
  capturedSince = new Date().toISOString();
  incidentCounter = 0;
}

export function getSummary(): RuntimeSummary {
  const active = incidents.filter((i) => !i.resolved);
  const highestScore = incidents.reduce((max, i) => Math.max(max, i.score), 0);
  const lastActivity = incidents.length > 0
    ? incidents[incidents.length - 1].timestamp
    : null;

  return {
    capturedSince,
    totalIncidents: incidents.length,
    activeIncidents: active.length,
    highestScore,
    lastActivity,
  };
}
