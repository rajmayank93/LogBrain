import { getLatestIncidents, getIncidentById, getSummary } from '../core/incident-processor.js';

export function getLatestIncidentsResource() {
  const incidents = getLatestIncidents(20);
  return JSON.stringify({ incidents }, null, 2);
}

export function getIncidentByIdResource(id: string) {
  const incident = getIncidentById(id);
  if (!incident) throw new Error(`Incident not found: ${id}`);
  return JSON.stringify(incident, null, 2);
}

export function getSummaryResource() {
  return JSON.stringify(getSummary(), null, 2);
}
