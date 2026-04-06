# LogBrain Demo Server

A minimal Node.js HTTP server with endpoints that trigger every signal type LogBrain captures.

## Run the demo

### Terminal 1 — Start server (plain, to get the PID)

```bash
node server.cjs
```

Output:
```
LogBrain Demo Server running on http://localhost:3100

To monitor this server with LogBrain:
  1. Run: logbrain capture --port 3100
  2. Copy the --require path shown
  3. Restart: node --require <hook-path> server.cjs
```

### Terminal 2 — Start LogBrain capture

```bash
logbrain capture --port 3100
```

Output:
```
[logbrain] Detected process: PID=12345, type=node, command=node server.js
[logbrain] Hook script written to /tmp/logbrain-hook-12345.cjs
[logbrain] To hook your process, restart it with:
           node --require /tmp/logbrain-hook-12345.cjs server.js
```

### Terminal 1 — Restart server WITH the hook

Stop the plain server (`Ctrl+C`), then:

```bash
node --require /tmp/logbrain-hook-12345.cjs server.js
```

### Terminal 3 — Hit endpoints, watch incidents in Terminal 2

```bash
# No incident
curl http://localhost:3100/health

# Incident: ERROR_LOG (score 70)
curl http://localhost:3100/error

# Incident: UNHANDLED_REJECTION (score 85) — includes stack trace
curl http://localhost:3100/reject

# Incident: UNCAUGHT_EXCEPTION (score 100) — includes stack trace
curl http://localhost:3100/crash

# Dedup test: 5 identical errors → only 1 incident
curl http://localhost:3100/spam

# No incident: WARN score 30, below threshold
curl http://localhost:3100/warn

# 2 incidents at once: ERROR_LOG + UNHANDLED_REJECTION
curl http://localhost:3100/multi
```

## Expected output in Terminal 2

```
## Incident inc_xxx_1
- Score: 70
- Time: 2026-04-06T17:30:00Z

### Signals
- **ERROR_LOG** (process-hook)
  > DB connection failed: ECONNREFUSED 127.0.0.1:5432

## Incident inc_xxx_2
- Score: 85

### Signals
- **UNHANDLED_REJECTION** (process-hook)
  > User not found: id=42
  ```
  Error: User not found: id=42
      at fetchUser (server.js:46:13)
  ```

## Incident inc_xxx_3
- Score: 100

### Signals
- **UNCAUGHT_EXCEPTION** (process-hook)
  > Null pointer: cannot read property "id" of undefined
  ```
  Error: Null pointer...
      at Timeout._onTimeout (server.js:63:13)
  ```
```

## Using with Claude Desktop (MCP)

Once LogBrain is configured as an MCP server in Claude Desktop:

1. Tell Claude: **"Start capturing logs from port 3100"**
2. Restart the demo server with the hook path Claude gives you
3. Hit the endpoints above
4. Ask Claude: **"What errors are happening in my app?"**

Claude will read `runtime://incidents/latest` and explain what's failing.
