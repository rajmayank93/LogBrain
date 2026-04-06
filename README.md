# LogBrain

> Give your LLM live runtime debugging context — not just static code analysis.

LogBrain monitors a running Node.js app, captures errors and exceptions in real time, and exposes them as an MCP server so Claude can answer *"what's actually failing right now?"*

---

## Table of Contents

1. [How it works](#how-it-works)
2. [Installation](#installation)
3. [Usage: CLI mode](#usage-cli-mode)
4. [Usage: MCP mode (Claude Desktop)](#usage-mcp-mode-claude-desktop)
5. [Step-by-step MCP walkthrough](#step-by-step-mcp-walkthrough)
6. [What Claude can ask](#what-claude-can-ask)
7. [Endpoints & scenarios](#endpoints--scenarios)
8. [Incident scoring](#incident-scoring)
9. [Limitations](#limitations)
10. [Development](#development)

---

## How it works

```
Your app (port 3000)
    → LogBrain finds the PID via lsof
    → writes a hook script to /tmp
    → you restart your app with --require <hook>
    → errors, exceptions, rejections flow into LogBrain
    → scored (threshold 70+) and deduplicated
    → stored in memory as Incident objects
    → Claude reads them via MCP
```

Only **Node.js** processes are supported in MVP. The hook works by patching `console.error`, `process.on('uncaughtException')`, and `process.on('unhandledRejection')` in the target process.

---

## Installation

```bash
# Global install (recommended)
npm install -g logbrain

# Or run without installing
npx logbrain
```

Requires **Node.js >= 18**.

---

## Usage: CLI mode

Use this to watch incidents stream to your terminal in real time.

### Step 1 — Start your app (normally first)

```bash
node server.js
# → running on port 3000
```

### Step 2 — Run logbrain capture

```bash
logbrain capture --port 3000
```

Output:

```
[logbrain] Detected process: PID=12345, type=node, command=node server.js
[logbrain] Signal receiver listening on 127.0.0.1:19237
[logbrain] Hook script written to /tmp/logbrain-hook-12345.cjs
[logbrain] To hook your process, restart it with:
           node --require /tmp/logbrain-hook-12345.cjs server.js
[logbrain] Monitoring PID 12345 (node) on port 3000
[logbrain] Press Ctrl+C to stop
```

### Step 3 — Restart your app with the hook

```bash
# CJS app (default):
node --require /tmp/logbrain-hook-12345.cjs server.js

# ESM app ("type": "module" in package.json):
node --import /tmp/logbrain-hook-12345.cjs server.js
```

> LogBrain cannot inject into an already-running process — a restart is required.

### Step 4 — Trigger some errors, watch incidents appear

```bash
curl http://localhost:3000/some-broken-route
```

Terminal output (from logbrain):

```
## Incident inc_1775496592275_1
- Score: 100
- Time: 2026-04-06T17:29:53Z
- Resolved: false

### Signals
- **UNCAUGHT_EXCEPTION** (process-hook) at 2026-04-06T17:29:53Z
  > Cannot read properties of undefined (reading 'id')
  ```
  TypeError: Cannot read properties of undefined
      at handler (server.js:42:15)
      at Layer.handle (express/lib/router/layer.js:95:5)
  ```
```

---

## Usage: MCP mode (Claude Desktop)

Use this to let Claude query your app's runtime errors directly.

### Step 1 — Add LogBrain to Claude Desktop config

Edit `~/Library/Application Support/Claude/claude_desktop_config.json`:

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

**Restart Claude Desktop.** LogBrain is now running as a background MCP server.

### Step 2 — Tell Claude to start capturing

In a Claude chat:

```
"Start capturing logs from my app on port 3000"
```

Claude calls the `capture_logs` MCP tool and responds:

```
I've connected to your Node.js process (PID 12345) on port 3000.

To start capturing errors, restart your app with:
  node --require /tmp/logbrain-hook-12345.cjs server.js

Once restarted, any errors will be available here.
```

### Step 3 — Restart your app with the hook

```bash
node --require /tmp/logbrain-hook-12345.cjs server.js
```

### Step 4 — Ask Claude about errors

```
"What errors are happening in my app?"
```

Claude reads `runtime://incidents/latest` and responds:

```
I found 3 incidents in your app:

1. UNCAUGHT_EXCEPTION (score 100) — 2 minutes ago
   "Cannot read properties of undefined (reading 'user')"
   at authMiddleware (middleware/auth.js:23)

2. UNHANDLED_REJECTION (score 85) — 5 minutes ago
   "Database connection timed out after 5000ms"
   at PostgresClient.query (db/client.js:87)

3. ERROR_LOG (score 70) — 8 minutes ago
   "Redis cache miss: session:abc123"

The most critical is the auth middleware crash — it's throwing on
every request that hits a route requiring authentication.
```

---

## Step-by-step MCP walkthrough

Here is the complete conversation flow with all MCP calls shown:

```
You: "Start capturing on port 3000"
  → Claude calls: capture_logs({ port: 3000 })
  → LogBrain: detects PID, starts signal receiver, writes hook
  → Claude: "Restart your app with: node --require /tmp/logbrain-hook-12345.cjs server.js"

You: [restart app, trigger some requests]

You: "What's failing?"
  → Claude reads: runtime://incidents/latest
  → Gets: JSON with up to 20 scored incidents + full stack traces
  → Claude: explains what's broken and where

You: "Tell me more about that database error"
  → Claude reads: runtime://incidents/inc_1775496592588_2
  → Gets: full incident detail — all signals, timestamps, stack
  → Claude: deeper analysis of that specific incident

You: "I fixed the auth bug, clear the cache"
  → Claude calls: clear_cache()
  → LogBrain: wipes dedup hashes so the fixed code can be re-evaluated
  → Claude: "Cache cleared (3 hashes removed). Trigger the route again to confirm."

You: "Give me a health summary"
  → Claude reads: runtime://summary
  → Gets: { totalIncidents: 14, activeIncidents: 2, highestScore: 100, lastActivity: "..." }
  → Claude: "Your app has had 14 incidents since capture started, 2 still active..."
```

---

## What Claude can ask

| What you say to Claude | MCP call LogBrain receives | What comes back |
|---|---|---|
| "Start capturing port 3000" | `capture_logs({ port: 3000 })` | PID, process type, hook command |
| "What errors are happening?" | read `runtime://incidents/latest` | Up to 20 incidents with scores + stacks |
| "Show me incident inc_abc123" | read `runtime://incidents/inc_abc123` | Full detail for that incident |
| "Health check / summary" | read `runtime://summary` | Counts, highest score, last activity time |
| "Clear the cache" | `clear_cache()` | Number of dedup hashes removed |

---

## Endpoints & scenarios

A working demo server is included in [`examples/demo-server/`](examples/demo-server/).

```bash
GET /health  → no errors (sanity check)
GET /error   → console.error()          → ERROR_LOG,           score 70  ✅ incident
GET /reject  → unhandled Promise.reject → UNHANDLED_REJECTION,  score 85  ✅ incident
GET /crash   → uncaught throw           → UNCAUGHT_EXCEPTION,   score 100 ✅ incident
GET /spam    → 5× same console.error    → deduped to 1 incident           ✅ dedup works
GET /warn    → console.warn()           → WARN_REPEATED,        score 30  ❌ below threshold
GET /multi   → error + rejection        → 2 incidents at once             ✅
```

See [`examples/demo-server/README.md`](examples/demo-server/README.md) for step-by-step instructions.

---

## Incident scoring

Only high-confidence signals become Incidents. Low-noise events are discarded.

| Signal | Score | Creates Incident? |
|---|---|---|
| `UNCAUGHT_EXCEPTION` | 100 | ✅ |
| `FATAL_LOG` | 90 | ✅ |
| `UNHANDLED_REJECTION` | 85 | ✅ |
| `ERROR_LOG` | 70 | ✅ |
| `HTTP_5XX` | 60 | ❌ |
| `STACK_TRACE` | 50 | ❌ |
| `WARN_REPEATED` | 30 | ❌ |

**Threshold:** score ≥ 70 creates an Incident.
**Deduplication:** same message + stack hash within 60 seconds → suppressed. Use `clear_cache` after fixing a bug.

---

## Limitations (MVP)

- **Node.js only** — Python, Java, etc. not yet supported
- **Requires restart** — cannot hook into an already-running process
- **macOS / Linux only** — uses `lsof`; Windows needs `netstat -ano` (not yet implemented)
- **In-memory only** — incidents lost when LogBrain stops; SQLite persistence planned for v0.3
- **Port 19237 must be free** — LogBrain uses it internally as the signal relay; conflicts cause startup failure

---

## Development

```bash
git clone <repo>
cd logbrain
npm install

npm run dev        # tsx watch — runs CLI directly from source
npm run build      # tsup — compiles to dist/
npm run test       # vitest watch
npm run test:run   # vitest single run
npm run lint       # eslint
npm run format     # prettier
```

### Project structure

```
src/
├── cli/index.ts                    # CLI entry (Commander.js)
├── core/
│   ├── port-resolver.ts            # Port → PID via lsof
│   ├── strategy-engine.ts          # Picks capture strategy
│   ├── incident-processor.ts       # Scoring, dedup, in-memory store
│   └── context-builder.ts          # Formats incidents for LLM output
├── strategies/
│   └── process-hook/
│       ├── index.ts                # Hook injection + signal receiver
│       └── hook-script.ts          # Script injected into target process
├── mcp/
│   ├── server.ts                   # MCP server (stdio transport)
│   ├── resources.ts                # Resource handlers
│   └── tools.ts                    # Tool definitions
├── types/index.ts                  # TypeScript interfaces
└── utils/
    ├── logger.ts                   # Internal stderr logger
    └── hash.ts                     # MD5 dedup hashing
```

### Roadmap

| Version | Deliverables |
|---|---|
| **v0.1 (current)** | Port→PID, Node process hook, scoring, dedup, MCP server, CLI |
| **v0.2** | `logbrain analyze` one-shot command, improved output formatting |
| **v0.3** | HTTP proxy strategy, SQLite `--persist` flag, `analyze_runtime` MCP tool |
| **v0.4** | Browser hook via proxy, correlation engine, log file tailing |
| **v1.0** | Full test coverage, security audit, Windows support, npm publish |
