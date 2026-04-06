export type SignalType =
  | 'UNCAUGHT_EXCEPTION'
  | 'FATAL_LOG'
  | 'UNHANDLED_REJECTION'
  | 'ERROR_LOG'
  | 'HTTP_5XX'
  | 'STACK_TRACE'
  | 'WARN_REPEATED';

export interface Signal {
  type: SignalType;
  source: 'process-hook' | 'proxy' | 'http-endpoint' | 'browser' | 'log-tail';
  timestamp: string; // ISO 8601
  message: string;
  stack?: string;
  raw?: unknown;
}

export interface Incident {
  id: string;           // inc_<nanoid>
  timestamp: string;
  score: number;
  signals: Signal[];
  dedupHash: string;
  resolved: boolean;
}

export interface ProcessInfo {
  pid: number;
  port: number;
  type: 'node' | 'python' | 'java' | 'unknown';
  command: string;
}

export interface RuntimeSummary {
  capturedSince: string;
  totalIncidents: number;
  activeIncidents: number;
  highestScore: number;
  lastActivity: string | null;
}
