'use strict';

/**
 * LogBrain Demo Server
 *
 * A simple Express-style HTTP server that demonstrates all signal types
 * LogBrain can capture. Run it with the LogBrain hook to see incidents appear.
 *
 * Usage:
 *   1. logbrain capture --port 3100          (grab the --require path)
 *   2. node --require <hook-path> server.js  (restart with hook)
 *   3. Hit the endpoints below
 */

const http = require('http');
const PORT = 3100;

const routes = {
  // ----------------------------------------------------------------
  // GET /health
  // No errors. Use to confirm the server is running.
  // Expected: no incident created.
  // ----------------------------------------------------------------
  '/health': (res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('ok\n');
  },

  // ----------------------------------------------------------------
  // GET /error
  // Fires console.error() — captured as ERROR_LOG (score 70).
  // Expected: 1 incident, score 70.
  // ----------------------------------------------------------------
  '/error': (res) => {
    console.error('DB connection failed: ECONNREFUSED 127.0.0.1:5432');
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('[demo] console.error fired → ERROR_LOG incident (score 70)\n');
  },

  // ----------------------------------------------------------------
  // GET /reject
  // Async function throws but is not awaited → unhandledRejection.
  // Expected: 1 incident, score 85, with stack trace.
  // ----------------------------------------------------------------
  '/reject': (res) => {
    async function fetchUser() {
      throw new Error('User not found: id=42');
    }
    fetchUser(); // intentionally not awaited
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('[demo] unhandled rejection triggered → UNHANDLED_REJECTION incident (score 85)\n');
  },

  // ----------------------------------------------------------------
  // GET /crash
  // Throws synchronously after response — uncaughtException.
  // Expected: 1 incident, score 100, with stack trace.
  // Note: the server recovers because uncaughtException is handled by the hook.
  // ----------------------------------------------------------------
  '/crash': (res) => {
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('[demo] crash scheduled → UNCAUGHT_EXCEPTION incident (score 100)\n');
    setTimeout(() => {
      throw new Error('Null pointer: cannot read property "id" of undefined');
    }, 10);
  },

  // ----------------------------------------------------------------
  // GET /spam
  // Fires the same console.error 5 times.
  // Expected: 1 incident (deduplication suppresses the other 4).
  // ----------------------------------------------------------------
  '/spam': (res) => {
    for (let i = 0; i < 5; i++) {
      console.error('Cache miss: session key not found');
    }
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('[demo] 5× identical errors fired → deduped to 1 incident\n');
  },

  // ----------------------------------------------------------------
  // GET /warn
  // Fires console.warn — score 30, below the 70 threshold.
  // Expected: NO incident created.
  // ----------------------------------------------------------------
  '/warn': (res) => {
    console.warn('Config key "timeout" missing, using default 5000ms');
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('[demo] console.warn fired → score 30, below threshold, NO incident\n');
  },

  // ----------------------------------------------------------------
  // GET /multi
  // Fires an error + rejection in sequence.
  // Expected: 2 incidents (score 70 + score 85).
  // ----------------------------------------------------------------
  '/multi': async (res) => {
    console.error('Payment service timeout after 10s');

    async function chargeCard() {
      throw new Error('Stripe API unreachable: ETIMEDOUT');
    }
    chargeCard(); // not awaited

    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end('[demo] error + rejection → 2 incidents\n');
  },
};

const server = http.createServer((req, res) => {
  const url = req.url ?? '/';
  const handler = routes[url];

  if (handler) {
    console.log(`→ ${req.method} ${url}`);
    handler(res);
  } else if (url === '/') {
    // Index — print available routes
    const menu = [
      'LogBrain Demo Server',
      '',
      'Available endpoints:',
      '  GET /health  → no errors (sanity check)',
      '  GET /error   → ERROR_LOG, score 70, 1 incident',
      '  GET /reject  → UNHANDLED_REJECTION, score 85, 1 incident with stack',
      '  GET /crash   → UNCAUGHT_EXCEPTION, score 100, 1 incident with stack',
      '  GET /spam    → 5× same error, deduped to 1 incident',
      '  GET /warn    → score 30, NO incident (below threshold)',
      '  GET /multi   → error + rejection = 2 incidents',
      '',
      `Server running on http://localhost:${PORT}`,
    ].join('\n');

    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end(menu + '\n');
  } else {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found\n');
  }
});

server.on('error', (err) => {
  console.error(`Server error: ${err.message}`);
});

server.listen(PORT, () => {
  console.log(`\nLogBrain Demo Server running on http://localhost:${PORT}`);
  console.log('');
  console.log('To monitor this server with LogBrain:');
  console.log(`  1. Run: logbrain capture --port ${PORT}`);
  console.log('  2. Copy the --require path shown');
  console.log(`  3. Restart: node --require <hook-path> ${__filename}`);
  console.log('  4. Hit any endpoint above to generate incidents');
  console.log('');
  console.log('Available endpoints:');
  console.log('  curl http://localhost:3100/health');
  console.log('  curl http://localhost:3100/error');
  console.log('  curl http://localhost:3100/reject');
  console.log('  curl http://localhost:3100/crash');
  console.log('  curl http://localhost:3100/spam');
  console.log('  curl http://localhost:3100/warn');
  console.log('  curl http://localhost:3100/multi');
});
