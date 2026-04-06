// This generates the hook script content as a string
export function getHookScript(callbackPort: number): string {
  return `
'use strict';
const http = require('http');

function send(signal) {
  const body = JSON.stringify(signal);
  const req = http.request({
    hostname: '127.0.0.1',
    port: ${callbackPort},
    path: '/signal',
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
  });
  req.on('error', () => {}); // Silently ignore send errors
  req.write(body);
  req.end();
}

const _error = console.error.bind(console);
console.error = function(...args) {
  _error(...args);
  send({ type: 'ERROR_LOG', source: 'process-hook', timestamp: new Date().toISOString(), message: args.map(String).join(' ') });
};

const _warn = console.warn.bind(console);
console.warn = function(...args) {
  _warn(...args);
  send({ type: 'WARN_REPEATED', source: 'process-hook', timestamp: new Date().toISOString(), message: args.map(String).join(' ') });
};

process.on('uncaughtException', function(err) {
  send({ type: 'UNCAUGHT_EXCEPTION', source: 'process-hook', timestamp: new Date().toISOString(), message: err.message, stack: err.stack });
});

process.on('unhandledRejection', function(reason) {
  const err = reason instanceof Error ? reason : new Error(String(reason));
  send({ type: 'UNHANDLED_REJECTION', source: 'process-hook', timestamp: new Date().toISOString(), message: err.message, stack: err.stack });
});
`;
}
