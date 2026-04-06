import { defineConfig } from 'tsup';

export default defineConfig([
  // CLI binary — gets the shebang, no code splitting so the banner is file-local
  {
    entry: { cli: 'src/cli/index.ts' },
    outDir: 'dist',
    format: ['esm'],
    target: 'node18',
    clean: true,
    splitting: false,
    dts: false,
    banner: { js: '#!/usr/bin/env node' },
  },
  // MCP server library entry — no shebang
  {
    entry: { 'mcp/server': 'src/mcp/server.ts' },
    outDir: 'dist',
    format: ['esm'],
    target: 'node18',
    splitting: false,
    dts: true,
  },
]);
