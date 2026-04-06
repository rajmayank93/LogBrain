import type { Incident } from '../types/index.js';

export function formatIncident(incident: Incident): string {
  const lines: string[] = [
    `## Incident ${incident.id}`,
    `- Score: ${incident.score}`,
    `- Time: ${incident.timestamp}`,
    `- Resolved: ${incident.resolved}`,
    '',
    '### Signals',
  ];

  for (const signal of incident.signals) {
    lines.push(`- **${signal.type}** (${signal.source}) at ${signal.timestamp}`);
    lines.push(`  > ${signal.message}`);
    if (signal.stack) {
      lines.push('  ```');
      lines.push(signal.stack.split('\n').slice(0, 5).join('\n'));
      lines.push('  ```');
    }
  }

  return lines.join('\n');
}

export function formatIncidents(incidents: Incident[]): string {
  if (incidents.length === 0) return 'No active incidents.';
  return incidents.map(formatIncident).join('\n\n---\n\n');
}
