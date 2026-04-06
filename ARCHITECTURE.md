# LogBrain — Complete Project Guide

> A Node.js/TypeScript MCP server + CLI tool that provides intelligent runtime debugging context to LLMs by capturing and analyzing logs from running applications.

---

## Table of Contents

1. [Project Overview](#1-project-overview)
2. [Architecture](#2-architecture)
3. [Finalized Decisions](#3-finalized-decisions)
4. [MVP Scope](#4-mvp-scope)
5. [Build Order & Timeline](#5-build-order--timeline)
6. [Project Structure](#6-project-structure)
7. [Tooling & Configuration](#7-tooling--configuration)
8. [Core Components — Spec](#8-core-components--spec)
9. [MCP Interface Spec](#9-mcp-interface-spec)
10. [CLI Commands Spec](#10-cli-commands-spec)
11. [Post-MVP Roadmap](#11-post-mvp-roadmap)
12. [Open Questions — Resolved](#12-open-questions--resolved)

---

## 1. Project Overview

### What it does

LogBrain monitors a running application (identified by port number), captures runtime signals (errors, exceptions, warnings), scores and deduplicates them, and exposes the results as an MCP server so LLMs like Claude can query live debugging context.

### Why it matters

LLMs debugging code today rely on static analysis — they read your code but can't see what's happening at runtime. LogBrain bridges that gap by giving the LLM a live feed of what's actually failing.

### One-line pitch

```
logbrain capture --port 5173
```

Run that, point Claude Desktop at it, and Claude can now ask "what errors are happening right now?" and get real answers.

---

## 2. Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        LogBrain CLI                              │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐  │
│  │   Command    │  │   Config     │  │   Output Formatter   │  │
│  │   Handler    │  │   Manager    │  │   (LLM-optimized)    │  │
│  └──────┬───────┘  └──────────────┘  └──────────────────────┘  │
└─────────┼──────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────────────┐
│                    Strategy Engine                               │
│  ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌───────────┐ │
│  │Process Hook │ │  Proxy Layer│ │HTTP Endpoint│ │Log Tailing│ │
│  │  (Node)     │ │  (v0.3)     │ │  (v0.3)     │ │  (v0.4)   │ │
│  └─────────────┘ └─────────────┘ └─────────────┘ └───────────┘ │
└─────────────────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────────────┐
│                   Incident Processor                             │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────────┐  │
│  │   Scoring    │  │Deduplication │  │   Correlation        │  │
│  │   Engine     │  │   (Hash+Time)│  │   (v0.4)             │  │
│  └──────────────┘  └──────────────┘  └──────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
          │
          ▼
┌─────────────────────────────────────────────────────────────────┐
│                    MCP Server                                    │
│              (stdio transport)                                   │
│  ┌──────────────────────────────────────────────────────────┐   │
│  │  Resources: /incidents/latest, /incidents/{id}           │   │
│  │  Tools: capture-logs, analyze-runtime, clear-cache       │   │
│  └──────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

### Data Flow (MVP)

```
Port number
    → lsof/netstat → PID
    → process type detection (Node.js?)
    → process hook injection
    → console.* / uncaughtException / unhandledRejection captured
    → scored (threshold: 70+)
    → deduplicated (MD5 hash + 60s window)
    → stored in-memory as Incident objects
    → exposed via MCP resources + tools
```

---

## 3. Finalized Decisions

| Question | Decision | Rationale |
|---|---|---|
| **Package name** | `logbrain` | Simple, memorable, no org scope needed for a public CLI tool |
| **Node version** | `>=18.0.0` | Native fetch, stable ESM, wide adoption |
| **Proxy default port** | `target + 1` (e.g. 5173 → 5174), `--proxy-port` to override | Good UX default, escape hatch for locked environments |
| **Browser hook injection** | Auto via proxy; manual `<script>` tag as documented fallback | Best DX; HTTPS limitation documented clearly |
| **Persistence** | In-memory for MVP; `--persist` SQLite flag in v0.3 | Design incident schema now, add persistence without refactoring |
| **MCP transport** | stdio only | Simplest, most secure; no HTTP exposure needed for v1 |
| **Module format** | ESM (`"type": "module"`) | Future-proof; Node 18+ handles it well |
| **Build tool** | `tsup` | Zero-config, handles ESM output, fast |
| **Test framework** | `vitest` | ESM-native, fast, great DX for solo dev |

---

## 4. MVP Scope

The MVP goal: **`logbrain capture --port 5173` detects a Node.js process, hooks into it, captures errors, scores them, and exposes them via MCP — end to end.**

### In scope for MVP

- Port → PID resolution (`lsof` / `netstat`)
- Node.js process hook (console.*, uncaughtException, unhandledRejection)
- Incident scoring engine
- Deduplication (MD5 hash + 60s window)
- MCP server via stdio with:
  - `capture_logs` tool
  - `runtime://incidents/latest` resource
  - `runtime://summary` resource
- CLI commands: `logbrain capture --port <n>` and `logbrain mcp`
- In-memory incident storage

### Explicitly out of scope for MVP

- Proxy layer (v0.3)
- Browser hook (v0.4)
- Log file tailing (v0.4)
- HTTP endpoint strategy (v0.3)
- Correlation engine (v0.4)
- SQLite persistence (v0.3)
- `analyze_runtime` and `inject_hook` MCP tools (v0.3)
- Rate limiting on LLM analysis calls (v0.3)

---

## 5. Build Order & Timeline

Always have something runnable. Each day ends with a working (even if limited) state.

### Week 1 — Foundation

| Day | Task | Done When |
|-----|------|-----------|
| 1–2 | Repo scaffold: package.json, tsconfig, tsup, eslint, vitest, folder structure | `npm run dev` works without errors |
| 3–4 | Port → PID resolution (`lsof` / `netstat`), process type detection | `portToPid(5173)` returns correct PID in tests |
| 5–6 | Node.js process hook — inject into target, capture console.* + exceptions | Running `logbrain capture --port 5173` prints raw captured logs to stdout |
| 7 | Incident object shape, in-memory store | Captured logs stored as typed `Incident` objects |

### Week 2 — Intelligence + MCP

| Day | Task | Done When |
|-----|------|-----------|
| 8–9 | Scoring engine + deduplication | Only scored incidents (70+) stored; duplicates suppressed for 60s |
| 10–11 | MCP server: stdio transport, `capture_logs` tool, `runtime://incidents/latest` resource | Claude Desktop can connect and call `capture_logs` |
| 12–13 | `runtime://summary` resource, `clear_cache` tool, `logbrain mcp` command | Full MVP testable end-to-end with Claude Desktop |
| 14 | Error handling, edge cases, README | Can hand to someone else to try without guidance |

---

## 6. Project Structure

```
logbrain/
├── src/
│   ├── cli/
│   │   └── index.ts              # Commander.js entry point
│   ├── core/
│   │   ├── port-resolver.ts      # Port → PID via lsof/netstat
│   │   ├── strategy-engine.ts    # Picks and runs capture strategy
│   │   ├── incident-processor.ts # Scoring, dedup, in-memory store
│   │   └── context-builder.ts    # Formats incidents for LLM output
│   ├── strategies/
│   │   ├── process-hook/
│   │   │   ├── index.ts          # Hook injection orchestrator
│   │   │   └── hook-script.ts    # Script injected into target process
│   │   ├── proxy/                # (v0.3) HTTP proxy
│   │   ├── http-endpoint/        # (v0.3) /__debug/* client
│   │   ├── browser-hook/         # (v0.4) Frontend injection
│   │   └── log-tail/             # (v0.4) File tailing
│   ├── mcp/
│   │   ├── server.ts             # MCP server setup + stdio transport
│   │   ├── resources.ts          # Resource handlers
│   │   └── tools.ts              # Tool definitions
│   ├── types/
│   │   └── index.ts              # All TypeScript interfaces
│   └── utils/
│       ├── hash.ts               # MD5 dedup hashing
│       └── logger.ts             # Internal logging (not captured logs)
├── tests/
│   ├── port-resolver.test.ts
│   ├── incident-processor.test.ts
│   └── scoring.test.ts
├── dist/                         # tsup compiled output
├── package.json
├── tsconfig.json
├── tsup.config.ts
├── .eslintrc.json
├── .prettierrc
└── README.md
```

---

## 7. Tooling & Configuration

### `package.json`

```json
{
  "name": "logbrain",
  "version": "0.1.0",
  "description": "Intelligent runtime debugging context for LLMs",
  "type": "module",
  "engines": { "node": ">=18.0.0" },
  "bin": { "logbrain": "./dist/cli/index.js" },
  "scripts": {
    "dev": "tsx watch src/cli/index.ts",
    "build": "tsup",
    "test": "vitest",
    "test:run": "vitest run",
    "lint": "eslint src --ext .ts",
    "format": "prettier --write src"
  },
  "dependencies": {
    "@modelcontextprotocol/sdk": "^1.0.0",
    "commander": "^12.0.0"
  },
  "devDependencies": {
    "@typescript-eslint/eslint-plugin": "^7.0.0",
    "@typescript-eslint/parser": "^7.0.0",
    "eslint": "^8.0.0",
    "prettier": "^3.0.0",
    "tsup": "^8.0.0",
    "tsx": "^4.0.0",
    "typescript": "^5.0.0",
    "vitest": "^1.0.0"
  }
}
```

### `tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "outDir": "dist",
    "rootDir": "src",
    "declaration": true,
    "declarationDir": "dist/types",
    "skipLibCheck": true
  },
  "include": ["src"],
  "exclude": ["node_modules", "dist"]
}
```

### `tsup.config.ts`

```typescript
import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/cli/index.ts', 'src/mcp/server.ts'],
  format: ['esm'],
  target: 'node18',
  clean: true,
  dts: true,
  banner: {
    js: '#!/usr/bin/env node',
  },
});
```

### `.eslintrc.json`

```json
{
  "parser": "@typescript-eslint/parser",
  "plugins": ["@typescript-eslint"],
  "extends": [
    "eslint:recommended",
    "plugin:@typescript-eslint/recommended"
  ],
  "rules": {
    "@typescript-eslint/no-explicit-any": "warn",
    "@typescript-eslint/no-unused-vars": "error"
  }
}
```

### `.prettierrc`

```json
{
  "semi": true,
  "singleQuote": true,
  "tabWidth": 2,
  "trailingComma": "es5"
}
```

---

## 8. Core Components — Spec

### 8.1 TypeScript Interfaces (`src/types/index.ts`)

```typescript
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
```

### 8.2 Incident Scoring Model

| Signal | Score |
|--------|-------|
| `UNCAUGHT_EXCEPTION` | 100 |
| `FATAL_LOG` | 90 |
| `UNHANDLED_REJECTION` | 85 |
| `ERROR_LOG` | 70 |
| `HTTP_5XX` | 60 |
| `STACK_TRACE` | 50 |
| `WARN_REPEATED` (×3 in 10s) | 30 |

**Threshold:** Score ≥ 70 creates an Incident. Below 70 is discarded.

### 8.3 Deduplication Engine

```typescript
// Hash: error message + first 3 stack frames
const hash = createHash('md5')
  .update(signal.message + (signal.stack?.split('\n').slice(0, 3).join('') ?? ''))
  .digest('hex');

// Suppress duplicates for 60 seconds
const DEDUP_WINDOW_MS = 60_000;

if (recentHashes.has(hash)) {
  const lastSeen = recentHashes.get(hash)!;
  if (Date.now() - lastSeen < DEDUP_WINDOW_MS) {
    return; // Skip duplicate
  }
}

recentHashes.set(hash, Date.now());
```

### 8.4 Port → PID Resolution

Strategy: try `lsof` first (macOS/Linux), fall back to `ss` or `netstat`.

```typescript
// lsof -i :<port> -t -sTCP:LISTEN
// Returns PID as string; parse and validate

export async function portToPid(port: number): Promise<number | null> {
  try {
    const { stdout } = await exec(`lsof -i :${port} -t -sTCP:LISTEN`);
    const pid = parseInt(stdout.trim(), 10);
    return isNaN(pid) ? null : pid;
  } catch {
    // Fallback: ss -tlnp | grep :${port}
    return null;
  }
}
```

### 8.5 Process Hook Injection

For Node.js targets: use `--require` or `--import` with a pre-written hook script.

The hook script, once loaded in the target process, does:

```typescript
// Overrides console.error / console.warn
// Listens on process.on('uncaughtException')
// Listens on process.on('unhandledRejection')
// Sends captured signals to LogBrain via IPC or HTTP (localhost only)
```

> **Note:** ESM targets (`"type": "module"`) require `--import` instead of `--require`. Detect via `package.json` of the target process. If detection fails, default to `--require` and document the limitation.

---

## 9. MCP Interface Spec

### Resources

#### `runtime://incidents/latest`

Returns the most recent high-confidence incidents (score ≥ 70), up to 20.

```json
{
  "incidents": [
    {
      "id": "inc_abc123",
      "timestamp": "2026-04-06T12:00:00Z",
      "score": 100,
      "signals": [
        {
          "type": "UNCAUGHT_EXCEPTION",
          "source": "process-hook",
          "timestamp": "2026-04-06T12:00:00Z",
          "message": "Cannot read properties of undefined (reading 'id')",
          "stack": "TypeError: Cannot read...\n  at handler (app.ts:42)"
        }
      ],
      "resolved": false
    }
  ]
}
```

#### `runtime://incidents/{id}`

Returns a specific incident by ID with full signal context.

#### `runtime://summary`

Returns a health snapshot of the monitored runtime.

```json
{
  "capturedSince": "2026-04-06T11:00:00Z",
  "totalIncidents": 14,
  "activeIncidents": 3,
  "highestScore": 100,
  "lastActivity": "2026-04-06T12:00:00Z"
}
```

### Tools

#### `capture_logs`

Start capturing from a port.

```typescript
// Input
{ port: number }

// Output
{ success: boolean, pid: number, processType: string, message: string }
```

#### `clear_cache`

Clears the deduplication cache. Useful when you've fixed a bug and want fresh signals.

```typescript
// Input: none
// Output
{ cleared: number } // number of hashes cleared
```

---

## 10. CLI Commands Spec

### `logbrain capture --port <n>`

Starts monitoring a process on the given port. Stays running, streams incidents to stdout.

```bash
logbrain capture --port 5173
logbrain capture --port 3000 --format json
```

### `logbrain mcp`

Starts the MCP server over stdio. Used as the entry point for Claude Desktop integration.

```bash
logbrain mcp
```

**Claude Desktop config (`claude_desktop_config.json`):**

```json
{
  "mcpServers": {
    "logbrain": {
      "command": "logbrain",
      "args": ["mcp"]
    }
  }
}
```

### `logbrain analyze --port <n>` *(post-MVP)*

One-shot analysis. Captures for 10 seconds, prints LLM-ready markdown summary, exits.

```bash
logbrain analyze --port 5173 --format markdown
```

### `logbrain proxy --port <n> --target <host:port>` *(v0.3)*

Starts an HTTP proxy to intercept traffic between client and target.

```bash
logbrain proxy --port 5174 --target localhost:5173
```

---

## 11. Post-MVP Roadmap

| Version | Deliverables |
|---------|-------------|
| **MVP (v0.1)** | Port→PID, Node process hook, scoring, dedup, MCP server, basic CLI |
| **v0.2** | `logbrain analyze` one-shot command, improved output formatting, test coverage |
| **v0.3** | HTTP proxy strategy, `/__debug/*` endpoint strategy, SQLite `--persist` flag, `analyze_runtime` MCP tool, rate limiting |
| **v0.4** | Browser hook (via proxy), correlation engine linking frontend/proxy/backend, log file tailing |
| **v1.0** | Full test coverage, security audit, documentation, npm publish |

### Architecture gaps to address before v1.0

**Security**
- The `inject_hook` tool (v0.3) is a significant attack surface — only expose it over stdio, never HTTP
- The `/__debug/*` endpoint should be localhost-only by default
- Document that LogBrain should never be run in production environments

**ESM compatibility**
- Process hook injection via `--require` breaks for strict ESM targets
- Detect target's module type from its `package.json` and use `--import` accordingly
- Document known incompatibility with Bun and Deno

**Rate limiting**
- A burst of 5xx errors can still trigger many incidents quickly
- Add per-port cooldown: max 1 new incident per signal type per 5 seconds
- Add `--rate-limit` flag to make it configurable

**Cross-platform**
- `lsof` is unavailable on Windows — need `netstat -ano` fallback
- Test on Windows before v1.0 or document as unsupported

---

## 12. Open Questions — Resolved

| Question | Resolution |
|---|---|
| Package name: `logbrain` or scoped? | `logbrain` — unscoped, no org needed |
| Minimum Node version: 18 or 20? | `>=18.0.0` |
| HTTP proxy default port: auto or manual? | Auto `target + 1`; `--proxy-port` flag to override |
| Browser hook: automatic or manual? | Automatic via proxy; manual `<script>` tag documented as fallback |
| Persistence: in-memory or SQLite? | In-memory for MVP; `--persist` SQLite flag added in v0.3 |
| MCP transport: stdio or HTTP? | stdio only for v1; avoids security surface |
| Module format: ESM or CJS? | ESM (`"type": "module"`) |

---

*Last updated: 2026-04-06 | Status: Planning complete, ready to scaffold*