import { graphRegions } from './liveRegions.mjs';
import { csvCell } from './resourceInventory.mjs';

// Use the same normalized region set as scan comparison. A time series must
// never combine even similarly named profiles, or different scan scopes.
export function scanSources(snapshots) {
  const groups = new Map();
  for (const item of snapshots) {
    const regions = graphRegions(null, item.region);
    const key = JSON.stringify([item.profile, regions]);
    if (!groups.has(key)) groups.set(key, { profile: item.profile, regions, items: [] });
    groups.get(key).items.push(item);
  }
  const sorted = [...groups.values()];
  for (const { items } of sorted) items.sort((a, b) => Number(b.capturedAt) - Number(a.capturedAt));
  return sorted.sort((a, b) => Number(b.items[0].capturedAt) - Number(a.items[0].capturedAt));
}

export function historyCsv(items) {
  const rows = [['Profile', 'Regions', 'Captured (UTC)', 'Resources', 'Connections', 'Warnings']];
  for (const item of items) {
    rows.push([item.profile, item.region, new Date(Number(item.capturedAt)).toISOString(),
      item.nodes, item.edges, item.warnings ?? 0]);
  }
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
